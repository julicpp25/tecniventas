import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import os from 'os';
import crypto from 'crypto';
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
app.use('/api', (req, res, next) => {
  const origin = String(req.headers.origin || '');
  if (
    origin === 'https://localhost' ||
    origin === 'http://localhost' ||
    origin === 'capacitor://localhost'
  ) {
    res.setHeader('Access-Control-Allow-Origin', origin);
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
  }
  if (req.method === 'OPTIONS') {
    res.sendStatus(204);
    return;
  }
  next();
});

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
      pass: pass.replace(/\s+/g, ''),
    },
  });
  return { transporter, fromEmail: user };
}

function formatSmtpError(error: any): string {
  const msg = String(error?.message || '');
  if (
    msg.includes('535') ||
    msg.includes('BadCredentials') ||
    msg.includes('Username and Password not accepted')
  ) {
    return 'Gmail rechazó SMTP_APP_PASSWORD: debes usar una "Contraseña de aplicación" de 16 letras de Google (no tu clave normal de Gmail).';
  }
  return msg || 'Error al enviar correo';
}

const SUPER_ADMIN_EMAIL = 'juliocporrasp1985@gmail.com';
const SESSION_SECRET =
  process.env.SUPER_ADMIN_TOKEN_SECRET || crypto.randomBytes(32).toString('hex');
const CONFIG_STORAGE_PATH = path.join(os.tmpdir(), 'tecnicontrol_global_config.json');

interface PendingOtp {
  code: string;
  expiresAt: number;
  attempts: number;
}
let activeSuperAdminOtp: PendingOtp | null = null;

function readPersistedSupportWhatsapp(): string {
  try {
    if (fs.existsSync(CONFIG_STORAGE_PATH)) {
      const raw = JSON.parse(fs.readFileSync(CONFIG_STORAGE_PATH, 'utf8'));
      return typeof raw?.supportWhatsapp === 'string' ? raw.supportWhatsapp : '';
    }
  } catch {
    // Ignore read errors
  }
  return '';
}

function writePersistedSupportWhatsapp(supportWhatsapp: string): void {
  try {
    fs.writeFileSync(
      CONFIG_STORAGE_PATH,
      JSON.stringify({ supportWhatsapp, updatedAt: new Date().toISOString() }),
      'utf8'
    );
  } catch {
    // Ignore write errors
  }
}

function createSuperAdminToken(email: string): string {
  const payload = Buffer.from(
    JSON.stringify({
      email: email.toLowerCase(),
      exp: Date.now() + 12 * 60 * 60 * 1000,
    })
  ).toString('base64url');
  const sig = crypto
    .createHmac('sha256', SESSION_SECRET)
    .update(payload)
    .digest('base64url');
  return `${payload}.${sig}`;
}

function verifySuperAdminToken(token: string): string | null {
  try {
    const parts = token.split('.');
    if (parts.length !== 2) return null;
    const [payload, sig] = parts;
    const expectedSig = crypto
      .createHmac('sha256', SESSION_SECRET)
      .update(payload)
      .digest('base64url');
    const sigBuf = Buffer.from(sig);
    const expBuf = Buffer.from(expectedSig);
    if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
      return null;
    }
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (
      decoded?.email === SUPER_ADMIN_EMAIL &&
      typeof decoded?.exp === 'number' &&
      decoded.exp > Date.now()
    ) {
      return decoded.email;
    }
    return null;
  } catch {
    return null;
  }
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

// Check whether Gmail SMTP is configured (and optionally verify credentials with Gmail)
app.get('/api/email/status', async (req: Request, res: Response) => {
  const mail = getMailTransporter();
  if (!mail) {
    res.json({ configured: false, sender: null });
    return;
  }

  if (req.query.verify === '1') {
    try {
      await mail.transporter.verify();
      res.json({ configured: true, verified: true, sender: mail.fromEmail });
    } catch (error: any) {
      res.json({
        configured: true,
        verified: false,
        sender: mail.fromEmail,
        error: error?.message || 'Error de autenticación SMTP con Gmail',
      });
    }
    return;
  }

  res.json({ configured: true, sender: mail.fromEmail });
});

// Public read of global support contact config
app.get('/api/config/public', (_req: Request, res: Response) => {
  res.json({ supportWhatsapp: readPersistedSupportWhatsapp() });
});

// Request 6-digit Super-Admin OTP sent directly to the owner's Gmail (works reliably in Android APK & mobile without browser popups)
app.post('/api/superadmin/request-code', async (_req: Request, res: Response) => {
  const mail = getMailTransporter();
  if (!mail) {
    res.status(400).json({
      sent: false,
      reason: 'smtp_not_configured',
      error: 'Configura SMTP_USER y SMTP_APP_PASSWORD en Secrets primero.',
    });
    return;
  }

  const code = String(crypto.randomInt(100000, 999999));
  activeSuperAdminOtp = {
    code,
    expiresAt: Date.now() + 10 * 60 * 1000,
    attempts: 0,
  };

  try {
    await mail.transporter.sendMail({
      from: `"TecniControl 360 Super-Admin" <${mail.fromEmail}>`,
      to: SUPER_ADMIN_EMAIL,
      subject: `Tu código de acceso Super-Admin: ${code}`,
      html: `
        <div style="font-family: Arial, sans-serif; max-width: 480px; margin: 0 auto; background: #0f172a; color: #f8fafc; border-radius: 16px; padding: 24px; border: 1px solid #334155;">
          <h2 style="color: #fbbf24; margin-top: 0;">Acceso al Panel Super-Admin</h2>
          <p style="color: #cbd5e1; font-size: 14px;">Ingresa este código de 6 dígitos para administrar tus licencias:</p>
          <div style="background: #020617; border: 2px solid #f59e0b; border-radius: 12px; padding: 16px; margin: 16px 0; text-align: center;">
            <span style="font-family: monospace; font-size: 28px; font-weight: bold; letter-spacing: 6px; color: #fbbf24;">${code}</span>
          </div>
          <p style="color: #94a3b8; font-size: 12px;">Válido por 10 minutos para ${SUPER_ADMIN_EMAIL}.</p>
        </div>
      `,
    });
    res.json({ sent: true, email: SUPER_ADMIN_EMAIL });
  } catch (error: any) {
    console.error('Error sending Super-Admin OTP:', error);
    res.status(500).json({
      sent: false,
      error: formatSmtpError(error),
    });
  }
});

// Verify 6-digit Super-Admin OTP and issue signed 12h session token
app.post('/api/superadmin/verify-code', (req: Request, res: Response) => {
  const submitted = String(req.body?.code || '').trim();
  if (!activeSuperAdminOtp) {
    res.status(400).json({ ok: false, error: 'Primero solicita un código nuevo a tu correo.' });
    return;
  }
  if (Date.now() > activeSuperAdminOtp.expiresAt) {
    activeSuperAdminOtp = null;
    res.status(400).json({ ok: false, error: 'El código expiró. Solicita uno nuevo.' });
    return;
  }
  if (activeSuperAdminOtp.attempts >= 5) {
    activeSuperAdminOtp = null;
    res.status(429).json({ ok: false, error: 'Demasiados intentos. Solicita un código nuevo.' });
    return;
  }

  const submittedBuf = Buffer.from(submitted);
  const expectedBuf = Buffer.from(activeSuperAdminOtp.code);
  const isMatch =
    submittedBuf.length === expectedBuf.length &&
    crypto.timingSafeEqual(submittedBuf, expectedBuf);

  if (!isMatch) {
    activeSuperAdminOtp.attempts += 1;
    res.status(401).json({ ok: false, error: 'Código incorrecto.' });
    return;
  }

  activeSuperAdminOtp = null;
  const token = createSuperAdminToken(SUPER_ADMIN_EMAIL);
  res.json({ ok: true, email: SUPER_ADMIN_EMAIL, token });
});

// Update global support WhatsApp (requires valid Super-Admin session token)
app.post('/api/superadmin/config', (req: Request, res: Response) => {
  const authHeader = String(req.headers.authorization || '');
  const token = authHeader.startsWith('Bearer ') ? authHeader.slice(7).trim() : '';
  const verifiedEmail = token ? verifySuperAdminToken(token) : null;
  if (!verifiedEmail) {
    res.status(401).json({ ok: false, error: 'Sesión Super-Admin no autorizada.' });
    return;
  }
  const supportWhatsapp = String(req.body?.supportWhatsapp || '').trim().slice(0, 40);
  writePersistedSupportWhatsapp(supportWhatsapp);
  res.json({ ok: true, supportWhatsapp });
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

  const safeFromBrand =
    String(brandName || 'TecniControl 360')
      .replace(/["<>]/g, '')
      .trim() || 'TecniControl 360';
  const appTitle = escapeHtml(safeFromBrand);
  const safeStoreName = escapeHtml(storeName || storeCode);
  const safeStoreCode = escapeHtml(storeCode);
  const safeAdmin = escapeHtml(adminName);
  const safePassword = escapeHtml(password);

  try {
    const info = await mail.transporter.sendMail({
      from: `"${safeFromBrand}" <${mail.fromEmail}>`,
      to: toEmail.trim(),
      subject: `Bienvenido a ${safeFromBrand} - Tus datos de acceso (${storeCode})`,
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
    res.json({ sent: true, messageId: info.messageId, accepted: info.accepted });
  } catch (error: any) {
    console.error('Error sending welcome email:', error);
    res.json({ sent: false, reason: 'smtp_error', error: formatSmtpError(error) });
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

  const safeFromBrand =
    String(brandName || 'TecniControl 360')
      .replace(/["<>]/g, '')
      .trim() || 'TecniControl 360';
  const appTitle = escapeHtml(safeFromBrand);
  const safeStoreName = escapeHtml(storeName || storeCode);
  const safeStoreCode = escapeHtml(storeCode);
  const safeCode = escapeHtml(activationCode);

  try {
    const info = await mail.transporter.sendMail({
      from: `"${safeFromBrand}" <${mail.fromEmail}>`,
      to: toEmail.trim(),
      subject: `Código de Activación - ${storeName || storeCode} (${safeFromBrand})`,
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
    res.json({ sent: true, messageId: info.messageId, accepted: info.accepted });
  } catch (error: any) {
    console.error('Error sending activation email:', error);
    res.json({ sent: false, reason: 'smtp_error', error: formatSmtpError(error) });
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

  const safeFromBrand =
    String(brandName || 'TecniControl 360')
      .replace(/["<>]/g, '')
      .trim() || 'TecniControl 360';
  const appTitle = escapeHtml(safeFromBrand);
  const safeCode = escapeHtml(recoveryCode);
  const safeStore = escapeHtml(storeCode);
  const safeUser = escapeHtml(username);

  try {
    const info = await mail.transporter.sendMail({
      from: `"${safeFromBrand}" <${mail.fromEmail}>`,
      to: toEmail.trim(),
      subject: `Código de recuperación de clave - ${safeFromBrand}`,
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
    res.json({ sent: true, messageId: info.messageId, accepted: info.accepted });
  } catch (error: any) {
    console.error('Error sending recovery email:', error);
    res.json({ sent: false, reason: 'smtp_error', error: formatSmtpError(error) });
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
