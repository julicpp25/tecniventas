import { User, Transaction, SheetConfig } from '../types';
import { APP_CONFIG } from '../config';

const USERS_KEY = 'compufast_users_v1';
const TRANSACTIONS_KEY = 'compufast_transactions_v1';
const SHEET_CONFIG_KEY = 'compufast_sheet_config_v1';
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
    // Purge any fake seed transactions if they existed from prior versions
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
  // Ensure no fake seed data is saved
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

  // Persistent sequential counter + max code check to ensure 100% unique codes
  const seqKey = 'compufast_seq_v1';
  let maxExisting = 100;
  for (const t of current) {
    const num = parseInt(String(t.code || '').replace(/\D/g, ''), 10);
    if (!isNaN(num) && num > maxExisting) {
      maxExisting = num;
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

  const newTx: Transaction = {
    ...data,
    id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    code: `REG-${seq}`,
    fecha: dateStr,
    hora: timeStr,
    createdAt: now.toISOString(),
    sincronizadoSheet: false,
  };

  const updated = [newTx, ...current];
  saveStoredTransactions(updated);
  return newTx;
}

export function updateTransaction(tx: Transaction): void {
  const current = getStoredTransactions();
  const updated = current.map((item) => (item.id === tx.id ? tx : item));
  saveStoredTransactions(updated);
}

export function deleteTransaction(id: string): void {
  const current = getStoredTransactions();
  const updated = current.filter((item) => item.id !== id);
  saveStoredTransactions(updated);
}

export function getSheetConfig(): SheetConfig {
  const defaultConfig: SheetConfig = {
    webhookUrl: APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL,
    autoSync: true,
    lastSyncTime: null,
    sheetName: 'Movimientos_Compufast',
    connected: true,
    spreadsheetUrl: APP_CONFIG.DEFAULT_SPREADSHEET_URL,
  };

  if (typeof window === 'undefined') return defaultConfig;
  try {
    const saved = localStorage.getItem(SHEET_CONFIG_KEY);
    if (!saved) return defaultConfig;
    const parsed = JSON.parse(saved);
    const validUrl =
      parsed.webhookUrl && !parsed.webhookUrl.includes('CompufastServiceStoreAutoSync')
        ? parsed.webhookUrl
        : APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
    const validSheetUrl =
      parsed.spreadsheetUrl && parsed.spreadsheetUrl.includes('/d/')
        ? parsed.spreadsheetUrl
        : APP_CONFIG.DEFAULT_SPREADSHEET_URL;
    return {
      ...defaultConfig,
      ...parsed,
      webhookUrl: validUrl,
      spreadsheetUrl: validSheetUrl,
      autoSync: true,
      connected: true,
    };
  } catch {
    return defaultConfig;
  }
}

export function saveSheetConfig(config: SheetConfig): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(SHEET_CONFIG_KEY, JSON.stringify(config));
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

const DELETED_CODES_KEY = 'compufast_deleted_codes_v1';

export function getDeletedCodes(): string[] {
  if (typeof window === 'undefined') return [];
  try {
    const saved = localStorage.getItem(DELETED_CODES_KEY);
    return saved ? JSON.parse(saved) : [];
  } catch {
    return [];
  }
}

export function addDeletedCode(code: string): void {
  if (typeof window === 'undefined' || !code) return;
  const codes = getDeletedCodes();
  if (!codes.includes(code)) {
    codes.push(code);
    localStorage.setItem(DELETED_CODES_KEY, JSON.stringify(codes));
  }
}

