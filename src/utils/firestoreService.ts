import { db } from '../firebase';
import {
  collection,
  getDocs,
  doc,
  setDoc,
  deleteDoc,
  query,
  orderBy,
  onSnapshot,
} from 'firebase/firestore';
import { Transaction, User, ServiceOrder } from '../types';
import { DEFAULT_USERS } from './storage';

const COLLECTION_NAME = 'transactions';
const USERS_COLLECTION = 'users';
const ORDERS_COLLECTION = 'service_orders';

/**
 * Strip undefined fields from any object before sending to Firebase Firestore.
 * Firestore throws an error if any property value is undefined!
 */
function sanitizeForFirestore<T extends Record<string, any>>(obj: T): Record<string, any> {
  const clean: Record<string, any> = {};
  for (const key of Object.keys(obj)) {
    const val = obj[key];
    if (val !== undefined) {
      clean[key] = val;
    }
  }
  return clean;
}

// ==========================================
// TRANSACTIONS FIRESTORE SYNC (MULTI-DEVICE)
// ==========================================

export async function fetchTransactionsFromFirestore(): Promise<Transaction[]> {
  try {
    const q = query(collection(db, COLLECTION_NAME), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const txs: Transaction[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as Transaction;
      txs.push({
        ...data,
        id: data.id || docSnap.id,
        code: data.code || docSnap.id,
      });
    });
    return txs;
  } catch (error) {
    console.error('Error fetching transactions from Firestore:', error);
    return [];
  }
}

export function subscribeToTransactionsFirestore(
  onUpdate: (txs: Transaction[]) => void
): () => void {
  const q = query(collection(db, COLLECTION_NAME), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const txs: Transaction[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as Transaction;
        txs.push({
          ...data,
          id: data.id || docSnap.id,
          code: data.code || docSnap.id,
        });
      });
      onUpdate(txs);
    },
    (error) => {
      console.error('Error on Firestore transactions listener:', error);
    }
  );
}

export async function saveTransactionToFirestore(tx: Transaction): Promise<boolean> {
  try {
    const docId = tx.id || tx.code;
    const docRef = doc(db, COLLECTION_NAME, docId);
    const cleanPayload = sanitizeForFirestore({
      ...tx,
      id: docId,
      cliente: tx.cliente || '',
      clienteTelefono: tx.clienteTelefono || '',
      equipoDetalle: tx.equipoDetalle || '',
      sincronizadoSheet: true,
    });
    await setDoc(docRef, cleanPayload, { merge: true });
    return true;
  } catch (error) {
    console.error('Error saving transaction to Firestore:', error);
    return false;
  }
}

export async function deleteTransactionFromFirestore(tx: Transaction): Promise<boolean> {
  try {
    if (tx.id) {
      await deleteDoc(doc(db, COLLECTION_NAME, tx.id));
    }
    if (tx.code && tx.code !== tx.id) {
      await deleteDoc(doc(db, COLLECTION_NAME, tx.code));
    }
    return true;
  } catch (error) {
    console.error('Error deleting transaction from Firestore:', error);
    return false;
  }
}

// ==========================================
// SERVICE ORDERS FIRESTORE SYNC (MULTI-DEVICE)
// ==========================================

export async function fetchServiceOrdersFromFirestore(): Promise<ServiceOrder[]> {
  try {
    const q = query(collection(db, ORDERS_COLLECTION), orderBy('createdAt', 'desc'));
    const snapshot = await getDocs(q);
    const orders: ServiceOrder[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as ServiceOrder;
      orders.push({
        ...data,
        id: data.id || docSnap.id,
        code: data.code || docSnap.id,
      });
    });
    return orders;
  } catch (error) {
    console.error('Error fetching service orders from Firestore:', error);
    return [];
  }
}

export function subscribeToServiceOrdersFirestore(
  onUpdate: (orders: ServiceOrder[]) => void
): () => void {
  const q = query(collection(db, ORDERS_COLLECTION), orderBy('createdAt', 'desc'));
  return onSnapshot(
    q,
    (snapshot) => {
      const orders: ServiceOrder[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as ServiceOrder;
        orders.push({
          ...data,
          id: data.id || docSnap.id,
          code: data.code || docSnap.id,
        });
      });
      onUpdate(orders);
    },
    (error) => {
      console.error('Error on Firestore service orders listener:', error);
    }
  );
}

export async function saveServiceOrderToFirestore(order: ServiceOrder): Promise<boolean> {
  try {
    const docId = order.id || order.code;
    const docRef = doc(db, ORDERS_COLLECTION, docId);
    const cleanPayload = sanitizeForFirestore({
      ...order,
      id: docId,
      cliente: order.cliente || 'Cliente',
      clienteTelefono: order.clienteTelefono || '',
      equipoModelo: order.equipoModelo || order.tipoEquipo,
      accesorios: order.accesorios || 'Sin accesorios',
      diagnostico: order.diagnostico || 'Por diagnosticar',
      costoEstimado: Number(order.costoEstimado) || 0,
      adelanto: Number(order.adelanto) || 0,
    });
    await setDoc(docRef, cleanPayload, { merge: true });
    return true;
  } catch (error) {
    console.error('Error saving service order to Firestore:', error);
    return false;
  }
}

export async function deleteServiceOrderFromFirestore(order: ServiceOrder): Promise<boolean> {
  try {
    if (order.id) {
      await deleteDoc(doc(db, ORDERS_COLLECTION, order.id));
    }
    if (order.code && order.code !== order.id) {
      await deleteDoc(doc(db, ORDERS_COLLECTION, order.code));
    }
    return true;
  } catch (error) {
    console.error('Error deleting service order from Firestore:', error);
    return false;
  }
}

// ==========================================
// USERS & TECHNICIANS FIRESTORE SYNC
// ==========================================

export async function fetchUsersFromFirestore(): Promise<User[]> {
  try {
    const snapshot = await getDocs(collection(db, USERS_COLLECTION));
    const users: User[] = [];
    snapshot.forEach((docSnap) => {
      const data = docSnap.data() as User;
      users.push({
        ...data,
        id: data.id || docSnap.id,
      });
    });

    if (users.length === 0) {
      for (const u of DEFAULT_USERS) {
        await saveUserToFirestore(u);
      }
      return DEFAULT_USERS;
    }

    return users.sort((a, b) => {
      if (a.role === 'admin' && b.role !== 'admin') return -1;
      if (a.role !== 'admin' && b.role === 'admin') return 1;
      return a.name.localeCompare(b.name);
    });
  } catch (error) {
    console.error('Error fetching users from Firestore:', error);
    return [];
  }
}

export function subscribeToUsersFirestore(onUpdate: (users: User[]) => void): () => void {
  return onSnapshot(
    collection(db, USERS_COLLECTION),
    async (snapshot) => {
      const users: User[] = [];
      snapshot.forEach((docSnap) => {
        const data = docSnap.data() as User;
        users.push({
          ...data,
          id: data.id || docSnap.id,
        });
      });

      if (users.length === 0) {
        for (const u of DEFAULT_USERS) {
          await saveUserToFirestore(u);
        }
        return;
      }

      const sorted = users.sort((a, b) => {
        if (a.role === 'admin' && b.role !== 'admin') return -1;
        if (a.role !== 'admin' && b.role === 'admin') return 1;
        return a.name.localeCompare(b.name);
      });
      onUpdate(sorted);
    },
    (error) => {
      console.error('Error on Firestore users listener:', error);
    }
  );
}

export async function saveUserToFirestore(user: User): Promise<boolean> {
  try {
    const docRef = doc(db, USERS_COLLECTION, user.id);
    const cleanUser = sanitizeForFirestore(user);
    await setDoc(docRef, cleanUser, { merge: true });
    return true;
  } catch (error) {
    console.error('Error saving user to Firestore:', error);
    return false;
  }
}

export async function deleteUserFromFirestore(userId: string): Promise<boolean> {
  try {
    await deleteDoc(doc(db, USERS_COLLECTION, userId));
    return true;
  } catch (error) {
    console.error('Error deleting user from Firestore:', error);
    return false;
  }
}

/**
 * Build CSV string for Excel (with UTF-8 BOM, per-technician summary, and total Ingresos/Egresos/Neto)
 */
export function buildTransactionsCSVString(
  transactions: Transaction[],
  dateRangeLabel?: string,
  staffFilterLabel?: string
): string {
  const headers = [
    'Código',
    'Fecha',
    'Hora',
    'Tipo',
    'Concepto / Detalle',
    'Categoría',
    'Monto',
    'Método de Pago',
    'Técnico / Admin',
    'Cliente',
    'Teléfono Cliente',
    'Equipo / Serie',
  ];

  const escapeCSV = (val: any) => {
    if (val === null || val === undefined) return '""';
    const str = String(val).replace(/"/g, '""');
    return `"${str}"`;
  };

  let totalIngresos = 0;
  let totalEgresos = 0;
  const byTech: Record<string, { ingresos: number; egresos: number; count: number }> = {};

  for (const tx of transactions) {
    const tName = tx.tecnicoNombre || 'Personal';
    if (!byTech[tName]) {
      byTech[tName] = { ingresos: 0, egresos: 0, count: 0 };
    }
    byTech[tName].count += 1;

    if (tx.tipo === 'ingreso') {
      totalIngresos += tx.monto;
      byTech[tName].ingresos += tx.monto;
    } else {
      totalEgresos += tx.monto;
      byTech[tName].egresos += tx.monto;
    }
  }
  const saldoNeto = totalIngresos - totalEgresos;

  const techSummaryRows = Object.keys(byTech).map((name) => {
    const st = byTech[name];
    const net = st.ingresos - st.egresos;
    return [
      escapeCSV('CUENTA POR PERSONAL'),
      escapeCSV(name),
      escapeCSV(`${st.count} mov.`),
      escapeCSV(`Ingresos: +${st.ingresos.toFixed(2)}`),
      escapeCSV(`Egresos: -${st.egresos.toFixed(2)}`),
      escapeCSV('SALDO NETO'),
      net.toFixed(2),
    ].join(',');
  });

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
        (tx.tipo === 'egreso' ? -tx.monto : tx.monto).toFixed(2),
        escapeCSV(tx.metodoPago),
        escapeCSV(tx.tecnicoNombre),
        escapeCSV(tx.cliente || ''),
        escapeCSV(tx.clienteTelefono || ''),
        escapeCSV(tx.equipoDetalle || ''),
      ].join(',')
    ),
    '',
    ...techSummaryRows,
    '',
    [
      escapeCSV('RESUMEN DE CUENTAS'),
      escapeCSV(dateRangeLabel || 'Periodo Seleccionado'),
      escapeCSV(staffFilterLabel || 'Todos'),
      escapeCSV('TOTAL INGRESOS (+)'),
      '""',
      '""',
      totalIngresos.toFixed(2),
    ].join(','),
    [
      '""',
      '""',
      '""',
      escapeCSV('TOTAL EGRESOS (-)'),
      '""',
      '""',
      (-totalEgresos).toFixed(2),
    ].join(','),
    [
      '""',
      '""',
      '""',
      escapeCSV('SALDO NETO / GANANCIA'),
      '""',
      '""',
      saldoNeto.toFixed(2),
    ].join(','),
  ];

  return '\uFEFF' + csvRows.join('\r\n');
}

/**
 * Export transactions to CSV file for Excel, using native Share Sheet on mobile phones
 * and standard download on desktop PC
 */
export async function exportTransactionsToCSV(
  transactions: Transaction[],
  filename = 'movimientos_compufast.csv',
  dateRangeLabel?: string,
  staffFilterLabel?: string
): Promise<'shared' | 'downloaded'> {
  const csvString = buildTransactionsCSVString(
    transactions,
    dateRangeLabel,
    staffFilterLabel
  );
  const blob = new Blob([csvString], { type: 'text/csv;charset=utf-8;' });
  const isMobile =
    typeof navigator !== 'undefined' &&
    /Android|iPhone|iPad|iPod|Mobile/i.test(navigator.userAgent);

  if (isMobile && typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
    try {
      const file = new File([blob], filename, { type: 'text/csv' });
      if (typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] })) {
        await navigator.share({
          title: `Reporte Excel Compufast (${dateRangeLabel || 'General'})`,
          text: `Reporte Contable Compufast - ${dateRangeLabel || 'General'} (${staffFilterLabel || 'Todos'})`,
          files: [file],
        });
        return 'shared';
      }
    } catch (err: any) {
      if (err && err.name === 'AbortError') {
        return 'shared';
      }
    }
  }

  try {
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), 2500);
  } catch {
    const dataUrl = 'data:text/csv;charset=utf-8,' + encodeURIComponent(csvString);
    const link = document.createElement('a');
    link.setAttribute('href', dataUrl);
    link.setAttribute('download', filename);
    link.setAttribute('target', '_blank');
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }
  return 'downloaded';
}


