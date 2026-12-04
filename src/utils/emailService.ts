import { getApiUrl, isNativeAndroidApp } from '../firebase';
import { fetchLocalByCodeFromFirestore } from './firestoreService';

export const OWNER_SUPER_ADMIN_EMAIL = 'juliocporrasp1985@gmail.com';

export const APPS_SCRIPT_CODE = `// TecniControl 360 - Servidor de Correos Gratuito en Google Apps Script
// 1. Pega este codigo en script.google.com usando tu Gmail (${OWNER_SUPER_ADMIN_EMAIL})
// 2. Haz clic en Implementar -> Nueva implementacion -> Aplicacion web
//    - Ejecutar como: Yo (${OWNER_SUPER_ADMIN_EMAIL})
//    - Quien tiene acceso: Cualquier persona
// 3. Copia la URL .../exec y pegala en el Panel Super-Admin

var OWNER_EMAIL = '${OWNER_SUPER_ADMIN_EMAIL}';

function esc(str) {
  return String(str || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function jsonResponse(obj) {
  return ContentService
    .createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}

function doGet() {
  return jsonResponse({ ok: true, service: 'TecniControl 360 Mailer Gratis' });
}

function doPost(e) {
  try {
    var raw = (e && e.postData && e.postData.contents) ? e.postData.contents : '{}';
    var data = JSON.parse(raw);
    var action = String(data.action || '');
    var brand = String(data.brandName || 'TecniControl 360').trim() || 'TecniControl 360';

    if (action === 'test') {
      MailApp.sendEmail({
        to: OWNER_EMAIL,
        name: brand,
        subject: 'Conexion exitosa - ' + brand + ' (Apps Script Gratis)',
        htmlBody: '<div style="font-family:Arial,sans-serif;padding:20px;background:#0f172a;color:#f8fafc;border-radius:12px;">'
          + '<h2 style="color:#34d399;margin-top:0;">Envio gratuito activado</h2>'
          + '<p>Tu app <strong>' + esc(brand) + '</strong> ya puede enviar correos de bienvenida, activacion y recuperacion desde tu APK Android y web sin costo.</p>'
          + '</div>'
      });
      return jsonResponse({ sent: true, email: OWNER_EMAIL });
    }

    if (action === 'welcome') {
      var toEmail = String(data.toEmail || '').trim();
      if (!toEmail || toEmail.indexOf('@') === -1) {
        return jsonResponse({ sent: false, error: 'Correo de destino invalido' });
      }
      var storeName = esc(data.storeName || data.storeCode);
      var storeCode = esc(data.storeCode);
      var adminName = esc(data.adminName);
      var password = esc(data.password);

      MailApp.sendEmail({
        to: toEmail,
        name: brand,
        subject: 'Bienvenido a ' + brand + ' - Tus datos de acceso (' + String(data.storeCode || '') + ')',
        htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0f172a;color:#f8fafc;border-radius:16px;padding:24px;border:1px solid #1e293b;">'
          + '<h2 style="color:#38bdf8;margin-top:0;">¡Bienvenido a ' + esc(brand) + '!</h2>'
          + '<p style="color:#cbd5e1;font-size:14px;">Hola <strong>' + adminName + '</strong>, tu tienda <strong>' + storeName + '</strong> ha sido registrada correctamente.</p>'
          + '<div style="background:#020617;border:1px solid #334155;border-radius:12px;padding:16px;margin:16px 0;">'
          + '<p style="margin:4px 0;font-size:13px;color:#94a3b8;">TUS DATOS DE INICIO DE SESION:</p>'
          + '<p style="margin:6px 0;font-size:14px;"><strong>Codigo de Tienda:</strong> <span style="color:#fbbf24;font-family:monospace;font-size:15px;">' + storeCode + '</span></p>'
          + '<p style="margin:6px 0;font-size:14px;"><strong>Usuario:</strong> ' + adminName + '</p>'
          + '<p style="margin:6px 0;font-size:14px;"><strong>Clave / Contrasena:</strong> <span style="color:#34d399;font-family:monospace;">' + password + '</span></p>'
          + '</div>'
          + '<div style="background:#451a03;border:1px solid #b45309;border-radius:10px;padding:12px;font-size:13px;color:#fde68a;">'
          + '<strong>Estado actual: PENDIENTE DE ACTIVACION.</strong><br/>'
          + 'Solicita tu codigo unico de activacion al administrador del sistema para desbloquear todas las funciones.'
          + '</div></div>'
      });
      return jsonResponse({ sent: true });
    }

    if (action === 'activation') {
      var actEmail = String(data.toEmail || '').trim();
      var activationCode = String(data.activationCode || '').trim();
      if (!actEmail || !activationCode) {
        return jsonResponse({ sent: false, error: 'Datos incompletos para enviar activacion' });
      }
      MailApp.sendEmail({
        to: actEmail,
        name: brand,
        subject: 'Codigo de Activacion - ' + String(data.storeName || data.storeCode || '') + ' (' + brand + ')',
        htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0f172a;color:#f8fafc;border-radius:16px;padding:24px;border:1px solid #1e293b;">'
          + '<h2 style="color:#34d399;margin-top:0;">¡Tu licencia en ' + esc(brand) + ' esta lista!</h2>'
          + '<p style="color:#cbd5e1;font-size:14px;">Ingresa este codigo unico dentro de la aplicacion para activar tu tienda <strong>' + esc(data.storeName || data.storeCode) + '</strong> (' + esc(data.storeCode) + '):</p>'
          + '<div style="background:#020617;border:2px solid #10b981;border-radius:12px;padding:18px;margin:16px 0;text-align:center;">'
          + '<span style="font-family:monospace;font-size:22px;font-weight:bold;letter-spacing:2px;color:#fbbf24;">' + esc(activationCode) + '</span>'
          + '</div>'
          + '<p style="color:#94a3b8;font-size:12px;">Inicia sesion con tu Codigo de Tienda, Usuario y Clave, e ingresa este codigo para desbloquear todas las funciones.</p>'
          + '</div>'
      });
      return jsonResponse({ sent: true });
    }

    if (action === 'recovery') {
      var recEmail = String(data.toEmail || '').trim();
      var recoveryCode = String(data.recoveryCode || '').trim();
      if (!recEmail || !recoveryCode) {
        return jsonResponse({ sent: false, error: 'Datos invalidos para recuperacion' });
      }
      MailApp.sendEmail({
        to: recEmail,
        name: brand,
        subject: 'Codigo de recuperacion de clave - ' + brand,
        htmlBody: '<div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;background:#0f172a;color:#f8fafc;border-radius:16px;padding:24px;border:1px solid #1e293b;">'
          + '<h2 style="color:#38bdf8;margin-top:0;">Recuperacion de Clave · ' + esc(brand) + '</h2>'
          + '<p style="color:#cbd5e1;font-size:14px;">Solicitaste restablecer la clave de <strong>' + esc(data.username) + '</strong> en la tienda <strong>' + esc(data.storeCode) + '</strong>.</p>'
          + '<div style="background:#020617;border:2px solid #0284c7;border-radius:12px;padding:16px;margin:16px 0;text-align:center;">'
          + '<span style="font-family:monospace;font-size:26px;font-weight:bold;letter-spacing:6px;color:#38bdf8;">' + esc(recoveryCode) + '</span>'
          + '</div>'
          + '<p style="color:#94a3b8;font-size:12px;">Este codigo expira en 15 minutos.</p>'
          + '</div>'
      });
      return jsonResponse({ sent: true });
    }

    if (action === 'superadmin_request_code') {
      var otp = String(Math.floor(100000 + Math.random() * 900000));
      CacheService.getScriptCache().put('sa_otp', otp, 600);
      MailApp.sendEmail({
        to: OWNER_EMAIL,
        name: brand + ' Super-Admin',
        subject: 'Tu codigo de acceso Super-Admin: ' + otp,
        htmlBody: '<div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;background:#0f172a;color:#f8fafc;border-radius:16px;padding:24px;border:1px solid #334155;">'
          + '<h2 style="color:#fbbf24;margin-top:0;">Acceso al Panel Super-Admin</h2>'
          + '<p style="color:#cbd5e1;font-size:14px;">Ingresa este codigo de 6 digitos:</p>'
          + '<div style="background:#020617;border:2px solid #f59e0b;border-radius:12px;padding:16px;margin:16px 0;text-align:center;">'
          + '<span style="font-family:monospace;font-size:28px;font-weight:bold;letter-spacing:6px;color:#fbbf24;">' + otp + '</span>'
          + '</div>'
          + '<p style="color:#94a3b8;font-size:12px;">Valido por 10 minutos para ' + OWNER_EMAIL + '.</p>'
          + '</div>'
      });
      return jsonResponse({ sent: true, email: OWNER_EMAIL });
    }

    if (action === 'superadmin_verify_code') {
      var cache = CacheService.getScriptCache();
      var expected = cache.get('sa_otp');
      var submitted = String(data.code || '').trim();
      if (!expected) {
        return jsonResponse({ ok: false, error: 'Primero solicita un codigo nuevo.' });
      }
      if (submitted !== expected) {
        return jsonResponse({ ok: false, error: 'Codigo incorrecto.' });
      }
      cache.remove('sa_otp');
      return jsonResponse({ ok: true, email: OWNER_EMAIL, token: 'gas_verified' });
    }

    return jsonResponse({ sent: false, error: 'Accion no soportada' });
  } catch (err) {
    return jsonResponse({ sent: false, ok: false, error: String(err && err.message ? err.message : err) });
  }
}`;

export function isValidAppsScriptUrl(url?: string): boolean {
  const clean = String(url || '').trim();
  return clean.startsWith('https://script.google.com/');
}

async function postToAppsScript(
  webhookUrl: string,
  payload: Record<string, any>
): Promise<any> {
  const res = await fetch(webhookUrl.trim(), {
    method: 'POST',
    headers: {
      'Content-Type': 'text/plain;charset=utf-8',
    },
    body: JSON.stringify(payload),
    redirect: 'follow',
  });
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error('La URL de Google Apps Script no devolvió una respuesta JSON válida.');
  }
}

async function resolveEmailWebhookUrl(providedUrl?: string): Promise<string> {
  if (isValidAppsScriptUrl(providedUrl)) {
    return String(providedUrl).trim();
  }
  const compufast = await fetchLocalByCodeFromFirestore('COMPUFAST');
  if (isValidAppsScriptUrl(compufast?.emailWebhookUrl)) {
    return String(compufast?.emailWebhookUrl).trim();
  }
  return '';
}

export async function testAppsScriptConnection(
  webhookUrl: string,
  brandName: string
): Promise<{ sent: boolean; error?: string }> {
  if (!isValidAppsScriptUrl(webhookUrl)) {
    return {
      sent: false,
      error: 'La URL debe empezar con https://script.google.com/...',
    };
  }
  try {
    const json = await postToAppsScript(webhookUrl, {
      action: 'test',
      brandName,
    });
    if (json?.sent) {
      return { sent: true };
    }
    return { sent: false, error: json?.error || 'No se pudo enviar el correo de prueba.' };
  } catch (err: any) {
    return {
      sent: false,
      error:
        err?.message ||
        'No se pudo conectar con Google Apps Script. Verifica que esté implementado como "Cualquier persona".',
    };
  }
}

export async function sendWelcomeEmail(
  payload: {
    toEmail: string;
    storeName: string;
    storeCode: string;
    adminName: string;
    password: string;
    brandName: string;
  },
  webhookUrl?: string
): Promise<{ sent: boolean; error?: string }> {
  const scriptUrl = await resolveEmailWebhookUrl(webhookUrl);
  if (scriptUrl) {
    try {
      const json = await postToAppsScript(scriptUrl, {
        action: 'welcome',
        ...payload,
      });
      return { sent: Boolean(json?.sent), error: json?.error };
    } catch (err: any) {
      return { sent: false, error: err?.message };
    }
  }

  if (isNativeAndroidApp()) {
    return { sent: false, error: 'webhook_not_configured' };
  }

  try {
    const res = await fetch(getApiUrl('/api/email/welcome'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const contentType = res.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { sent: false };
    }
    const json = await res.json();
    return { sent: Boolean(json?.sent), error: json?.error };
  } catch {
    return { sent: false };
  }
}

export async function sendActivationEmail(
  payload: {
    toEmail: string;
    storeName: string;
    storeCode: string;
    activationCode: string;
    brandName: string;
  },
  webhookUrl?: string
): Promise<{ sent: boolean; reason?: string; error?: string }> {
  const scriptUrl = await resolveEmailWebhookUrl(webhookUrl);
  if (scriptUrl) {
    try {
      const json = await postToAppsScript(scriptUrl, {
        action: 'activation',
        ...payload,
      });
      return { sent: Boolean(json?.sent), error: json?.error };
    } catch (err: any) {
      return {
        sent: false,
        error: err?.message || 'Error al conectar con Google Apps Script.',
      };
    }
  }

  if (isNativeAndroidApp()) {
    return {
      sent: false,
      reason: 'webhook_not_configured',
      error:
        'Configura tu enlace gratuito de Google Apps Script arriba en Super-Admin para enviar correos desde el APK.',
    };
  }

  try {
    const resp = await fetch(getApiUrl('/api/email/activation'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        sent: false,
        error:
          'Configura tu enlace gratuito de Google Apps Script en Super-Admin para enviar correos desde aquí.',
      };
    }
    return await resp.json();
  } catch {
    return { sent: false, error: 'Error de conexión al enviar correo.' };
  }
}

export async function sendRecoveryEmail(
  payload: {
    toEmail: string;
    storeCode: string;
    username: string;
    recoveryCode: string;
    brandName: string;
  },
  webhookUrl?: string
): Promise<{ sent: boolean; reason?: string; error?: string }> {
  const scriptUrl = await resolveEmailWebhookUrl(webhookUrl);
  if (scriptUrl) {
    try {
      const json = await postToAppsScript(scriptUrl, {
        action: 'recovery',
        ...payload,
      });
      return { sent: Boolean(json?.sent), error: json?.error };
    } catch (err: any) {
      return {
        sent: false,
        error: err?.message || 'No se pudo enviar el correo de recuperación.',
      };
    }
  }

  if (isNativeAndroidApp()) {
    return {
      sent: false,
      reason: 'smtp_not_configured',
      error:
        'El envío por correo aún no está conectado. Toca "Verificar con mi Google del celular" arriba.',
    };
  }

  try {
    const resp = await fetch(getApiUrl('/api/email/recovery'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        sent: false,
        error: 'No se pudo conectar al servicio de correo. Verifica con tu Google del celular.',
      };
    }
    return await resp.json();
  } catch {
    return { sent: false, error: 'Error de conexión al enviar correo.' };
  }
}

export async function requestSuperAdminOtp(
  webhookUrl?: string
): Promise<{ sent: boolean; error?: string }> {
  const scriptUrl = await resolveEmailWebhookUrl(webhookUrl);
  if (scriptUrl) {
    try {
      const json = await postToAppsScript(scriptUrl, {
        action: 'superadmin_request_code',
      });
      return { sent: Boolean(json?.sent), error: json?.error };
    } catch (err: any) {
      return {
        sent: false,
        error: err?.message || 'No se pudo solicitar el código vía Apps Script.',
      };
    }
  }

  if (isNativeAndroidApp()) {
    return {
      sent: false,
      error: 'Usa tu usuario y clave de COMPUFAST arriba, o configura Google Apps Script dentro del panel.',
    };
  }

  try {
    const resp = await fetch(getApiUrl('/api/superadmin/request-code'), {
      method: 'POST',
    });
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return {
        sent: false,
        error: 'Usa tu usuario y clave de COMPUFAST arriba para entrar directo.',
      };
    }
    return await resp.json();
  } catch {
    return {
      sent: false,
      error: 'No se pudo contactar al servidor. Usa el acceso directo arriba.',
    };
  }
}

export async function verifySuperAdminOtp(
  code: string,
  webhookUrl?: string
): Promise<{ ok: boolean; token?: string; error?: string }> {
  const scriptUrl = await resolveEmailWebhookUrl(webhookUrl);
  if (scriptUrl) {
    try {
      const json = await postToAppsScript(scriptUrl, {
        action: 'superadmin_verify_code',
        code,
      });
      return { ok: Boolean(json?.ok), token: json?.token, error: json?.error };
    } catch (err: any) {
      return { ok: false, error: err?.message || 'Error al verificar código.' };
    }
  }

  try {
    const resp = await fetch(getApiUrl('/api/superadmin/verify-code'), {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ code }),
    });
    const contentType = resp.headers.get('content-type') || '';
    if (!contentType.includes('application/json')) {
      return { ok: false, error: 'Respuesta inválida del servidor.' };
    }
    return await resp.json();
  } catch {
    return { ok: false, error: 'Error de conexión al verificar código.' };
  }
}
