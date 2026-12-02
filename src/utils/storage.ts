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

// Generate realistic initial data for the past 10 days
function generateSeedTransactions(): Transaction[] {
  const now = new Date();
  type SeedItem = Partial<Transaction> & { daysAgo: number };
  const items: SeedItem[] = [
    {
      tipo: 'ingreso',
      concepto: 'Mantenimiento preventivo y cambio pasta térmica laptop Asus',
      monto: 70,
      categoria: 'Mantenimiento',
      metodoPago: 'Yape / Plin',
      tecnicoId: 'user_carlos',
      tecnicoNombre: 'Carlos Mendoza',
      daysAgo: 0,
      hora: '10:30:00',
    },
    {
      tipo: 'ingreso',
      concepto: 'Venta de SSD Kingston 480GB + instalación',
      monto: 160,
      categoria: 'Venta Cómputo',
      metodoPago: 'Efectivo',
      tecnicoId: 'user_maria',
      tecnicoNombre: 'María Rojas',
      daysAgo: 0,
      hora: '12:15:00',
    },
    {
      tipo: 'egreso',
      concepto: 'Compra de cinta aislante, alcohol isopropílico y pasta',
      monto: 35,
      categoria: 'Repuestos',
      metodoPago: 'Efectivo',
      tecnicoId: 'user_carlos',
      tecnicoNombre: 'Carlos Mendoza',
      daysAgo: 0,
      hora: '13:00:00',
    },
    {
      tipo: 'ingreso',
      concepto: 'Formateo e instalación de Windows 11 + Office laptop Dell',
      monto: 50,
      categoria: 'Servicio Técnico',
      metodoPago: 'Yape / Plin',
      tecnicoId: 'user_juan',
      tecnicoNombre: 'Juan Pérez',
      daysAgo: 1,
      hora: '11:45:00',
    },
    {
      tipo: 'ingreso',
      concepto: 'Reparación de bisagra y cambio de carcasa Lenovo',
      monto: 120,
      categoria: 'Servicio Técnico',
      metodoPago: 'Transferencia',
      tecnicoId: 'user_carlos',
      tecnicoNombre: 'Carlos Mendoza',
      daysAgo: 2,
      hora: '15:20:00',
    },
    {
      tipo: 'egreso',
      concepto: 'Almuerzo de técnicos y refrigerio',
      monto: 28,
      categoria: 'Gastos de Tienda',
      metodoPago: 'Efectivo',
      tecnicoId: 'user_admin',
      tecnicoNombre: 'Administrador (Dueño)',
      daysAgo: 2,
      hora: '14:00:00',
    },
    {
      tipo: 'ingreso',
      concepto: 'Venta de Mouse Gamer Logitech G203 y teclado mecánico',
      monto: 195,
      categoria: 'Venta Cómputo',
      metodoPago: 'Tarjeta',
      tecnicoId: 'user_maria',
      tecnicoNombre: 'María Rojas',
      daysAgo: 3,
      hora: '16:40:00',
    },
    {
      tipo: 'ingreso',
      concepto: 'Limpieza de fuente de poder y cambio de cooler PC Gamer',
      monto: 85,
      categoria: 'Mantenimiento',
      metodoPago: 'Yape / Plin',
      tecnicoId: 'user_pedro',
      tecnicoNombre: 'Pedro Soto',
      daysAgo: 4,
      hora: '10:10:00',
    },
    {
      tipo: 'egreso',
      concepto: 'Pago de servicio de internet de tienda',
      monto: 89,
      categoria: 'Gastos de Tienda',
      metodoPago: 'Transferencia',
      tecnicoId: 'user_admin',
      tecnicoNombre: 'Administrador (Dueño)',
      daysAgo: 5,
      hora: '09:00:00',
    },
    {
      tipo: 'ingreso',
      concepto: 'Cambio de pantalla LED 15.6 FHD laptop HP Pavilion',
      monto: 280,
      categoria: 'Servicio Técnico',
      metodoPago: 'Transferencia',
      tecnicoId: 'user_carlos',
      tecnicoNombre: 'Carlos Mendoza',
      daysAgo: 6,
      hora: '17:30:00',
    },
    {
      tipo: 'ingreso',
      concepto: 'Mantenimiento preventivo PC Todo en Uno HP',
      monto: 65,
      categoria: 'Mantenimiento',
      metodoPago: 'Efectivo',
      tecnicoId: 'user_juan',
      tecnicoNombre: 'Juan Pérez',
      daysAgo: 7,
      hora: '11:00:00',
    },
    {
      tipo: 'ingreso',
      concepto: 'Venta de memoria RAM 16GB DDR4 Kingston Fury',
      monto: 145,
      categoria: 'Venta Cómputo',
      metodoPago: 'Yape / Plin',
      tecnicoId: 'user_maria',
      tecnicoNombre: 'María Rojas',
      daysAgo: 8,
      hora: '14:50:00',
    },
  ];

  return items.map((item, index) => {
    const d = new Date(now);
    d.setDate(d.getDate() - (item as any).daysAgo);
    const dateStr = formatDate(d);

    return {
      id: `tx_seed_${index + 1}`,
      code: `REG-${String(100 + index + 1).padStart(4, '0')}`,
      tipo: item.tipo!,
      concepto: item.concepto!,
      monto: item.monto!,
      categoria: item.categoria!,
      metodoPago: item.metodoPago!,
      tecnicoId: item.tecnicoId!,
      tecnicoNombre: item.tecnicoNombre!,
      fecha: dateStr,
      hora: item.hora || '12:00:00',
      createdAt: `${dateStr}T${item.hora || '12:00:00'}.000Z`,
      sincronizadoSheet: true,
    };
  });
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
      const initial = generateSeedTransactions();
      localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(initial));
      return initial;
    }
    return JSON.parse(saved);
  } catch {
    return [];
  }
}

export function saveStoredTransactions(txs: Transaction[]): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem(TRANSACTIONS_KEY, JSON.stringify(txs));
}

export function addTransaction(
  data: Omit<Transaction, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt' | 'sincronizadoSheet'>
): Transaction {
  const current = getStoredTransactions();
  const now = new Date();
  const dateStr = formatDate(now);
  const timeStr = now.toTimeString().split(' ')[0]; // HH:mm:ss

  const nextNumber = current.length + 101;
  const newTx: Transaction = {
    ...data,
    id: `tx_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
    code: `REG-${String(nextNumber).padStart(4, '0')}`,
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
    return {
      ...defaultConfig,
      ...parsed,
      webhookUrl: validUrl,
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
