import React, { useState, useEffect } from 'react';
import {
  User,
  Transaction,
  AdminViewTab,
} from './types';
import {
  getStoredUsers,
  saveStoredUsers,
  getStoredTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  getCurrentUser,
  setCurrentUser,
  saveStoredTransactions,
  getCurrency,
} from './utils/storage';
import {
  fetchTransactionsFromFirestore,
  subscribeToTransactionsFirestore,
  saveTransactionToFirestore,
  deleteTransactionFromFirestore,
  subscribeToUsersFirestore,
  saveUserToFirestore,
  deleteUserFromFirestore,
} from './utils/firestoreService';
import { Header } from './components/Header';
import { VoiceRecorder } from './components/VoiceRecorder';
import { QuickManualModal } from './components/QuickManualModal';
import { LoginScreen } from './components/LoginScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminHistory } from './components/AdminHistory';
import { CustomerHistory } from './components/CustomerHistory';
import { AdminUserManager } from './components/AdminUserManager';
import { SuccessReceiptModal } from './components/SuccessReceiptModal';
import {
  Mic,
  BarChart3,
  ListFilter,
  Users,
  ShieldCheck,
} from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUserLocal] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [currency, setCurrencyState] = useState<string>('S/');

  // View state
  const [adminTab, setAdminTab] = useState<AdminViewTab>('registro');
  const [selectedCustomerForHistory, setSelectedCustomerForHistory] = useState<string | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [lastSavedTx, setLastSavedTx] = useState<Transaction | null>(null);
  const [isOnline, setIsOnline] = useState(true);

  // Load initial data & subscribe to real-time Firebase Firestore updates for both transactions and users
  useEffect(() => {
    const loadedUsers = getStoredUsers();
    setUsers(loadedUsers);

    const loadedTx = getStoredTransactions();
    setTransactions(loadedTx);

    const activeUser = getCurrentUser();
    if (activeUser) {
      setCurrentUserLocal(activeUser);
    }

    setCurrencyState(getCurrency());

    // Push any local transactions that aren't in Firestore yet so no phone loses data
    fetchTransactionsFromFirestore().then(async (cloudTxs) => {
      const cloudCodes = new Set(cloudTxs.map((t) => t.code));
      const localNow = getStoredTransactions();
      for (const localItem of localNow) {
        if (!cloudCodes.has(localItem.code)) {
          await saveTransactionToFirestore(localItem);
        }
      }
    });

    // 1. Real-time subscription to transactions across all phones
    const unsubTransactions = subscribeToTransactionsFirestore((firestoreTxs) => {
      setTransactions(firestoreTxs);
      saveStoredTransactions(firestoreTxs);
    });

    // 2. Real-time subscription to users/technicians across all phones
    const unsubUsers = subscribeToUsersFirestore((firestoreUsers) => {
      setUsers(firestoreUsers);
      saveStoredUsers(firestoreUsers);

      // Update currentUser name/color/role if edited while logged in
      const cur = getCurrentUser();
      if (cur) {
        const updatedSelf = firestoreUsers.find((u) => u.id === cur.id);
        if (updatedSelf) {
          if (updatedSelf.active === false) {
            setCurrentUser(null);
            setCurrentUserLocal(null);
          } else {
            setCurrentUser(updatedSelf);
            setCurrentUserLocal(updatedSelf);
          }
        }
      }
    });

    // Online / Offline listener
    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        unsubTransactions();
        unsubUsers();
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    return () => {
      unsubTransactions();
      unsubUsers();
    };
  }, []);

  const handleLogin = (user: User) => {
    setCurrentUser(user);
    setCurrentUserLocal(user);
    setAdminTab('registro');

    fetchTransactionsFromFirestore().then((firestoreTxs) => {
      setTransactions(firestoreTxs);
      saveStoredTransactions(firestoreTxs);
    });
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setCurrentUserLocal(null);
  };

  const handleSaveTransaction = async (
    data: Omit<Transaction, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt' | 'sincronizadoSheet'>
  ) => {
    const newTx = addTransaction(data);
    const updated = getStoredTransactions();
    setTransactions(updated);
    setLastSavedTx(newTx);

    await saveTransactionToFirestore(newTx);
  };

  const handleUpdateTransaction = async (tx: Transaction) => {
    updateTransaction(tx);
    setTransactions(getStoredTransactions());

    await saveTransactionToFirestore(tx);
  };

  const handleDeleteTransaction = async (id: string) => {
    const tx = transactions.find((t) => t.id === id || t.code === id);
    deleteTransaction(id);
    setTransactions(getStoredTransactions());

    if (tx) {
      await deleteTransactionFromFirestore(tx);
    }
  };

  const handleSaveUser = async (user: User) => {
    await saveUserToFirestore(user);
  };

  const handleDeleteUser = async (userId: string) => {
    await deleteUserFromFirestore(userId);
  };

  const handleSyncAll = async (): Promise<string> => {
    const localNow = getStoredTransactions();
    for (const tx of localNow) {
      await saveTransactionToFirestore(tx);
    }
    const firestoreTxs = await fetchTransactionsFromFirestore();
    setTransactions(firestoreTxs);
    saveStoredTransactions(firestoreTxs);
    return `¡Actualizado! ${firestoreTxs.length} registro(s) en tiempo real.`;
  };

  const handleOpenCustomerProfile = (customerName: string) => {
    setSelectedCustomerForHistory(customerName);
    setAdminTab('clientes');
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center font-sans antialiased selection:bg-sky-500 selection:text-white">
      <div className="w-full h-screen sm:h-[94vh] max-w-[440px] flex flex-col bg-slate-950 sm:rounded-[36px] sm:border-[8px] sm:border-slate-800 sm:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9)] sm:ring-1 sm:ring-slate-700/60 overflow-hidden">
        {!currentUser ? (
          /* Login Screen */
          <LoginScreen
            users={users}
            onLogin={handleLogin}
          />
        ) : (
          /* Authenticated Screen */
          <>
            {/* Mobile Header */}
            <Header
              currentUser={currentUser}
              onLogout={handleLogout}
              isOnline={isOnline}
              currency={currency}
            />

            {/* Active View Container */}
            <main className="flex-1 overflow-hidden relative flex flex-col">
              {currentUser.role === 'tecnico' ? (
                /* Technician View: STRICTLY Voice / Registration ONLY! */
                <VoiceRecorder
                  currentUser={currentUser}
                  currency={currency}
                  onSaveTransaction={handleSaveTransaction}
                  onOpenManualModal={() => setIsManualModalOpen(true)}
                />
              ) : (
                /* Admin View: Can switch between Registro, Cuentas, Historial, Clientes, Personal */
                <>
                  {adminTab === 'registro' && (
                    <VoiceRecorder
                      currentUser={currentUser}
                      currency={currency}
                      onSaveTransaction={handleSaveTransaction}
                      onOpenManualModal={() => setIsManualModalOpen(true)}
                    />
                  )}

                  {adminTab === 'cuentas' && (
                    <AdminDashboard
                      transactions={transactions}
                      users={users}
                      currency={currency}
                      onNavigateToHistory={() => setAdminTab('historial')}
                    />
                  )}

                  {adminTab === 'historial' && (
                    <AdminHistory
                      transactions={transactions}
                      users={users}
                      currency={currency}
                      onUpdateTransaction={handleUpdateTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                      onSyncAll={handleSyncAll}
                      onSelectCustomer={handleOpenCustomerProfile}
                    />
                  )}

                  {adminTab === 'clientes' && (
                    <CustomerHistory
                      transactions={transactions}
                      currency={currency}
                      initialCustomer={selectedCustomerForHistory}
                      onClearInitialCustomer={() => setSelectedCustomerForHistory(null)}
                    />
                  )}

                  {adminTab === 'equipo' && (
                    <AdminUserManager
                      users={users}
                      currentUser={currentUser}
                      onSaveUser={handleSaveUser}
                      onDeleteUser={handleDeleteUser}
                    />
                  )}
                </>
              )}
            </main>

            {/* Admin Bottom Navigation Bar (ONLY shown for Admin) */}
            {currentUser.role === 'admin' && (
              <nav className="bg-slate-900 border-t border-slate-800 px-1.5 py-1.5 shrink-0">
                <div className="grid grid-cols-5 gap-1">
                  <button
                    onClick={() => setAdminTab('registro')}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'registro'
                        ? 'text-sky-400 bg-sky-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Mic className="w-4 h-4 mb-0.5" />
                    <span className="text-[10px] leading-tight">Registrar</span>
                  </button>

                  <button
                    onClick={() => setAdminTab('cuentas')}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'cuentas'
                        ? 'text-sky-400 bg-sky-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 mb-0.5" />
                    <span className="text-[10px] leading-tight">Cuentas</span>
                  </button>

                  <button
                    onClick={() => setAdminTab('historial')}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'historial'
                        ? 'text-sky-400 bg-sky-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ListFilter className="w-4 h-4 mb-0.5" />
                    <span className="text-[10px] leading-tight">Historial</span>
                  </button>

                  <button
                    onClick={() => {
                      setSelectedCustomerForHistory(null);
                      setAdminTab('clientes');
                    }}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'clientes'
                        ? 'text-sky-400 bg-sky-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Users className="w-4 h-4 mb-0.5" />
                    <span className="text-[10px] leading-tight">Clientes</span>
                  </button>

                  <button
                    onClick={() => setAdminTab('equipo')}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'equipo'
                        ? 'text-sky-400 bg-sky-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 mb-0.5" />
                    <span className="text-[10px] leading-tight">Personal</span>
                  </button>
                </div>
              </nav>
            )}
          </>
        )}

        {/* Quick Manual Entry Modal */}
        {currentUser && (
          <QuickManualModal
            currentUser={currentUser}
            currency={currency}
            isOpen={isManualModalOpen}
            onClose={() => setIsManualModalOpen(false)}
            onSave={handleSaveTransaction}
          />
        )}

        {/* Success Receipt & Optional Customer Capture Modal */}
        <SuccessReceiptModal
          transaction={lastSavedTx}
          allTransactions={transactions}
          currency={currency}
          onClose={() => setLastSavedTx(null)}
          onUpdateCustomer={handleUpdateTransaction}
          isTechnician={currentUser?.role === 'tecnico'}
        />
      </div>
    </div>
  );
}
