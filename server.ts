import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';
import nodemailer from 'nodemailer';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const isProduction = process.env.NODE_ENV === 'production';
const envPort = Number(process.env.PORT);
const nginxPort = Number(process.env.NGINX_PORT);
const PORT =
  !isProduction
    ? Number(process.env.DEFAULT_APP_PORT) || 3000
    : envPort && envPort !== nginxPort
    ? envPort
    : Number(process.env.DEFAULT_APP_PORT) || 3000;

app.use(express.json());

function escapeHtml(str: string): string {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getMailTransporter(): {
  transporter: ReturnType<typeof nodemailer.createTransport>;
  fromEmail: string;
} | null {
  const user = (process.env.SMTP_USER || '').trim();
  const pass = (process.env.SMTP_APP_PASSWORD || '').trim();
  if (!user || !pass) return null;

  const transporter = nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user,
      pass,
    },
  });
  return { transporter, fromEmail: user };
}

// Lazy-initialize Gemini client so server startup is instant
let ai: GoogleGenAI | null = null;
function getGeminiClient(): GoogleGenAI | null {
  if (!ai && process.env.GEMINI_API_KEY) {
    ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
  }
  return ai;
}

// Health check (always responds immediately)
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Check whether Gmail SMTP is configured on the server
app.get('/api/email/status', (_req: Request, res: Response) => {
  const configured = Boolean(
    (process.env.SMTP_USER || '').trim() && (process.env.SMTP_APP_PASSWORD || '').trim()
  );
  res.json({ configured, sender: configured ? process.env.SMTP_USER : null });
});

// Send automatic Welcome Email with credentials & pending notice upon registration
app.post('/api/email/welcome', async (req: Request, res: Response) => {
  const { toEmail, storeName, storeCode, adminName, password, brandName } = req.body || {};
  if (!toEmail || typeof toEmail !== 'string' || !toEmail.includes('@')) {
    res.status(400).json({ sent: false, error: 'Correo de destino inválido' });
    return;
  }

  const mail = getMailTransporter();
  if (!mail) {
    res.json({ sent: false, reason: 'smtp_not_configured' });
    return;
  }

  const appTitle = escapeHtml(brandName || 'TecniControl 360');
  const safeStoreName = escapeHtml(storeName || storeCode);
  const safeStoreCode = escapeHtml(storeCode);
  const safeAdmin = escapeHtml(adminName);
  const safePassword = escapeHtml(password);

  try {
    await mail.transporter.sendMail({
      from: `"${brandName || 'TecniControl 360'}" <${mail.fromEmail}>`,
      to: toEmail.trim(),
      subject: `Bienvenido a ${brandName || 'TecniControl 360'} - Tus datos de acceso (${storeCode})`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 16px; padding: 24px; border: 1px solid #1e293b;">
          <h2 style="color: #38bdf8; margin-top: 0;">¡Bienvenido a ${appTitle}!</h2>
          <p style="color: #cbd5e1; font-size: 14px;">Hola <strong>${safeAdmin}</strong>, tu tienda <strong>${safeStoreName}</strong> ha sido registrada correctamente.</p>
          <div style="background: #020617; border: 1px solid #334155; border-radius: 12px; padding: 16px; margin: 16px 0;">
            <p style="margin: 4px 0; font-size: 13px; color: #94a3b8;">TUS DATOS DE INICIO DE SESIÓN:</p>
            <p style="margin: 6px 0; font-size: 14px;"><strong>Código de Tienda:</strong> <span style="color: #fbbf24; font-family: monospace; font-size: 15px;">${safeStoreCode}</span></p>
            <p style="margin: 6px 0; font-size: 14px;"><strong>Usuario:</strong> ${safeAdmin}</p>
            <p style="margin: 6px 0; font-size: 14px;"><strong>Clave / Contraseña:</strong> <span style="color: #34d399; font-family: monospace;">${safePassword}</span></p>
          </div>
          <div style="background: #451a03; border: 1px solid #b45309; border-radius: 10px; padding: 12px; font-size: 13px; color: #fde68a;">
            <strong>Estado actual: PENDIENTE DE ACTIVACIÓN.</strong><br/>
            Solicita tu código único de activación al administrador del sistema para desbloquear todas las funciones.
          </div>
        </div>
      `,
    });
    res.json({ sent: true });
  } catch (error: any) {
    console.error('Error sending welcome email:', error);
    res.json({ sent: false, reason: 'smtp_error', error: error?.message || 'Error al enviar correo' });
  }
});

// Send Activation Code Email from Super-Admin Panel
app.post('/api/email/activation', async (req: Request, res: Response) => {
  const { toEmail, storeName, storeCode, activationCode, brandName } = req.body || {};
  if (!toEmail || typeof toEmail !== 'string' || !toEmail.includes('@') || !activationCode) {
    res.status(400).json({ sent: false, error: 'Datos incompletos para enviar activación' });
    return;
  }

  const mail = getMailTransporter();
  if (!mail) {
    res.json({ sent: false, reason: 'smtp_not_configured' });
    return;
  }

  const appTitle = escapeHtml(brandName || 'TecniControl 360');
  const safeStoreName = escapeHtml(storeName || storeCode);
  const safeStoreCode = escapeHtml(storeCode);
  const safeCode = escapeHtml(activationCode);

  try {
    await mail.transporter.sendMail({
      from: `"${brandName || 'TecniControl 360'}" <${mail.fromEmail}>`,
      to: toEmail.trim(),
      subject: `Código de Activación - ${storeName || storeCode} (${brandName || 'TecniControl 360'})`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 16px; padding: 24px; border: 1px solid #1e293b;">
          <h2 style="color: #34d399; margin-top: 0;">¡Tu licencia en ${appTitle} está lista!</h2>
          <p style="color: #cbd5e1; font-size: 14px;">Ingresa este código único dentro de la aplicación para activar tu tienda <strong>${safeStoreName}</strong> (${safeStoreCode}):</p>
          <div style="background: #020617; border: 2px solid #10b981; border-radius: 12px; padding: 18px; margin: 16px 0; text-align: center;">
            <span style="font-family: monospace; font-size: 22px; font-weight: bold; letter-spacing: 2px; color: #fbbf24;">${safeCode}</span>
          </div>
          <p style="color: #94a3b8; font-size: 12px;">Inicia sesión con tu Código de Tienda, Usuario y Clave, e ingresa este código para desbloquear todas las funciones.</p>
        </div>
      `,
    });
    res.json({ sent: true });
  } catch (error: any) {
    console.error('Error sending activation email:', error);
    res.json({ sent: false, reason: 'smtp_error', error: error?.message || 'Error al enviar correo' });
  }
});

// Send Password / PIN Recovery Code Email
app.post('/api/email/recovery', async (req: Request, res: Response) => {
  const { toEmail, storeCode, username, recoveryCode, brandName } = req.body || {};
  if (!toEmail || typeof toEmail !== 'string' || !toEmail.includes('@') || !recoveryCode) {
    res.status(400).json({ sent: false, error: 'Datos inválidos para recuperación' });
    return;
  }

  const mail = getMailTransporter();
  if (!mail) {
    res.json({ sent: false, reason: 'smtp_not_configured' });
    return;
  }

  const appTitle = escapeHtml(brandName || 'TecniControl 360');
  const safeCode = escapeHtml(recoveryCode);
  const safeStore = escapeHtml(storeCode);
  const safeUser = escapeHtml(username);

  try {
    await mail.transporter.sendMail({
      from: `"${brandName || 'TecniControl 360'}" <${mail.fromEmail}>`,
      to: toEmail.trim(),
      subject: `Código de recuperación de clave - ${brandName || 'TecniControl 360'}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 520px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 16px; padding: 24px; border: 1px solid #1e293b;">
          <h2 style="color: #38bdf8; margin-top: 0;">Recuperación de Clave · ${appTitle}</h2>
          <p style="color: #cbd5e1; font-size: 14px;">Solicitaste restablecer la clave de <strong>${safeUser}</strong> en la tienda <strong>${safeStore}</strong>.</p>
          <div style="background: #020617; border: 2px solid #0284c7; border-radius: 12px; padding: 16px; margin: 16px 0; text-align: center;">
            <span style="font-family: monospace; font-size: 26px; font-weight: bold; letter-spacing: 6px; color: #38bdf8;">${safeCode}</span>
          </div>
          <p style="color: #94a3b8; font-size: 12px;">Este código expira en 15 minutos. Si no solicitaste este cambio, ignora este mensaje.</p>
        </div>
      `,
    });
    res.json({ sent: true });
  } catch (error: any) {
    console.error('Error sending recovery email:', error);
    res.json({ sent: false, reason: 'smtp_error', error: error?.message || 'Error al enviar correo' });
  }
});

// Parse voice transcript into structured transaction data
app.post('/api/parse-voice', async (req: Request, res: Response) => {
  const { transcript } = req.body;

  if (!transcript || typeof transcript !== 'string') {
    res.status(400).json({ error: 'Transcripción no proporcionada' });
    return;
  }

  const gemini = getGeminiClient();
  // If Gemini API is available, use it for deep semantic parsing
  if (gemini) {
    try {
      const prompt = `Eres un asistente de punto de venta para una tienda de servicio técnico y venta de computadoras.
Analiza la siguiente frase dictada por voz por un técnico o empleado y extrae los datos del movimiento financiero.

Frase de voz: "${transcript}"

Responde ÚNICAMENTE un objeto JSON válido con los siguientes campos:
- "tipo": "ingreso" o "egreso" (si dice cobré, venta, ingresó, reparé, formateo -> "ingreso". Si dice compré, pagué, gasto, egreso, salida -> "egreso")
- "monto": número decimal positivo (ej: 80, 150.5). Si no se detecta monto, usa 0.
- "concepto": texto conciso y limpio del trabajo o producto (ej: "Mantenimiento y pasta térmica laptop HP", "Venta de SSD Kingston 480GB", "Compra de estaño y cinta")
- "categoria": una de ["Servicio Técnico", "Venta Cómputo", "Mantenimiento", "Repuestos", "Gastos de Tienda", "Otros"]
- "metodoPago": una de ["Efectivo", "Yape / Plin", "Transferencia", "Tarjeta"] (si menciona yape o plin elige "Yape / Plin", si no se menciona usa "Efectivo")
- "cliente": nombre del cliente si se menciona o cadena vacía si no.`;

      const response = await gemini.models.generateContent({
        model: 'gemini-2.5-flash',
        contents: prompt,
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });

      const text = response.text?.trim() || '{}';
      const parsed = JSON.parse(text);
      res.json({
        success: true,
        data: {
          tipo: parsed.tipo === 'egreso' ? 'egreso' : 'ingreso',
          monto: typeof parsed.monto === 'number' && !isNaN(parsed.monto) ? parsed.monto : 0,
          concepto: parsed.concepto || transcript,
          categoria: parsed.categoria || 'Servicio Técnico',
          metodoPago: parsed.metodoPago || 'Efectivo',
          cliente: parsed.cliente || '',
        },
        engine: 'gemini',
      });
      return;
    } catch (error) {
      console.warn('Error with Gemini voice parse, using fallback parser:', error);
    }
  }

  // Fast rule-based fallback if Gemini API is unavailable or throws error
  res.json({
    success: true,
    data: null,
    engine: 'client-fallback',
  });
});

// Mount Vite middleware in development, or serve static build in production
function startServer() {
  if (!isProduction) {
    const viteReadyPromise = createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port: PORT,
        hmr: process.env.DISABLE_HMR !== 'true',
        watch:
          process.env.DISABLE_HMR === 'true'
            ? null
            : { ignored: ['**/android/**', '**/dist/**', '**/.git/**'] },
      },
      appType: 'spa',
    });

    app.use(async (req, res, next) => {
      try {
        const vite = await viteReadyPromise;
        vite.middlewares(req, res, next);
      } catch (err) {
        next(err);
      }
    });
  } else {
    const distPath = path.resolve(__dirname, 'dist');
    if (fs.existsSync(distPath)) {
      app.use(express.static(distPath));
      app.get('*', (_req: Request, res: Response) => {
        res.sendFile(path.resolve(distPath, 'index.html'));
      });
    }
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
