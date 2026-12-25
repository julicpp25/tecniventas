import {
  BackupPayload,
  Product,
  ServiceOrder,
  ShiftRecord,
  StoreLocal,
  Transaction,
  User,
} from '../types';
import { formatDateYYYYMMDD, normalizeLocalCode } from './storage';

const BACKUP_SCHEMA_VERSION = 2;
const AUTO_BACKUP_RETENTION = 7;

export interface AutoBackupEntry {
  id: string;
  date: string;
  createdAt: string;
  localCode: string;
  storeName: string;
  counts: BackupPayload['counts'];
  payload: BackupPayload;
}

function getAutoBackupKey(localCode: string): string {
  return `tecnicontrol_auto_backups_v1_${normalizeLocalCode(localCode)}`;
}

export function buildBackupPayload(params: {
  local: StoreLocal;
  transactions: Transaction[];
  serviceOrders: ServiceOrder[];
  products: Product[];
  shifts: ShiftRecord[];
  users: User[];
}): BackupPayload {
  const code = normalizeLocalCode(params.local.code);
  const ingresos = params.transactions.filter((t) => t.tipo === 'ingreso').length;
  const egresos = params.transactions.filter((t) => t.tipo === 'egreso').length;

  return {
    schemaVersion: BACKUP_SCHEMA_VERSION,
    app: 'TecniControl 360',
    createdAt: new Date().toISOString(),
    localCode: code,
    storeName: params.local.name || code,
    storeConfig: {
      name: params.local.name,
      logoUrl: params.local.logoUrl,
      telefono: params.local.telefono,
      direccion: params.local.direccion,
      diasAbandono: params.local.diasAbandono,
      clausulaAbandono: params.local.clausulaAbandono,
      customOrderText: params.local.customOrderText,
      rubroPreset: params.local.rubroPreset,
      stockUmbralDefault: params.local.stockUmbralDefault,
      allowTechMinorExpenses: params.local.allowTechMinorExpenses,
    },
    counts: {
      transactions: params.transactions.length,
      ingresos,
      egresos,
      serviceOrders: params.serviceOrders.length,
      products: params.products.length,
      shifts: params.shifts.length,
      users: params.users.length,
    },
    data: {
      transactions: params.transactions,
      serviceOrders: params.serviceOrders,
      products: params.products,
      shifts: params.shifts,
      users: params.users,
    },
  };
}

export async function exportBackupJSON(payload: BackupPayload): Promise<'shared' | 'downloaded'> {
  const dateTag = formatDateYYYYMMDD(new Date());
  const safeCode = normalizeLocalCode(payload.localCode).replace(/[^A-Z0-9_-]/g, '_');
  const fileName = `Respaldo_${safeCode}_${dateTag}.json`;
  const jsonStr = JSON.stringify(payload, null, 2);
  const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8;' });

  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  if (isMobile && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'application/json' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Respaldo ${payload.storeName} (${dateTag})`,
          text: `Copia de seguridad completa: ${payload.counts.transactions} mov., ${payload.counts.serviceOrders} órdenes, ${payload.counts.products} productos.`,
          files: [file],
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err && err.name === 'AbortError') return 'shared';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  return 'downloaded';
}

export function validateBackupJSON(rawText: string): {
  ok: boolean;
  payload?: BackupPayload;
  error?: string;
} {
  try {
    const parsed = JSON.parse(rawText);
    if (!parsed || typeof parsed !== 'object') {
      return { ok: false, error: 'El archivo no contiene un JSON válido.' };
    }
    if (!parsed.data || typeof parsed.data !== 'object') {
      return { ok: false, error: 'Formato inválido: falta la sección "data".' };
    }
    const txs = Array.isArray(parsed.data.transactions) ? parsed.data.transactions : [];
    const orders = Array.isArray(parsed.data.serviceOrders) ? parsed.data.serviceOrders : [];
    const products = Array.isArray(parsed.data.products) ? parsed.data.products : [];
    const shifts = Array.isArray(parsed.data.shifts) ? parsed.data.shifts : [];
    const users = Array.isArray(parsed.data.users) ? parsed.data.users : [];

    // Lightweight structural sanity check
    for (const tx of txs.slice(0, 50)) {
      if (!tx || typeof tx !== 'object' || (tx.tipo !== 'ingreso' && tx.tipo !== 'egreso')) {
        return { ok: false, error: 'Uno o más movimientos no tienen formato válido.' };
      }
    }

    const payload: BackupPayload = {
      schemaVersion: Number(parsed.schemaVersion) || 1,
      app: String(parsed.app || 'TecniControl 360'),
      createdAt: String(parsed.createdAt || new Date().toISOString()),
      localCode: normalizeLocalCode(parsed.localCode || 'COMPUFAST'),
      storeName: String(parsed.storeName || parsed.localCode || 'Negocio'),
      storeConfig: parsed.storeConfig && typeof parsed.storeConfig === 'object' ? parsed.storeConfig : undefined,
      counts: {
        transactions: txs.length,
        ingresos: txs.filter((t: Transaction) => t.tipo === 'ingreso').length,
        egresos: txs.filter((t: Transaction) => t.tipo === 'egreso').length,
        serviceOrders: orders.length,
        products: products.length,
        shifts: shifts.length,
        users: users.length,
      },
      data: {
        transactions: txs,
        serviceOrders: orders,
        products,
        shifts,
        users,
      },
    };
    return { ok: true, payload };
  } catch {
    return { ok: false, error: 'No se pudo leer el archivo. Asegúrate de elegir un .json de respaldo.' };
  }
}

export function saveDailyAutoBackup(payload: BackupPayload): AutoBackupEntry[] {
  if (typeof window === 'undefined') return [];
  const key = getAutoBackupKey(payload.localCode);
  const today = formatDateYYYYMMDD(new Date());
  const existing = getDailyAutoBackups(payload.localCode);
  const entry: AutoBackupEntry = {
    id: `auto_${today}_${Date.now()}`,
    date: today,
    createdAt: new Date().toISOString(),
    localCode: normalizeLocalCode(payload.localCode),
    storeName: payload.storeName,
    counts: payload.counts,
    payload,
  };
  // Keep latest entry per day and retain up to AUTO_BACKUP_RETENTION days
  const filtered = existing.filter((e) => e.date !== today);
  const next = [entry, ...filtered].slice(0, AUTO_BACKUP_RETENTION);
  try {
    localStorage.setItem(key, JSON.stringify(next));
  } catch {
    // If localStorage is tight, prune older backups aggressively
    try {
      localStorage.setItem(key, JSON.stringify(next.slice(0, 3)));
    } catch {
      // Ignore quota errors silently to avoid blocking shift closing
    }
  }
  return next;
}

export function getDailyAutoBackups(localCode: string): AutoBackupEntry[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem(getAutoBackupKey(localCode));
    if (!saved) return [];
    const parsed = JSON.parse(saved);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

/**
 * Enhanced CSV/Excel export separating Ingresos and Egresos into distinct columns & summary sections
 */
export function buildEnhancedAccountingCSV(
  transactions: Transaction[],
  storeName = 'Mi Negocio',
  dateLabel = 'General'
): string {
  const esc = (v: unknown) => `"${String(v ?? '').replace(/"/g, '""')}"`;

  const headers = [
    'Código',
    'Fecha',
    'Hora',
    'Tipo',
    'Concepto',
    'Categoría',
    'Ingreso (+)',
    'Egreso (-)',
    'Método Pago',
    'Origen Fondos',
    'Cantidad',
    'Personal',
    'Cliente',
    'Teléfono',
    'Nota',
  ];

  let totalIngresos = 0;
  let totalEgresos = 0;
  let efectivoIn = 0;
  let efectivoOutCaja = 0;

  const rows = transactions.map((tx) => {
    const ingreso = tx.tipo === 'ingreso' ? Number(tx.monto) || 0 : 0;
    const egreso = tx.tipo === 'egreso' ? Number(tx.monto) || 0 : 0;
    totalIngresos += ingreso;
    totalEgresos += egreso;
    if (tx.tipo === 'ingreso' && tx.metodoPago === 'Efectivo') {
      efectivoIn += ingreso;
    }
    if (
      tx.tipo === 'egreso' &&
      ((tx.origenFondos || '') === 'Caja del turno' || (!tx.origenFondos && tx.metodoPago === 'Efectivo'))
    ) {
      efectivoOutCaja += egreso;
    }
    return [
      esc(tx.code),
      esc(tx.fecha),
      esc(tx.hora),
      esc(tx.tipo.toUpperCase()),
      esc(tx.concepto),
      esc(tx.egresoCategoria || tx.categoria),
      ingreso > 0 ? ingreso.toFixed(2) : '',
      egreso > 0 ? egreso.toFixed(2) : '',
      esc(tx.metodoPago),
      esc(tx.origenFondos || ''),
      tx.cantidad ? String(tx.cantidad) : '1',
      esc(tx.tecnicoNombre),
      esc(tx.cliente || ''),
      esc(tx.clienteTelefono || ''),
      esc(tx.nota || tx.notas || ''),
    ].join(',');
  });

  const net = totalIngresos - totalEgresos;
  const expectedCash = efectivoIn - efectivoOutCaja;

  const lines = [
    [esc(`REPORTE CONTABLE - ${storeName.toUpperCase()}`), esc(`Periodo: ${dateLabel}`)].join(','),
    headers.join(','),
    ...rows,
    '',
    [esc('RESUMEN SEPARADO'), esc('TOTAL INGRESOS (+)'), totalIngresos.toFixed(2)].join(','),
    [esc('RESUMEN SEPARADO'), esc('TOTAL EGRESOS (-)'), totalEgresos.toFixed(2)].join(','),
    [esc('RESUMEN SEPARADO'), esc('BALANCE NETO'), net.toFixed(2)].join(','),
    [esc('RESUMEN CAJA'), esc('EFECTIVO ESPERADO EN CAJA'), expectedCash.toFixed(2)].join(','),
  ];

  return '\uFEFF' + lines.join('\r\n');
}

export async function exportEnhancedCSV(
  transactions: Transaction[],
  storeName = 'Mi Negocio',
  dateLabel = 'General'
): Promise<'shared' | 'downloaded'> {
  const csv = buildEnhancedAccountingCSV(transactions, storeName, dateLabel);
  const safeName = storeName.replace(/[^a-zA-Z0-9]/g, '_') || 'Negocio';
  const fileName = `Contabilidad_${safeName}_${formatDateYYYYMMDD(new Date())}.csv`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });

  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  if (isMobile && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], fileName, { type: 'text/csv' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Contabilidad ${storeName} (${dateLabel})`,
          text: `Reporte Excel/CSV con ingresos y egresos separados.`,
          files: [file],
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err && err.name === 'AbortError') return 'shared';
    }
  }

  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = fileName;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  setTimeout(() => URL.revokeObjectURL(url), 2500);
  return 'downloaded';
}
