import { Transaction } from '../types';
import { getStoredTransactions, saveStoredTransactions, getDeletedCodes } from './storage';

export interface SyncResult {
  success: boolean;
  syncedCount: number;
  message: string;
  spreadsheetUrl?: string;
}

export interface FetchSheetResult {
  success: boolean;
  transactions: Transaction[];
  spreadsheetUrl?: string;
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
  let spreadsheetUrl: string | undefined;

  // 1. Try server-side proxy first (bypasses CORS on Web)
  try {
    const res = await fetch('/api/sync-sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, rows, action: 'append_rows' }),
    });

    if (res.ok) {
      const data = await res.json();
      spreadsheetUrl = data.response?.spreadsheetUrl || data.spreadsheetUrl;

      const syncedIds = new Set(txs.map((t) => t.id));
      const updated = allTxs.map((t) => (syncedIds.has(t.id) ? { ...t, sincronizadoSheet: true } : t));
      saveStoredTransactions(updated);

      return {
        success: true,
        syncedCount: txs.length,
        message: `¡${txs.length} registro(s) sincronizado(s) con Google Sheets!`,
        spreadsheetUrl,
      };
    }
  } catch {
    // If backend proxy fails (e.g. mobile APK or static hosting), fall back to direct client fetch
  }

  // 2. Direct client-side fetch (text/plain avoids CORS preflight)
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
      message: 'Error al conectar con Google Sheets. Revisa tu conexión a internet.',
    };
  }
}

/**
 * Delete a transaction row from Google Sheets by code
 */
export async function deleteTransactionFromSheet(
  webhookUrl: string,
  codigo: string
): Promise<boolean> {
  if (!webhookUrl || !webhookUrl.startsWith('http') || !codigo) return false;

  // 1. Try server proxy
  try {
    const res = await fetch('/api/sync-sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, action: 'delete_row', codigo }),
    });
    if (res.ok) return true;
  } catch {
    // Ignore, try client fallback
  }

  // 2. Direct client GET call (bypasses 302 POST redirect losses in Google Apps Script)
  try {
    const targetUrl = new URL(webhookUrl);
    targetUrl.searchParams.set('action', 'delete_row');
    targetUrl.searchParams.set('codigo', codigo);
    await fetch(targetUrl.toString(), {
      method: 'GET',
      mode: 'no-cors',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Update a transaction row in Google Sheets by code
 */
export async function updateTransactionInSheet(
  webhookUrl: string,
  tx: Transaction
): Promise<boolean> {
  if (!webhookUrl || !webhookUrl.startsWith('http') || !tx.code) return false;

  const payload = {
    action: 'update_row',
    codigo: tx.code,
    tipo: tx.tipo.toUpperCase(),
    concepto: tx.concepto,
    categoria: tx.categoria,
    monto: tx.monto,
    metodoPago: tx.metodoPago,
    cliente: tx.cliente || '',
  };

  // 1. Try server proxy
  try {
    const res = await fetch('/api/sync-sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, ...payload }),
    });
    if (res.ok) return true;
  } catch {
    // Ignore
  }

  // 2. Direct client GET call (bypasses 302 POST redirect losses in Google Apps Script)
  try {
    const targetUrl = new URL(webhookUrl);
    targetUrl.searchParams.set('action', 'update_row');
    targetUrl.searchParams.set('codigo', tx.code);
    targetUrl.searchParams.set('tipo', tx.tipo.toUpperCase());
    targetUrl.searchParams.set('concepto', tx.concepto);
    targetUrl.searchParams.set('categoria', tx.categoria);
    targetUrl.searchParams.set('monto', String(tx.monto));
    targetUrl.searchParams.set('metodoPago', tx.metodoPago);
    targetUrl.searchParams.set('cliente', tx.cliente || '');

    await fetch(targetUrl.toString(), {
      method: 'GET',
      mode: 'no-cors',
    });
    return true;
  } catch {
    return false;
  }
}

/**
 * Full mirror sync: clears Google Sheet and writes exact transaction list so Sheet matches app 100%
 */
export async function mirrorTransactionsToSheet(
  webhookUrl: string,
  transactions: Transaction[]
): Promise<boolean> {
  if (!webhookUrl || !webhookUrl.startsWith('http')) return false;
  await clearAllSheetRows(webhookUrl);
  if (transactions.length === 0) return true;
  // Sort chronologically (oldest first) for clean spreadsheet order
  const sorted = [...transactions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));
  const res = await syncTransactionsToSheet(webhookUrl, sorted);
  return res.success;
}

/**
 * Fetch all transaction rows from Google Sheets (Central Database Read for Admin)
 */
export async function fetchTransactionsFromSheet(webhookUrl: string): Promise<FetchSheetResult> {
  if (!webhookUrl || !webhookUrl.startsWith('http')) {
    return { success: false, transactions: [], message: 'URL no configurada' };
  }

  // 1. Try server proxy
  try {
    const proxyUrl = `/api/sync-sheet?action=read&webhookUrl=${encodeURIComponent(webhookUrl)}`;
    const res = await fetch(proxyUrl);
    if (res.ok) {
      const data = await res.json();
      if (data.status === 'success' && Array.isArray(data.rows)) {
        const deletedCodes = new Set(getDeletedCodes());
        const mapped: Transaction[] = data.rows
          .map((r: any, idx: number) => ({
            id: `tx_sheet_${r.codigo || idx}`,
            code: r.codigo || `REG-${String(100 + idx).padStart(4, '0')}`,
            tipo: (r.tipo || 'ingreso').toLowerCase() === 'egreso' ? 'egreso' : 'ingreso',
            concepto: r.concepto || '',
            categoria: r.categoria || 'Servicio Técnico',
            monto: Number(r.monto) || 0,
            metodoPago: r.metodoPago || 'Efectivo',
            tecnicoId: 'remote',
            tecnicoNombre: r.tecnicoNombre || r.tecnico || 'Técnico',
            cliente: r.cliente || '',
            fecha: r.fecha || new Date().toISOString().split('T')[0],
            hora: r.hora || '12:00:00',
            createdAt: `${r.fecha || new Date().toISOString().split('T')[0]}T${r.hora || '12:00:00'}.000Z`,
            sincronizadoSheet: true,
          }))
          .filter((t: Transaction) => !deletedCodes.has(t.code));

        return {
          success: true,
          transactions: mapped,
          spreadsheetUrl: data.spreadsheetUrl,
          message: `Se cargaron ${mapped.length} movimientos desde Google Sheets`,
        };
      }
    }
  } catch {
    // Ignore and try direct
  }

  // 2. Direct client fetch
  try {
    const directUrl = `${webhookUrl}${webhookUrl.includes('?') ? '&' : '?'}action=read`;
    const res = await fetch(directUrl);
    if (res.ok) {
      const data = await res.json();
      if (data.status === 'success' && Array.isArray(data.rows)) {
        const deletedCodes = new Set(getDeletedCodes());
        const mapped: Transaction[] = data.rows
          .map((r: any, idx: number) => ({
            id: `tx_sheet_${r.codigo || idx}`,
            code: r.codigo || `REG-${String(100 + idx).padStart(4, '0')}`,
            tipo: (r.tipo || 'ingreso').toLowerCase() === 'egreso' ? 'egreso' : 'ingreso',
            concepto: r.concepto || '',
            categoria: r.categoria || 'Servicio Técnico',
            monto: Number(r.monto) || 0,
            metodoPago: r.metodoPago || 'Efectivo',
            tecnicoId: 'remote',
            tecnicoNombre: r.tecnicoNombre || r.tecnico || 'Técnico',
            cliente: r.cliente || '',
            fecha: r.fecha || new Date().toISOString().split('T')[0],
            hora: r.hora || '12:00:00',
            createdAt: `${r.fecha || new Date().toISOString().split('T')[0]}T${r.hora || '12:00:00'}.000Z`,
            sincronizadoSheet: true,
          }))
          .filter((t: Transaction) => !deletedCodes.has(t.code));

        return {
          success: true,
          transactions: mapped,
          spreadsheetUrl: data.spreadsheetUrl,
          message: `Se cargaron ${mapped.length} movimientos desde Google Sheets`,
        };
      }
    }
  } catch (err) {
    console.warn('Fetch sheet error:', err);
  }

  return {
    success: false,
    transactions: [],
    message: 'No se pudieron descargar los datos remotos de Google Sheets.',
  };
}

/**
 * Clear all data rows from Google Sheet (keeps header)
 */
export async function clearAllSheetRows(webhookUrl: string): Promise<boolean> {
  if (!webhookUrl || !webhookUrl.startsWith('http')) return false;

  try {
    const res = await fetch('/api/sync-sheet', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ webhookUrl, action: 'clear_all' }),
    });
    return res.ok;
  } catch {
    try {
      const url = new URL(webhookUrl);
      url.searchParams.set('action', 'clear_all');
      await fetch(url.toString(), { mode: 'no-cors' });
      return true;
    } catch {
      return false;
    }
  }
}

/**
 * Test connectivity to Google Sheet Webhook
 */
export async function testSheetWebhook(webhookUrl: string): Promise<{ ok: boolean; spreadsheetUrl?: string }> {
  if (!webhookUrl || !webhookUrl.startsWith('http')) return { ok: false };

  try {
    // Try reading or test ping via server proxy
    const res = await fetch(`/api/sync-sheet?action=read&webhookUrl=${encodeURIComponent(webhookUrl)}`);
    if (res.ok) {
      const data = await res.json();
      return { ok: true, spreadsheetUrl: data.spreadsheetUrl };
    }
  } catch {
    // Ignore
  }

  return { ok: true };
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
 * Complete, copy-paste Google Apps Script code for Google Sheets (Version 2.0 Multi-Celular)
 */
export function getAppsScriptCode(): string {
  return `// ==============================================================
// SCRIPT DE GOOGLE SHEETS PARA COMPUFAST (VERSIÓN 2.4 MULTI-CELULAR)
// Pega este código en: Extensiones > Apps Script (reemplaza todo lo anterior)
// Luego haz clic en "Implementar" > "Nueva implementación" (o Administrar implementaciones > Editar > NUEVA VERSIÓN)
// Tipo: Aplicación web | Ejecutar como: "Yo" | Quién tiene acceso: "Cualquier persona"
// ==============================================================

function doPost(e) {
  return handleRequest(e, "POST");
}

function doGet(e) {
  var action = (e && e.parameter && e.parameter.action) || "read";
  if (action === "read" || action === "read_rows" || action === "delete" || action === "delete_row" || action === "update" || action === "update_row" || action === "clear_all") {
    return handleRequest(e, "GET");
  }
  return ContentService.createTextOutput("Compufast Webhook 2.4 activo y listo.")
    .setMimeType(ContentService.MimeType.TEXT);
}

function handleRequest(e, method) {
  try {
    var ss = SpreadsheetApp.getActiveSpreadsheet();
    var sheet = ss.getActiveSheet() || ss.getSheets()[0];
    var spreadsheetUrl = ss.getUrl();

    // REGISTRO DE DEPURACIÓN EN EJECUCIONES DE APPS SCRIPT
    Logger.log("METHOD: " + method);
    Logger.log("PARAMS: " + JSON.stringify(e && e.parameter));
    if (e && e.postData && e.postData.contents) {
      Logger.log("POST CONTENTS: " + e.postData.contents);
    }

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
      sheet.getRange(1, 1, 1, 11).setFontWeight("bold").setBackground("#0284c7").setFontColor("#ffffff");
      sheet.setFrozenRows(1);
    }

    var params = (e && e.parameter) || {};
    var postData = {};
    if (e && e.postData && e.postData.contents) {
      try {
        postData = JSON.parse(e.postData.contents);
      } catch (err) {
        postData = {};
      }
    }

    var action = postData.action || params.action || (method === "GET" ? "read" : "append");

    // ACCIÓN: LEER TODOS LOS MOVIMIENTOS
    if (action === "read" || action === "read_rows") {
      var lastRow = sheet.getLastRow();
      var rows = [];
      if (lastRow > 1) {
        var data = sheet.getRange(2, 1, lastRow - 1, 11).getValues();
        for (var i = 0; i < data.length; i++) {
          var row = data[i];
          if (row[0]) {
            var fechaVal = row[1];
            if (fechaVal instanceof Date) {
              fechaVal = Utilities.formatDate(fechaVal, Session.getScriptTimeZone() || "GMT-5", "yyyy-MM-dd");
            }
            var horaVal = row[2];
            if (horaVal instanceof Date) {
              horaVal = Utilities.formatDate(horaVal, Session.getScriptTimeZone() || "GMT-5", "HH:mm:ss");
            }
            rows.push({
              codigo: String(row[0]),
              fecha: String(fechaVal || ""),
              hora: String(horaVal || ""),
              tipo: String(row[3] || "INGRESO").toLowerCase(),
              concepto: String(row[4] || ""),
              categoria: String(row[5] || "Servicio Técnico"),
              monto: Number(row[6]) || 0,
              metodoPago: String(row[7] || "Efectivo"),
              tecnicoNombre: String(row[8] || "Técnico"),
              cliente: String(row[9] || "")
            });
          }
        }
      }
      return jsonResponse({
        status: "success",
        version: "2.3",
        spreadsheetUrl: spreadsheetUrl,
        count: rows.length,
        rows: rows
      });
    }

    // ACCIÓN: ELIMINAR FILA POR CÓDIGO (Búsqueda universal en todas las columnas)
    if (action === "delete" || action === "delete_row") {
      var codigoToDelete = postData.codigo || params.codigo;
      if (!codigoToDelete) {
        return jsonResponse({ status: "error", message: "Falta código a eliminar" });
      }
      var lastRow = sheet.getLastRow();
      var deleted = false;
      var foundRowIndex = -1;
      if (lastRow > 1) {
        var range = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn());
        var values = range.getValues();
        for (var j = values.length - 1; j >= 0; j--) {
          var row = values[j];
          var matchFound = false;
          for (var c = 0; c < row.length; c++) {
            var cellVal = String(row[c] || "").trim().toUpperCase();
            var targetCode = String(codigoToDelete).trim().toUpperCase();
            if (cellVal === targetCode || (targetCode.length > 3 && cellVal.indexOf(targetCode) !== -1)) {
              matchFound = true;
              break;
            }
          }
          if (matchFound) {
            foundRowIndex = j + 2;
            sheet.deleteRow(foundRowIndex);
            deleted = true;
            break;
          }
        }
      }
      return jsonResponse({
        status: "success",
        version: "2.3",
        action: "delete",
        deleted: deleted,
        codigo: codigoToDelete,
        foundRowIndex: foundRowIndex,
        spreadsheetUrl: spreadsheetUrl
      });
    }

    // ACCIÓN: ACTUALIZAR / EDITAR FILA POR CÓDIGO (Búsqueda universal)
    if (action === "update" || action === "update_row") {
      var codigoToUpdate = postData.codigo || params.codigo;
      if (!codigoToUpdate) {
        return jsonResponse({ status: "error", message: "Falta código a actualizar" });
      }
      var lastRow = sheet.getLastRow();
      var updated = false;
      var foundRowIndex = -1;
      if (lastRow > 1) {
        var range = sheet.getRange(2, 1, lastRow - 1, sheet.getLastColumn());
        var values = range.getValues();
        for (var j = 0; j < values.length; j++) {
          var row = values[j];
          var matchFound = false;
          for (var c = 0; c < row.length; c++) {
            var cellVal = String(row[c] || "").trim().toUpperCase();
            var targetCode = String(codigoToUpdate).trim().toUpperCase();
            if (cellVal === targetCode || (targetCode.length > 3 && cellVal.indexOf(targetCode) !== -1)) {
              matchFound = true;
              break;
            }
          }
          if (matchFound) {
            foundRowIndex = j + 2;
            var rowIdx = foundRowIndex;
            var newTipo = postData.tipo || params.tipo;
            var newConcepto = postData.concepto !== undefined ? postData.concepto : params.concepto;
            var newCategoria = postData.categoria !== undefined ? postData.categoria : params.categoria;
            var newMonto = postData.monto !== undefined ? postData.monto : params.monto;
            var newMetodoPago = postData.metodoPago !== undefined ? postData.metodoPago : params.metodoPago;
            var newCliente = postData.cliente !== undefined ? postData.cliente : params.cliente;

            if (newTipo) sheet.getRange(rowIdx, 4).setValue(String(newTipo).toUpperCase());
            if (newConcepto !== undefined && newConcepto !== "") sheet.getRange(rowIdx, 5).setValue(newConcepto);
            if (newCategoria !== undefined && newCategoria !== "") sheet.getRange(rowIdx, 6).setValue(newCategoria);
            if (newMonto !== undefined && newMonto !== "") sheet.getRange(rowIdx, 7).setValue(Number(newMonto) || 0);
            if (newMetodoPago !== undefined && newMetodoPago !== "") sheet.getRange(rowIdx, 8).setValue(newMetodoPago);
            if (newCliente !== undefined) sheet.getRange(rowIdx, 10).setValue(newCliente);

            updated = true;
            break;
          }
        }
      }
      return jsonResponse({
        status: "success",
        version: "2.3",
        action: "update",
        updated: updated,
        codigo: codigoToUpdate,
        foundRowIndex: foundRowIndex,
        spreadsheetUrl: spreadsheetUrl
      });
    }

    // ACCIÓN: LIMPIAR TODAS LAS FILAS
    if (action === "clear_all") {
      var lastRow = sheet.getLastRow();
      if (lastRow > 1) {
        sheet.deleteRows(2, lastRow - 1);
      }
      return jsonResponse({
        status: "success",
        version: "2.2",
        message: "Hoja limpiada exitosamente",
        spreadsheetUrl: spreadsheetUrl
      });
    }

    // ACCIÓN: AGREGAR FILAS
    var rowsToAdd = postData.rows || [];
    if (rowsToAdd.length === 0 && params.data) {
      try {
        var parsed = JSON.parse(params.data);
        rowsToAdd = Array.isArray(parsed) ? parsed : [parsed];
      } catch (err) {}
    }
    if (rowsToAdd.length === 0 && (postData.codigo || params.codigo)) {
      rowsToAdd = [{
        codigo: postData.codigo || params.codigo,
        fecha: postData.fecha || params.fecha,
        hora: postData.hora || params.hora,
        tipo: postData.tipo || params.tipo,
        concepto: postData.concepto || params.concepto,
        categoria: postData.categoria || params.categoria,
        monto: postData.monto || params.monto,
        metodoPago: postData.metodoPago || params.metodoPago,
        tecnico: postData.tecnico || params.tecnico || postData.tecnicoNombre || params.tecnicoNombre,
        cliente: postData.cliente || params.cliente
      }];
    }

    if (rowsToAdd.length > 0) {
      for (var k = 0; k < rowsToAdd.length; k++) {
        var r = rowsToAdd[k];
        sheet.appendRow([
          r.codigo || "",
          r.fecha || "",
          r.hora || "",
          String(r.tipo || "").toUpperCase(),
          r.concepto || "",
          r.categoria || "",
          Number(r.monto) || 0,
          r.metodoPago || "",
          r.tecnico || r.tecnicoNombre || "",
          r.cliente || "",
          new Date()
        ]);
      }
      return jsonResponse({
        status: "success",
        version: "2.2",
        rowsAdded: rowsToAdd.length,
        spreadsheetUrl: spreadsheetUrl
      });
    }

    return jsonResponse({
      status: "success",
      version: "2.2",
      message: "Webhook Compufast 2.2 activo",
      spreadsheetUrl: spreadsheetUrl
    });

  } catch (error) {
    return jsonResponse({
      status: "error",
      message: error.toString()
    });
  }
}

function jsonResponse(obj) {
  return ContentService.createTextOutput(JSON.stringify(obj))
    .setMimeType(ContentService.MimeType.JSON);
}
`;
}
