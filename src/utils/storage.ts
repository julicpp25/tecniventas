import { User, Transaction, ServiceOrder, StoreLocal } from '../types';

const LEGACY_USERS_KEY = 'compufast_users_v1';
const LEGACY_TRANSACTIONS_KEY = 'compufast_transactions_v1';
const LEGACY_ORDERS_KEY = 'compufast_orders_v1';

const CURRENT_USER_KEY = 'compufast_active_user_v1';
const ACTIVE_LOCAL_KEY = 'compufast_active_local_v1';
const CURRENCY_KEY = 'compufast_currency_v1';

export const DEFAULT_LOCAL_ID = 'COMPUFAST';

export const DEFAULT_LOCAL: StoreLocal = {
  id: DEFAULT_LOCAL_ID,
  code: DEFAULT_LOCAL_ID,
  name: 'Compufast',
  createdAt: '2025-01-01T00:00:00.000Z',
};

// Only a single fallback admin is kept if a local has zero users both in cloud and local storage.
// The old demo technicians (Carlos, María, Juan, Pedro) have been permanently removed
// so they can never reappear when opening the app offline.
export const DEFAULT_USERS: User[] = [
  {
    id: 'user_admin',
    localId: DEFAULT_LOCAL_ID,
    name: 'Administrador',
    username: 'admin',
    pin: '1234',
    role: 'admin',
    color: '#0284c7',
    active: true,
  },
];

export function normalizeLocalCode(raw?: string): string {
  const cleaned = (raw || DEFAULT_LOCAL_ID)
    .trim()
    .toUpperCase()
    .replace(/\s+/g, '-');
  return cleaned || DEFAULT_LOCAL_ID;
}

export function getActiveLocal(): StoreLocal {
  if (typeof window === 'undefined') return DEFAULT_LOCAL;
  try {
    const saved = localStorage.getItem(ACTIVE_LOCAL_KEY);
    if (!saved) {
      localStorage.setItem(ACTIVE_LOCAL_KEY, JSON.stringify(DEFAULT_LOCAL));
      return DEFAULT_LOCAL;
    }
    const parsed = JSON.parse(saved) as StoreLocal;
    if (!parsed || !parsed.code) return DEFAULT_LOCAL;
    return {
      ...parsed,
      id: normalizeLocalCode(parsed.id || parsed.code),
      code: normalizeLocalCode(parsed.code),
    };
  } catch {
    return DEFAULT_LOCAL;
  }
}

export function setActiveLocal(local: StoreLocal): void {
  if (typeof window === 'undefined') return;
  const normalized: StoreLocal = {
    ...local,
    id: normalizeLocalCode(local.id || local.code),
    code: normalizeLocalCode(local.code),
    name: (local.name || local.code || 'Compufast').trim(),
  };
  localStorage.setItem(ACTIVE_LOCAL_KEY, JSON.stringify(normalized));
}

function getUsersStorageKey(localId?: string): string {
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  return `compufast_users_v2_${code}`;
}

function getTransactionsStorageKey(localId?: string): string {
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  return `compufast_transactions_v2_${code}`;
}

function getOrdersStorageKey(localId?: string): string {
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  return `compufast_orders_v2_${code}`;
}

export function clearLocalStorageDataForLocal(rawCode: string): void {
  if (typeof window === 'undefined') return;
  const code = normalizeLocalCode(rawCode);
  if (!code || code === DEFAULT_LOCAL_ID) return;
  try {
    localStorage.removeItem(getUsersStorageKey(code));
    localStorage.removeItem(getTransactionsStorageKey(code));
    localStorage.removeItem(getOrdersStorageKey(code));
  } catch {
    // Ignore storage removal errors
  }
}

// Helper to format date as YYYY-MM-DD
function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getStoredUsers(localId?: string): User[] {
  if (typeof window === 'undefined') return [];
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  const key = getUsersStorageKey(code);

  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed: User[] = JSON.parse(saved);
      if (Array.isArray(parsed) && parsed.length > 0) {
        return parsed;
      }
    }

    // Migrate legacy users for the main COMPUFAST local if present
    if (code === DEFAULT_LOCAL_ID) {
      const legacy = localStorage.getItem(LEGACY_USERS_KEY);
      if (legacy) {
        const parsedLegacy: User[] = JSON.parse(legacy);
        if (Array.isArray(parsedLegacy) && parsedLegacy.length > 0) {
          const tagged = parsedLegacy.map((u) => ({
            ...u,
            localId: normalizeLocalCode(u.localId || DEFAULT_LOCAL_ID),
          }));
          localStorage.setItem(key, JSON.stringify(tagged));
          return tagged;
        }
      }
      return DEFAULT_USERS;
    }

    return [];
  } catch {
    return code === DEFAULT_LOCAL_ID ? DEFAULT_USERS : [];
  }
}

export function saveStoredUsers(users: User[], localId?: string): void {
  if (typeof window === 'undefined') return;
  // Never overwrite local storage with an empty user list (protects offline startups)
  if (!Array.isArray(users) || users.length === 0) return;

  const code = normalizeLocalCode(localId || getActiveLocal().code);
  const key = getUsersStorageKey(code);
  localStorage.setItem(key, JSON.stringify(users));
  if (code === DEFAULT_LOCAL_ID) {
    localStorage.setItem(LEGACY_USERS_KEY, JSON.stringify(users));
  }
}

export function getStoredTransactions(localId?: string): Transaction[] {
  if (typeof window === 'undefined') return [];
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  const key = getTransactionsStorageKey(code);

  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      const parsed: Transaction[] = JSON.parse(saved);
      return parsed.filter((t) => !t.id.startsWith('tx_seed_'));
    }

    if (code === DEFAULT_LOCAL_ID) {
      const legacy = localStorage.getItem(LEGACY_TRANSACTIONS_KEY);
      if (legacy) {
        const parsedLegacy: Transaction[] = JSON.parse(legacy);
        const clean = parsedLegacy
          .filter((t) => !t.id.startsWith('tx_seed_'))
          .map((t) => ({
            ...t,
            localId: normalizeLocalCode(t.localId || DEFAULT_LOCAL_ID),
          }));
        localStorage.setItem(key, JSON.stringify(clean));
        return clean;
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function saveStoredTransactions(txs: Transaction[], localId?: string): void {
  if (typeof window === 'undefined') return;
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  const key = getTransactionsStorageKey(code);
  const clean = txs.filter((t) => !t.id.startsWith('tx_seed_'));
  localStorage.setItem(key, JSON.stringify(clean));
  if (code === DEFAULT_LOCAL_ID) {
    localStorage.setItem(LEGACY_TRANSACTIONS_KEY, JSON.stringify(clean));
  }
}

export function clearAllTransactions(localId?: string): void {
  if (typeof window === 'undefined') return;
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  localStorage.setItem(getTransactionsStorageKey(code), JSON.stringify([]));
}

export function addTransaction(
  data: Omit<Transaction, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt' | 'sincronizadoSheet'>,
  localId?: string
): Transaction {
  const codeLocal = normalizeLocalCode(localId || data.localId || getActiveLocal().code);
  const current = getStoredTransactions(codeLocal);
  const now = new Date();
  const dateStr = formatDate(now);
  const timeStr = now.toTimeString().split(' ')[0]; // HH:mm:ss

  const seqKey = `compufast_seq_v1_${codeLocal}`;
  let maxExisting = 100;
  for (const t of current) {
    const match = String(t.code || '').match(/^REG-(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxExisting) {
        maxExisting = num;
      }
    }
  }

  let seq = maxExisting;
  if (typeof window !== 'undefined') {
    const savedSeq = Number(localStorage.getItem(seqKey)) || 100;
    seq = Math.max(savedSeq, maxExisting);
  }
  seq++;
  if (typeof window !== 'undefined') {
    localStorage.setItem(seqKey, String(seq));
  }

  const uniqueId = `tx_${codeLocal}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const code = `REG-${seq}`;

  const newTx: Transaction = {
    ...data,
    id: uniqueId,
    localId: codeLocal,
    code,
    cliente: data.cliente || '',
    clienteTelefono: data.clienteTelefono || '',
    equipoDetalle: data.equipoDetalle || '',
    fecha: dateStr,
    hora: timeStr,
    createdAt: now.toISOString(),
    sincronizadoSheet: true,
  };

  const updated = [newTx, ...current];
  saveStoredTransactions(updated, codeLocal);
  return newTx;
}

export function updateTransaction(tx: Transaction, localId?: string): void {
  const codeLocal = normalizeLocalCode(localId || tx.localId || getActiveLocal().code);
  const current = getStoredTransactions(codeLocal);
  const updated = current.map((item) =>
    item.id === tx.id || item.code === tx.code ? { ...tx, localId: codeLocal } : item
  );
  saveStoredTransactions(updated, codeLocal);
}

export function deleteTransaction(idOrCode: string, localId?: string): void {
  const codeLocal = normalizeLocalCode(localId || getActiveLocal().code);
  const current = getStoredTransactions(codeLocal);
  const updated = current.filter(
    (item) => item.id !== idOrCode && item.code !== idOrCode
  );
  saveStoredTransactions(updated, codeLocal);
}

// ==========================================
// SERVICE ORDERS LOCAL STORAGE (PER LOCAL)
// ==========================================

export function getStoredServiceOrders(localId?: string): ServiceOrder[] {
  if (typeof window === 'undefined') return [];
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  const key = getOrdersStorageKey(code);

  try {
    const saved = localStorage.getItem(key);
    if (saved) {
      return JSON.parse(saved);
    }

    if (code === DEFAULT_LOCAL_ID) {
      const legacy = localStorage.getItem(LEGACY_ORDERS_KEY);
      if (legacy) {
        const parsedLegacy: ServiceOrder[] = JSON.parse(legacy);
        const tagged = parsedLegacy.map((o) => ({
          ...o,
          localId: normalizeLocalCode(o.localId || DEFAULT_LOCAL_ID),
        }));
        localStorage.setItem(key, JSON.stringify(tagged));
        return tagged;
      }
    }
    return [];
  } catch {
    return [];
  }
}

export function saveStoredServiceOrders(orders: ServiceOrder[], localId?: string): void {
  if (typeof window === 'undefined') return;
  const code = normalizeLocalCode(localId || getActiveLocal().code);
  const key = getOrdersStorageKey(code);
  localStorage.setItem(key, JSON.stringify(orders));
  if (code === DEFAULT_LOCAL_ID) {
    localStorage.setItem(LEGACY_ORDERS_KEY, JSON.stringify(orders));
  }
}

export function addServiceOrder(
  data: Omit<ServiceOrder, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt'>,
  localId?: string
): ServiceOrder {
  const codeLocal = normalizeLocalCode(localId || data.localId || getActiveLocal().code);
  const current = getStoredServiceOrders(codeLocal);
  const now = new Date();
  const dateStr = formatDate(now);
  const timeStr = now.toTimeString().split(' ')[0];

  const seqKey = `compufast_order_seq_v1_${codeLocal}`;
  let maxExisting = 200;
  for (const o of current) {
    const match = String(o.code || '').match(/^ORD-(\d+)/);
    if (match) {
      const num = parseInt(match[1], 10);
      if (!isNaN(num) && num > maxExisting) {
        maxExisting = num;
      }
    }
  }

  let seq = maxExisting;
  if (typeof window !== 'undefined') {
    const savedSeq = Number(localStorage.getItem(seqKey)) || 200;
    seq = Math.max(savedSeq, maxExisting);
  }
  seq++;
  if (typeof window !== 'undefined') {
    localStorage.setItem(seqKey, String(seq));
  }

  const uniqueId = `ord_${codeLocal}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const code = `ORD-${seq}`;

  const newOrder: ServiceOrder = {
    ...data,
    id: uniqueId,
    localId: codeLocal,
    code,
    cliente: data.cliente || 'Cliente',
    clienteTelefono: data.clienteTelefono || '',
    equipoModelo: data.equipoModelo || data.tipoEquipo,
    accesorios: data.accesorios || 'Sin accesorios',
    diagnostico: data.diagnostico || 'Por diagnosticar',
    costoEstimado: Number(data.costoEstimado) || 0,
    adelanto: Number(data.adelanto) || 0,
    fecha: dateStr,
    hora: timeStr,
    createdAt: now.toISOString(),
  };

  const updated = [newOrder, ...current];
  saveStoredServiceOrders(updated, codeLocal);
  return newOrder;
}

export function updateServiceOrder(order: ServiceOrder, localId?: string): void {
  const codeLocal = normalizeLocalCode(localId || order.localId || getActiveLocal().code);
  const current = getStoredServiceOrders(codeLocal);
  const updated = current.map((item) =>
    item.id === order.id || item.code === order.code
      ? { ...order, localId: codeLocal }
      : item
  );
  saveStoredServiceOrders(updated, codeLocal);
}

export function deleteServiceOrder(idOrCode: string, localId?: string): void {
  const codeLocal = normalizeLocalCode(localId || getActiveLocal().code);
  const current = getStoredServiceOrders(codeLocal);
  const updated = current.filter(
    (item) => item.id !== idOrCode && item.code !== idOrCode
  );
  saveStoredServiceOrders(updated, codeLocal);
}

export function getCurrentUser(): User | null {
  if (typeof window === 'undefined') return null;
  try {
    const saved = localStorage.getItem(CURRENT_USER_KEY);
    if (!saved) return null;
    return JSON.parse(saved);
  } catch {
    return null;
  }
}

export function setCurrentUser(user: User | null): void {
  if (typeof window === 'undefined') return;
  if (!user) {
    localStorage.removeItem(CURRENT_USER_KEY);
  } else {
    localStorage.setItem(CURRENT_USER_KEY, JSON.stringify(user));
  }
}

export function getCurrency(): string {
  if (typeof window === 'undefined') return 'S/';
  return localStorage.getItem(CURRENCY_KEY) || 'S/';
}

export function setCurrency(symbol: string): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(CURRENCY_KEY, symbol);
}

const APP_BRAND_KEY = 'tecnicontrol_brand_name_v1';
export const DEFAULT_APP_BRAND = 'TecniControl 360';

export function getAppBrandName(): string {
  if (typeof window === 'undefined') return DEFAULT_APP_BRAND;
  return localStorage.getItem(APP_BRAND_KEY) || DEFAULT_APP_BRAND;
}

export function setAppBrandName(brandName: string): void {
  if (typeof window === 'undefined') return;
  const clean = (brandName || DEFAULT_APP_BRAND).trim() || DEFAULT_APP_BRAND;
  localStorage.setItem(APP_BRAND_KEY, clean);
}

