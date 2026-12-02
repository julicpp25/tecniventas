// Configuración de sincronización segura para Compufast
// Protegido contra modificaciones desde la interfaz de usuario.

export const APP_CONFIG = {
  // URL de Webhook de Google Apps Script fija y protegida.
  // Se puede configurar aquí directamente o mediante la variable de entorno VITE_GOOGLE_SHEETS_WEBHOOK_URL.
  GOOGLE_SHEETS_WEBHOOK_URL:
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_SHEETS_WEBHOOK_URL) ||
    'https://script.google.com/macros/s/AKfycbxn_frb3Jqnm1i1O9d3sMxT977SENKBoS7yTeGfxCAhyGPy79Uapw-v6gZ-YSjFpiOL/exec',

  // El correo del propietario para instrucciones
  OWNER_EMAIL: 'juliocporrasp1985@gmail.com',

  // Sincronización automática siempre activa
  AUTO_SYNC_ENABLED: true,

  // Enlace directo a Google Sheets para ver en tiempo real
  DEFAULT_SPREADSHEET_URL:
    (typeof import.meta !== 'undefined' && import.meta.env?.VITE_GOOGLE_SHEET_URL) ||
    'https://docs.google.com/spreadsheets/',
};
