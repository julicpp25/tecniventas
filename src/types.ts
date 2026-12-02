export type Role = 'admin' | 'tecnico';

export interface User {
  id: string;
  name: string;
  username: string;
  pin: string;
  role: Role;
  color: string;
  active: boolean;
}

export type TransactionType = 'ingreso' | 'egreso';

export type PaymentMethod = 'Efectivo' | 'Yape / Plin' | 'Transferencia' | 'Tarjeta';

export type TransactionCategory =
  | 'Servicio Técnico'
  | 'Venta Cómputo'
  | 'Mantenimiento'
  | 'Repuestos'
  | 'Gastos de Tienda'
  | 'Otros';

export interface Transaction {
  id: string;
  code: string;
  tipo: TransactionType;
  concepto: string;
  monto: number;
  categoria: TransactionCategory | string;
  metodoPago: PaymentMethod;
  cliente?: string;
  tecnicoId: string;
  tecnicoNombre: string;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm:ss
  createdAt: string; // ISO string
  sincronizadoSheet: boolean;
  notas?: string;
}

export interface SheetConfig {
  webhookUrl: string;
  autoSync: boolean;
  lastSyncTime: string | null;
  sheetName: string;
  connected: boolean;
  spreadsheetUrl?: string;
}

export interface ParsedVoiceResult {
  tipo: TransactionType;
  concepto: string;
  monto: number;
  categoria: TransactionCategory | string;
  metodoPago: PaymentMethod;
  cliente?: string;
  rawTranscript: string;
}

export type AdminViewTab = 'registro' | 'cuentas' | 'historial';
