import { db } from '../firebase';
import { collection, getDocs, doc, setDoc, deleteDoc, query, orderBy } from 'firebase/firestore';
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
        id: docSnap.id,
      });
    });
    return txs;
  } catch (error) {
    console.error('Error fetching from Firestore:', error);
    return [];
  }
}

export async function saveTransactionToFirestore(tx: Transaction): Promise<boolean> {
  try {
    // Use code as document ID for easy lookup, update, and delete
    const docRef = doc(db, COLLECTION_NAME, tx.code);
    await setDoc(docRef, tx, { merge: true });
    return true;
  } catch (error) {
    console.error('Error saving to Firestore:', error);
    return false;
  }
}

export async function deleteTransactionFromFirestore(code: string): Promise<boolean> {
  try {
    const docRef = doc(db, COLLECTION_NAME, code);
    await deleteDoc(docRef);
    return true;
  } catch (error) {
    console.error('Error deleting from Firestore:', error);
    return false;
  }
}
