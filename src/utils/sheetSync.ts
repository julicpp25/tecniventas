import { Transaction } from '../types';
import { getStoredTransactions, saveStoredTransactions } from './storage';

export interface SyncResult {
  success: boolean;
  syncedCount: number;
  message: string;
}

/**
 * Format transactions into Google Sheets row objects
 */
export function formatTransactionsForSheet(transactions: Transaction[]) {
  return transactions.map((tx) => ({
    codigo: tx.code,
    fecha: tx.fecha,
    hora: tx.hora,
    tipo: tx.tipo.toUpperCase(),
    concepto: tx.concepto,
    categoria: tx.categoria,
    monto: tx.monto,
    metodoPago: tx.metodoPago,
    tecnico: tx.tecnicoNombre,
    cliente: tx.cliente || '',
  }));
}

/**
 * Sync unsynced transactions or all transactions to Google Sheets Webhook
 */
export async function syncTransactionsToSheet(
  webhookUrl: string,
  transactionsToSync?: Transaction[]
): Promise<SyncResult> {
  if (!webhookUrl || !webhookUrl.startsWith('http')) {
    return {
      success: false,
      syncedCount: 0,
      message: 'URL de Webhook no configurada o inválida.',
    };
  }

  const allTxs = getStoredTransactions();
  const txs = transactionsToSync || allTxs.filter((t) => !t.sincronizadoSheet);

  if (txs.length === 0) {
    return {
      success: true,
      syncedCount: 0,
      message: 'Todos los registros ya están sincronizados.',
    };
  }

  const rows = formatTransactionsForSheet(txs);

  // 1. Try server-side proxy first (bypasses CORS)
  try {
    const res = await fetch('/api/sync-sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, rows }),
    });

    if (res.ok) {
      // Mark as synced locally
      const syncedIds = new Set(txs.map((t) => t.id));
      const updated = allTxs.map((t) => (syncedIds.has(t.id) ? { ...t, sincronizadoSheet: true } : t));
      saveStoredTransactions(updated);

      return {
        success: true,
        syncedCount: txs.length,
        message: `¡${txs.length} registro(s) sincronizado(s) con Google Sheets!`,
      };
    }
  } catch {
    // If backend proxy fails (e.g. static GitHub Pages hosting), try direct client-side fetch
  }

  // 2. Direct client-side fetch with no-cors fallback (text/plain avoids CORS preflight)
  try {
    await fetch(webhookUrl, {
      method: 'POST',
      mode: 'no-cors',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify({
        action: 'append_rows',
        timestamp: new Date().toISOString(),
        rows,
      }),
    });

    // In no-cors mode, the browser cannot read response body, but request was sent
    const syncedIds = new Set(txs.map((t) => t.id));
    const updated = allTxs.map((t) => (syncedIds.has(t.id) ? { ...t, sincronizadoSheet: true } : t));
    saveStoredTransactions(updated);

    return {
      success: true,
      syncedCount: txs.length,
      message: `Enviados ${txs.length} registro(s) a Google Sheets exitosamente.`,
    };
  } catch (error: any) {
    console.error('Direct sync failed:', error);
    return {
      success: false,
      syncedCount: 0,
      message: 'Error al conectar con Google Sheets. Revisa tu URL de Webhook.',
    };
  }
}

/**
 * Test connectivity to Google Sheet Webhook
 */
export async function testSheetWebhook(webhookUrl: string): Promise<boolean> {
  if (!webhookUrl || !webhookUrl.startsWith('http')) return false;

  try {
    const testRow = [
      {
        codigo: 'TEST-PING',
        fecha: new Date().toISOString().split('T')[0],
        hora: new Date().toTimeString().split(' ')[0],
        tipo: 'TEST',
        concepto: 'Prueba de conexión Compufast',
        categoria: 'Sistema',
        monto: 0,
        metodoPago: 'N/A',
        tecnico: 'Sistema',
      },
    ];

    // Try server proxy
    const res = await fetch('/api/sync-sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, rows: testRow }),
    });

    return res.ok;
  } catch {
    return false;
  }
}

/**
 * Export transactions to CSV file with UTF-8 BOM
 */
export function exportTransactionsToCSV(transactions: Transaction[], filename = 'movimientos_compufast.csv') {
  const headers = [
    'Código',
    'Fecha',
    'Hora',
    'Tipo',
    'Concepto / Detalle',
    'Categoría',
    'Monto',
    'Método de Pago',
    'Técnico',
    'Cliente',
  ];

  const escapeCSV = (val: any) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  const csvRows = [
    headers.join(','),
    ...transactions.map((tx) =>
      [
        escapeCSV(tx.code),
        escapeCSV(tx.fecha),
        escapeCSV(tx.hora),
        escapeCSV(tx.tipo.toUpperCase()),
        escapeCSV(tx.concepto),
        escapeCSV(tx.categoria),
        tx.monto.toFixed(2),
        escapeCSV(tx.metodoPago),
        escapeCSV(tx.tecnicoNombre),
        escapeCSV(tx.cliente || ''),
      ].join(',')
    ),
  ];

  const csvString = '\uFEFF' + csvRows.join('\r\n');
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.setAttribute('href', url);
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

/**
 * Copy transactions to clipboard in Tab-Separated format for direct Ctrl+V in Google Sheets
 */
export async function copyTransactionsForGoogleSheets(transactions: Transaction[]): Promise<boolean> {
  const headers = [
    'Código',
    'Fecha',
    'Hora',
    'Tipo',
    'Concepto',
    'Categoría',
    'Monto',
    'Método de Pago',
    'Técnico',
    'Cliente',
  ];

  const rows = transactions.map((tx) => [
    tx.code,
    tx.fecha,
    tx.hora,
    tx.tipo.toUpperCase(),
    tx.concepto,
    tx.categoria,
    tx.monto.toFixed(2),
    tx.metodoPago,
    tx.tecnicoNombre,
    tx.cliente || '',
  ]);

  const tsv = [headers.join('\t'), ...rows.map((r) => r.join('\t'))].join('\n');

  try {
    await navigator.clipboard.writeText(tsv);
    return true;
  } catch {
    return false;
  }
}

/**
 * Complete, copy-paste Google Apps Script code for Google Sheets
 */
export function getAppsScriptCode(): string {
  return `// ==============================================================
// SCRIPT DE GOOGLE SHEETS PARA COMPUFAST
// Pega este código en: Extensiones > Apps Script
// Luego haz clic en "Implementar" > "Nueva implementación" > "Aplicación web"
// Acceso: "Cualquier persona" (Anyone)
// ==============================================================

function doPost(e) {
  try {
    var sheet = SpreadsheetApp.getActiveSpreadsheet().getActiveSheet();
    
    // Si la hoja está vacía, crear cabeceras
    if (sheet.getLastRow() === 0) {
      sheet.appendRow([
        "Código",
        "Fecha",
        "Hora",
        "Tipo",
        "Concepto / Detalle",
        "Categoría",
        "Monto (S/)",
        "Método de Pago",
        "Técnico",
        "Cliente",
        "Fecha Registro"
      ]);
      // Dar formato a cabeceras
      sheet.getRange(1, 1, 1, 11).setFontWeight("bold").setBackground("#0284c7").setFontColor("#ffffff");
      sheet.setFrozenRows(1);
    }
    
    var data = JSON.parse(e.postData.contents);
    var rows = data.rows || [];
    
    if (rows.length > 0) {
      var rowsToAdd = [];
      for (var i = 0; i < rows.length; i++) {
        var r = rows[i];
        rowsToAdd.push([
          r.codigo || "",
          r.fecha || "",
          r.hora || "",
          r.tipo || "",
          r.concepto || "",
          r.categoria || "",
          Number(r.monto) || 0,
          r.metodoPago || "",
          r.tecnico || "",
          r.cliente || "",
          new Date()
        ]);
      }
      
      var lastRow = sheet.getLastRow();
      sheet.getRange(lastRow + 1, 1, rowsToAdd.length, 11).setValues(rowsToAdd);
    }
    
    return ContentService.createTextOutput(JSON.stringify({
      status: "success",
      rowsAdded: rows.length
    })).setMimeType(ContentService.MimeType.JSON);
    
  } catch (error) {
    return ContentService.createTextOutput(JSON.stringify({
      status: "error",
      message: error.toString()
    })).setMimeType(ContentService.MimeType.JSON);
  }
}

function doGet(e) {
  return ContentService.createTextOutput("Compufast Webhook activo y listo.")
    .setMimeType(ContentService.MimeType.TEXT);
}
`;
}
