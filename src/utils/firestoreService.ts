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
import { Transaction } from '../types';

const COLLECTION_NAME = 'transactions';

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
    console.error('Error fetching from Firestore:', error);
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
      console.error('Error on Firestore realtime listener:', error);
    }
  );
}

export async function saveTransactionToFirestore(tx: Transaction): Promise<boolean> {
  try {
    const docId = tx.code || tx.id;
    const docRef = doc(db, COLLECTION_NAME, docId);
    await setDoc(docRef, { ...tx, sincronizadoSheet: true }, { merge: true });
    return true;
  } catch (error) {
    console.error('Error saving to Firestore:', error);
    return false;
  }
}

export async function deleteTransactionFromFirestore(tx: Transaction): Promise<boolean> {
  try {
    // Delete by code (primary key) and also by id in case any legacy doc used id
    if (tx.code) {
      await deleteDoc(doc(db, COLLECTION_NAME, tx.code));
    }
    if (tx.id && tx.id !== tx.code) {
      await deleteDoc(doc(db, COLLECTION_NAME, tx.id));
    }
    return true;
  } catch (error) {
    console.error('Error deleting from Firestore:', error);
    return false;
  }
}

/**
 * Export transactions to CSV file with UTF-8 BOM for Excel
 */
export function exportTransactionsToCSV(
  transactions: Transaction[],
  filename = 'movimientos_compufast.csv'
) {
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
    'Teléfono Cliente',
    'Equipo / Serie',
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
        escapeCSV(tx.clienteTelefono || ''),
        escapeCSV(tx.equipoDetalle || ''),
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
