import express, { Request, Response } from 'express';
import { createServer as createViteServer } from 'vite';
import path from 'path';
import { fileURLToPath } from 'url';
import fs from 'fs';
import dotenv from 'dotenv';
import { GoogleGenAI } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const app = express();
const PORT = Number(process.env.PORT) || 3000;
const isProduction = process.env.NODE_ENV === 'production';

app.use(express.json());

// Initialize Gemini client if API key is provided
let ai: GoogleGenAI | null = null;
if (process.env.GEMINI_API_KEY) {
  ai = new GoogleGenAI();
}

// Health check
app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// Parse voice transcript into structured transaction data
app.post('/api/parse-voice', async (req: Request, res: Response) => {
  const { transcript } = req.body;

  if (!transcript || typeof transcript !== 'string') {
    res.status(400).json({ error: 'Transcripción no proporcionada' });
    return;
  }

  // If Gemini API is available, use it for deep semantic parsing
  if (ai) {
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

      const response = await ai.models.generateContent({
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

// Proxy endpoint to sync transactions to Google Sheets Webhook (handles append, delete, read, clear)
app.all('/api/sync-sheet', async (req: Request, res: Response) => {
  const webhookUrl = (req.body?.webhookUrl || req.query?.webhookUrl) as string;
  const action = (req.body?.action || req.query?.action || 'append_rows') as string;
  const codigo = (req.body?.codigo || req.query?.codigo) as string;
  const rows = req.body?.rows;

  if (!webhookUrl || typeof webhookUrl !== 'string') {
    res.status(400).json({ error: 'URL de Webhook de Google Sheets inválida' });
    return;
  }

  try {
    // 1. READ ACTION
    if (action === 'read' || action === 'read_rows') {
      const targetUrl = new URL(webhookUrl);
      targetUrl.searchParams.set('action', 'read');
      const response = await fetch(targetUrl.toString(), {
        method: 'GET',
        redirect: 'follow',
      });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = { status: 'error', raw: text };
      }
      res.json(data);
      return;
    }

    // 2. DELETE ACTION
    if (action === 'delete' || action === 'delete_row') {
      try {
        const targetUrl = new URL(webhookUrl);
        targetUrl.searchParams.set('action', 'delete_row');
        targetUrl.searchParams.set('codigo', codigo || req.body?.codigo || (req.query?.codigo as string));
        const response = await fetch(targetUrl.toString(), {
          method: 'GET',
          redirect: 'follow',
        });
        const text = await response.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          data = { raw: text };
        }
        res.json({ success: true, response: data });
        return;
      } catch {
        // Fallback to POST
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'delete_row', codigo }),
        redirect: 'follow',
      });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
      res.json({ success: true, response: data });
      return;
    }

    // 2.5 UPDATE ACTION
    if (action === 'update' || action === 'update_row') {
      const codeToUpd = codigo || req.body?.codigo || req.query?.codigo;
      const bodyOrQuery = { ...req.query, ...req.body };
      try {
        const targetUrl = new URL(webhookUrl);
        targetUrl.searchParams.set('action', 'update_row');
        targetUrl.searchParams.set('codigo', codeToUpd);
        if (bodyOrQuery.tipo) targetUrl.searchParams.set('tipo', String(bodyOrQuery.tipo));
        if (bodyOrQuery.concepto !== undefined) targetUrl.searchParams.set('concepto', String(bodyOrQuery.concepto));
        if (bodyOrQuery.categoria !== undefined) targetUrl.searchParams.set('categoria', String(bodyOrQuery.categoria));
        if (bodyOrQuery.monto !== undefined) targetUrl.searchParams.set('monto', String(bodyOrQuery.monto));
        if (bodyOrQuery.metodoPago !== undefined) targetUrl.searchParams.set('metodoPago', String(bodyOrQuery.metodoPago));
        if (bodyOrQuery.cliente !== undefined) targetUrl.searchParams.set('cliente', String(bodyOrQuery.cliente));

        const response = await fetch(targetUrl.toString(), {
          method: 'GET',
          redirect: 'follow',
        });
        const text = await response.text();
        let data;
        try {
          data = JSON.parse(text);
        } catch {
          data = { raw: text };
        }
        res.json({ success: true, response: data });
        return;
      } catch {
        // Fallback to POST
      }

      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(req.body),
        redirect: 'follow',
      });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
      res.json({ success: true, response: data });
      return;
    }

    // 3. CLEAR ALL ACTION
    if (action === 'clear_all') {
      const response = await fetch(webhookUrl, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'clear_all' }),
        redirect: 'follow',
      });
      const text = await response.text();
      let data;
      try {
        data = JSON.parse(text);
      } catch {
        data = { raw: text };
      }
      res.json({ success: true, response: data });
      return;
    }

    // 4. APPEND ROWS (Default)
    if (!rows || !Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'No hay filas para sincronizar' });
      return;
    }

    const response = await fetch(webhookUrl, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        action: 'append_rows',
        timestamp: new Date().toISOString(),
        rows,
      }),
      redirect: 'follow',
    });

    const text = await response.text();
    let data;
    try {
      data = JSON.parse(text);
    } catch {
      data = { raw: text };
    }

    res.json({
      success: true,
      syncedCount: rows.length,
      response: data,
    });
  } catch (error: any) {
    console.error('Error forwarding to Google Sheets webhook:', error);
    res.status(502).json({
      error: 'Error al contactar el Webhook de Google Sheets',
      details: error.message,
    });
  }
});

// Mount Vite middleware in development, or serve static build in production
async function startServer() {
  if (!isProduction) {
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        host: '0.0.0.0',
        port: PORT,
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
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
    console.log(`Compufast server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
