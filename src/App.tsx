import React, { useState, useEffect } from 'react';
import {
  User,
  Transaction,
  SheetConfig,
  AdminViewTab,
} from './types';
import {
  getStoredUsers,
  saveStoredUsers,
  getStoredTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  getSheetConfig,
  saveSheetConfig,
  getCurrentUser,
  setCurrentUser,
  getCurrency,
  setCurrency as saveCurrency,
} from './utils/storage';
import { syncTransactionsToSheet } from './utils/sheetSync';
import { Header } from './components/Header';
import { VoiceRecorder } from './components/VoiceRecorder';
import { QuickManualModal } from './components/QuickManualModal';
import { LoginScreen } from './components/LoginScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminHistory } from './components/AdminHistory';
import { AdminSheetSettings } from './components/AdminSheetSettings';
import { SuccessReceiptModal } from './components/SuccessReceiptModal';
import { ApkExportModal } from './components/ApkExportModal';
import {
  Mic,
  BarChart3,
  ListFilter,
  FileSpreadsheet,
} from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUserLocal] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [sheetConfig, setSheetConfig] = useState<SheetConfig>(getSheetConfig());
  const [currency, setCurrencyState] = useState<string>('S/');

  // View state
  const [adminTab, setAdminTab] = useState<AdminViewTab>('registro');
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [lastSavedTx, setLastSavedTx] = useState<Transaction | null>(null);

  // Phone simulation frame toggle for desktop view
  const [isPhoneFrame, setIsPhoneFrame] = useState(true);
  const [isOnline, setIsOnline] = useState(true);

  // Load initial data
  useEffect(() => {
    const loadedUsers = getStoredUsers();
    setUsers(loadedUsers);

    const loadedTx = getStoredTransactions();
    setTransactions(loadedTx);

    const loadedConfig = getSheetConfig();
    setSheetConfig(loadedConfig);

    const activeUser = getCurrentUser();
    if (activeUser) {
      setCurrentUserLocal(activeUser);
    }

    setCurrencyState(getCurrency());

    // Online / Offline listener
    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  const handleLogin = (user: User) => {
    setCurrentUser(user);
    setCurrentUserLocal(user);
    setAdminTab('registro');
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

    // If autoSync is enabled and webhookUrl is configured, sync to Google Sheets in background!
    if (sheetConfig.autoSync && sheetConfig.webhookUrl) {
      try {
        syncTransactionsToSheet(sheetConfig.webhookUrl, [newTx]).then((res) => {
          if (res.success) {
            setTransactions(getStoredTransactions());
          }
        });
      } catch (err) {
        console.warn('Auto-sync error:', err);
      }
    }
  };

  const handleUpdateTransaction = (tx: Transaction) => {
    updateTransaction(tx);
    setTransactions(getStoredTransactions());
  };

  const handleDeleteTransaction = (id: string) => {
    deleteTransaction(id);
    setTransactions(getStoredTransactions());
  };

  const handleUpdateSheetConfig = (newConfig: SheetConfig) => {
    saveSheetConfig(newConfig);
    setSheetConfig(newConfig);
  };

  const handleUpdateUsers = (newUsers: User[]) => {
    saveStoredUsers(newUsers);
    setUsers(newUsers);
  };

  const handleChangeCurrency = (symbol: string) => {
    saveCurrency(symbol);
    setCurrencyState(symbol);
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center font-sans antialiased selection:bg-sky-500 selection:text-white">
      {/* Outer Shell: Phone frame on desktop, full-width on mobile */}
      <div
        className={`w-full h-screen sm:h-[94vh] flex flex-col bg-slate-950 transition-all duration-200 overflow-hidden ${
          isPhoneFrame
            ? 'max-w-[440px] sm:rounded-[36px] sm:border-[8px] sm:border-slate-800 sm:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9)] sm:ring-1 sm:ring-slate-700/60'
            : 'max-w-4xl sm:rounded-2xl sm:border sm:border-slate-800'
        }`}
      >
        {!currentUser ? (
          /* Login Screen */
          <LoginScreen
            users={users}
            onLogin={handleLogin}
            currency={currency}
            onOpenApkModal={() => setIsApkModalOpen(true)}
          />
        ) : (
          /* Authenticated Screen */
          <>
            {/* Mobile Header */}
            <Header
              currentUser={currentUser}
              onLogout={handleLogout}
              isPhoneFrame={isPhoneFrame}
              onTogglePhoneFrame={() => setIsPhoneFrame(!isPhoneFrame)}
              isOnline={isOnline}
              currency={currency}
              onOpenApkModal={() => setIsApkModalOpen(true)}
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
                /* Admin View: Can switch between Registro, Cuentas, Historial, Sheets */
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
                      onNavigateToSheets={() => setAdminTab('sheets')}
                    />
                  )}

                  {adminTab === 'historial' && (
                    <AdminHistory
                      transactions={transactions}
                      users={users}
                      currency={currency}
                      onUpdateTransaction={handleUpdateTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                    />
                  )}

                  {adminTab === 'sheets' && (
                    <AdminSheetSettings
                      sheetConfig={sheetConfig}
                      onUpdateSheetConfig={handleUpdateSheetConfig}
                      transactions={transactions}
                      users={users}
                      onUpdateUsers={handleUpdateUsers}
                      currency={currency}
                      onChangeCurrency={handleChangeCurrency}
                      onOpenApkModal={() => setIsApkModalOpen(true)}
                    />
                  )}
                </>
              )}
            </main>

            {/* Admin Bottom Navigation Bar (ONLY shown for Admin) */}
            {currentUser.role === 'admin' && (
              <nav className="bg-slate-900 border-t border-slate-800 px-2 py-1.5 shrink-0">
                <div className="grid grid-cols-4 gap-1">
                  <button
                    onClick={() => setAdminTab('registro')}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'registro'
                        ? 'text-sky-400 bg-sky-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <Mic className="w-5 h-5 mb-0.5" />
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
                    <BarChart3 className="w-5 h-5 mb-0.5" />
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
                    <ListFilter className="w-5 h-5 mb-0.5" />
                    <span className="text-[10px] leading-tight">Historial</span>
                  </button>

                  <button
                    onClick={() => setAdminTab('sheets')}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'sheets'
                        ? 'text-emerald-400 bg-emerald-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <FileSpreadsheet className="w-5 h-5 mb-0.5" />
                    <span className="text-[10px] leading-tight">Sheets</span>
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

        {/* Success Receipt Toast */}
        <SuccessReceiptModal
          transaction={lastSavedTx}
          currency={currency}
          onClose={() => setLastSavedTx(null)}
          isTechnician={currentUser?.role === 'tecnico'}
        />

        {/* APK Android Export / Install Modal */}
        <ApkExportModal
          isOpen={isApkModalOpen}
          onClose={() => setIsApkModalOpen(false)}
        />
      </div>
    </div>
  );
}
