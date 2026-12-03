import { User, Transaction, ServiceOrder } from '../types';

const USERS_KEY = 'compufast_users_v1';
const TRANSACTIONS_KEY = 'compufast_transactions_v1';
const ORDERS_KEY = 'compufast_orders_v1';
const CURRENT_USER_KEY = 'compufast_active_user_v1';
const CURRENCY_KEY = 'compufast_currency_v1';

export const DEFAULT_USERS: User[] = [
  {
    id: 'user_admin',
    name: 'Administrador (Dueño)',
    username: 'admin',
    pin: '1234',
    role: 'admin',
    color: '#0284c7', // Sky Blue
    active: true,
  },
  {
    id: 'user_carlos',
    name: 'Carlos Mendoza',
    username: 'carlos',
    pin: '1111',
    role: 'tecnico',
    color: '#10b981', // Emerald
    active: true,
  },
  {
    id: 'user_maria',
    name: 'María Rojas',
    username: 'maria',
    pin: '2222',
    role: 'tecnico',
    color: '#8b5cf6', // Violet
    active: true,
  },
  {
    id: 'user_juan',
    name: 'Juan Pérez',
    username: 'juan',
    pin: '3333',
    role: 'tecnico',
    color: '#f59e0b', // Amber
    active: true,
  },
  {
    id: 'user_pedro',
    name: 'Pedro Soto',
    username: 'pedro',
    pin: '4444',
    role: 'tecnico',
    color: '#ec4899', // Pink
    active: true,
  },
];

// Helper to format date as YYYY-MM-DD
function formatDate(d: Date): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export function getStoredUsers(): User[] {
  if (typeof window === 'undefined') return DEFAULT_USERS;
  try {
    const saved = localStorage.getItem(USERS_KEY);
    if (!saved) {
      localStorage.setItem(USERS_KEY, JSON.stringify(DEFAULT_USERS));
      return DEFAULT_USERS;
    }
    return JSON.parse(saved);
  } catch {
    return DEFAULT_USERS;
  }
}

export function saveStoredUsers(users: User[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(USERS_KEY, JSON.stringify(users));
}

export function getStoredTransactions(): Transaction[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem(TRANSACTIONS_KEY);
    if (!saved) {
      return [];
    }
    const parsed: Transaction[] = JSON.parse(saved);
    const realTransactions = parsed.filter((t) => !t.id.startsWith('tx_seed_'));
    if (realTransactions.length !== parsed.length) {
      localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(realTransactions));
    }
    return realTransactions;
  } catch {
    return [];
  }
}

export function saveStoredTransactions(txs: Transaction[]): void {
  if (typeof window === 'undefined') return;
  const clean = txs.filter((t) => !t.id.startsWith('tx_seed_'));
  localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(clean));
}

export function clearAllTransactions(): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify([]));
}

export function addTransaction(
  data: Omit<Transaction, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt' | 'sincronizadoSheet'>
): Transaction {
  const current = getStoredTransactions();
  const now = new Date();
  const dateStr = formatDate(now);
  const timeStr = now.toTimeString().split(' ')[0]; // HH:mm:ss

  const seqKey = 'compufast_seq_v1';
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

  const uniqueId = `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const code = `REG-${seq}`;

  const newTx: Transaction = {
    ...data,
    id: uniqueId,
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
  saveStoredTransactions(updated);
  return newTx;
}

export function updateTransaction(tx: Transaction): void {
  const current = getStoredTransactions();
  const updated = current.map((item) =>
    item.id === tx.id || item.code === tx.code ? tx : item
  );
  saveStoredTransactions(updated);
}

export function deleteTransaction(idOrCode: string): void {
  const current = getStoredTransactions();
  const updated = current.filter(
    (item) => item.id !== idOrCode && item.code !== idOrCode
  );
  saveStoredTransactions(updated);
}

// ==========================================
// SERVICE ORDERS LOCAL STORAGE
// ==========================================

export function getStoredServiceOrders(): ServiceOrder[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem(ORDERS_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

export function saveStoredServiceOrders(orders: ServiceOrder[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(ORDERS_KEY, JSON.stringify(orders));
}

export function addServiceOrder(
  data: Omit<ServiceOrder, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt'>
): ServiceOrder {
  const current = getStoredServiceOrders();
  const now = new Date();
  const dateStr = formatDate(now);
  const timeStr = now.toTimeString().split(' ')[0];

  const seqKey = 'compufast_order_seq_v1';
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

  const uniqueId = `ord_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`;
  const code = `ORD-${seq}`;

  const newOrder: ServiceOrder = {
    ...data,
    id: uniqueId,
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
  saveStoredServiceOrders(updated);
  return newOrder;
}

export function updateServiceOrder(order: ServiceOrder): void {
  const current = getStoredServiceOrders();
  const updated = current.map((item) =>
    item.id === order.id || item.code === order.code ? order : item
  );
  saveStoredServiceOrders(updated);
}

export function deleteServiceOrder(idOrCode: string): void {
  const current = getStoredServiceOrders();
  const updated = current.filter(
    (item) => item.id !== idOrCode && item.code !== idOrCode
  );
  saveStoredServiceOrders(updated);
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
