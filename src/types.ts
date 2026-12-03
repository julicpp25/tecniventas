export type Role = 'admin' | 'tecnico';

export interface StoreLocal {
  id: string; // Uppercase normalized code, e.g. 'COMPUFAST', 'LOCAL-2'
  code: string; // Uppercase code used to enter the local
  name: string; // Display name of the shop/branch, e.g. 'Compufast Principal'
  createdAt: string;
}

export interface User {
  id: string;
  localId?: string; // Isolates user to a specific shop/branch (defaults to 'COMPUFAST')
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
  localId?: string; // Isolates transaction to a specific shop/branch (defaults to 'COMPUFAST')
  code: string;
  tipo: TransactionType;
  concepto: string;
  monto: number;
  categoria: TransactionCategory | string;
  metodoPago: PaymentMethod;
  cliente?: string;
  clienteTelefono?: string;
  equipoDetalle?: string;
  tecnicoId: string;
  tecnicoNombre: string;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm:ss
  createdAt: string; // ISO string
  sincronizadoSheet?: boolean;
  notas?: string;
  ordenCodigo?: string;
}

export type DeviceType =
  | 'Laptop'
  | 'Impresora'
  | 'PC / CPU'
  | 'Celular / Tablet'
  | 'TV / Electro'
  | 'Monitor / Otro';

export type ServiceOrderStatus = 'recibido' | 'listo' | 'entregado';

export interface ServiceOrder {
  id: string;
  localId?: string; // Isolates service order to a specific shop/branch (defaults to 'COMPUFAST')
  code: string; // e.g. ORD-201
  cliente: string;
  clienteTelefono: string;
  tipoEquipo: DeviceType;
  equipoModelo: string;
  accesorios: string;
  diagnostico: string;
  costoEstimado: number;
  adelanto: number;
  estado: ServiceOrderStatus;
  tecnicoId: string;
  tecnicoNombre: string;
  fecha: string; // YYYY-MM-DD
  hora: string; // HH:mm:ss
  createdAt: string; // ISO string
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

export type AdminViewTab = 'registro' | 'ordenes' | 'cuentas' | 'historial' | 'clientes' | 'equipo';
