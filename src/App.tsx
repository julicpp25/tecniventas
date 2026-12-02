import React, { useState, useEffect } from 'react';
import {
  User,
  Transaction,
  SheetConfig,
  AdminViewTab,
} from './types';
import { APP_CONFIG } from './config';
import {
  getStoredUsers,
  getStoredTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  getSheetConfig,
  saveSheetConfig,
  getCurrentUser,
  setCurrentUser,
  saveStoredTransactions,
  getCurrency,
  clearAllTransactions,
} from './utils/storage';
import {
  syncTransactionsToSheet,
  testSheetWebhook,
  deleteTransactionFromSheet,
  updateTransactionInSheet,
  fetchTransactionsFromSheet,
  clearAllSheetRows,
} from './utils/sheetSync';
import { Header } from './components/Header';
import { VoiceRecorder } from './components/VoiceRecorder';
import { QuickManualModal } from './components/QuickManualModal';
import { LoginScreen } from './components/LoginScreen';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminHistory } from './components/AdminHistory';
import { SuccessReceiptModal } from './components/SuccessReceiptModal';
import { ApkExportModal } from './components/ApkExportModal';
import { SheetsInstructionsModal } from './components/SheetsInstructionsModal';
import {
  Mic,
  BarChart3,
  ListFilter,
} from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUserLocal] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [sheetConfig, setSheetConfig] = useState<SheetConfig>(getSheetConfig());
  const [currency, setCurrencyState] = useState<string>('S/');
  const [spreadsheetUrl, setSpreadsheetUrl] = useState<string>(
    sheetConfig.spreadsheetUrl || APP_CONFIG.DEFAULT_SPREADSHEET_URL
  );

  // View state
  const [adminTab, setAdminTab] = useState<AdminViewTab>('registro');
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isApkModalOpen, setIsApkModalOpen] = useState(false);
  const [isSheetsModalOpen, setIsSheetsModalOpen] = useState(false);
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

    // Auto-sync unsynced records on mount
    const targetUrl = loadedConfig.webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
    const unsynced = loadedTx.filter((t) => !t.sincronizadoSheet);
    if (unsynced.length > 0 && targetUrl) {
      syncTransactionsToSheet(targetUrl, unsynced).then((res) => {
        if (res.success) {
          setTransactions(getStoredTransactions());
        }
      });
    }

    // Online / Offline listener
    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      const handleOnline = () => {
        setIsOnline(true);
        const currentTx = getStoredTransactions();
        const pending = currentTx.filter((t) => !t.sincronizadoSheet);
        const url = getSheetConfig().webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
        if (pending.length > 0 && url) {
          syncTransactionsToSheet(url, pending).then((res) => {
            if (res.success) {
              setTransactions(getStoredTransactions());
            }
          });
        }
      };
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }
  }, []);

  // Fetch from Google Sheet automatically when Admin is active
  useEffect(() => {
    if (currentUser?.role === 'admin') {
      const targetUrl = sheetConfig.webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
      if (targetUrl) {
        fetchTransactionsFromSheet(targetUrl).then((res) => {
          if (res.success && res.transactions.length > 0) {
            setTransactions(res.transactions);
            saveStoredTransactions(res.transactions);
          }
          if (res.spreadsheetUrl) {
            setSpreadsheetUrl(res.spreadsheetUrl);
            saveSheetConfig({ ...sheetConfig, spreadsheetUrl: res.spreadsheetUrl });
          }
        });
      }
    }
  }, [currentUser]);

  const handleLogin = (user: User) => {
    setCurrentUser(user);
    setCurrentUserLocal(user);
    setAdminTab('registro');

    // If Admin logs in, pull central records from Google Sheet so we see all technicians
    if (user.role === 'admin') {
      const targetUrl = sheetConfig.webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
      if (targetUrl) {
        fetchTransactionsFromSheet(targetUrl).then((res) => {
          if (res.success && res.transactions.length > 0) {
            setTransactions(res.transactions);
            saveStoredTransactions(res.transactions);
          }
          if (res.spreadsheetUrl) {
            setSpreadsheetUrl(res.spreadsheetUrl);
            saveSheetConfig({ ...sheetConfig, spreadsheetUrl: res.spreadsheetUrl });
          }
        });
      }
    }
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

    // Sync to Google Sheets immediately in background
    const targetUrl = sheetConfig.webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
    if (targetUrl) {
      syncTransactionsToSheet(targetUrl, [newTx]).then((res) => {
        if (res.success) {
          setTransactions(getStoredTransactions());
          if (res.spreadsheetUrl) {
            setSpreadsheetUrl(res.spreadsheetUrl);
          }
        }
      });
    }
  };

  const handleUpdateTransaction = async (tx: Transaction) => {
    updateTransaction(tx);
    setTransactions(getStoredTransactions());

    const targetUrl = sheetConfig.webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
    if (targetUrl) {
      await updateTransactionInSheet(targetUrl, tx);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    const tx = transactions.find((t) => t.id === id);
    deleteTransaction(id);
    setTransactions(getStoredTransactions());

    if (tx) {
      const targetUrl = sheetConfig.webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
      if (targetUrl) {
        await deleteTransactionFromSheet(targetUrl, tx.code);
      }
    }
  };

  const handleClearSheet = async (): Promise<boolean> => {
    const targetUrl = sheetConfig.webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
    if (!targetUrl) return false;
    const ok = await clearAllSheetRows(targetUrl);
    clearAllTransactions();
    setTransactions([]);
    return ok;
  };

  const handleSaveWebhookUrl = async (url: string): Promise<boolean> => {
    const res = await testSheetWebhook(url);
    if (res.ok) {
      const updatedConfig: SheetConfig = {
        ...sheetConfig,
        webhookUrl: url,
        connected: true,
        lastSyncTime: new Date().toLocaleTimeString('es-PE'),
        spreadsheetUrl: res.spreadsheetUrl || spreadsheetUrl,
      };
      if (res.spreadsheetUrl) {
        setSpreadsheetUrl(res.spreadsheetUrl);
      }
      saveSheetConfig(updatedConfig);
      setSheetConfig(updatedConfig);

      // Immediately pull central records
      const fetchResult = await fetchTransactionsFromSheet(url);
      if (fetchResult.success && fetchResult.transactions.length > 0) {
        setTransactions(fetchResult.transactions);
        saveStoredTransactions(fetchResult.transactions);
      }
      return true;
    }
    return false;
  };

  const handleSyncAll = async (): Promise<string> => {
    const url = sheetConfig.webhookUrl || APP_CONFIG.GOOGLE_SHEETS_WEBHOOK_URL;
    if (!url) return 'Configura primero la URL de tu hoja';

    // 1. Send unsynced local rows
    const unsynced = getStoredTransactions().filter((t) => !t.sincronizadoSheet);
    if (unsynced.length > 0) {
      await syncTransactionsToSheet(url, unsynced);
    }

    // 2. Fetch central transactions from Google Sheet for unified view
    const fetchRes = await fetchTransactionsFromSheet(url);
    if (fetchRes.success) {
      if (fetchRes.transactions.length > 0) {
        setTransactions(fetchRes.transactions);
        saveStoredTransactions(fetchRes.transactions);
      }
      if (fetchRes.spreadsheetUrl) {
        setSpreadsheetUrl(fetchRes.spreadsheetUrl);
        saveSheetConfig({ ...sheetConfig, spreadsheetUrl: fetchRes.spreadsheetUrl });
      }
      return `¡Sincronizado! ${fetchRes.transactions.length} registros cargados desde Google Sheet.`;
    }

    setTransactions(getStoredTransactions());
    return '¡Sincronizado con Google Sheets!';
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
              spreadsheetUrl={spreadsheetUrl}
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
                      onOpenSheetsModal={() => setIsSheetsModalOpen(true)}
                      spreadsheetUrl={spreadsheetUrl}
                    />
                  )}

                  {adminTab === 'historial' && (
                    <AdminHistory
                      transactions={transactions}
                      users={users}
                      currency={currency}
                      onUpdateTransaction={handleUpdateTransaction}
                      onDeleteTransaction={handleDeleteTransaction}
                      onOpenSheetsModal={() => setIsSheetsModalOpen(true)}
                      onSyncAll={handleSyncAll}
                      spreadsheetUrl={spreadsheetUrl}
                    />
                  )}
                </>
              )}
            </main>

            {/* Admin Bottom Navigation Bar (ONLY shown for Admin) */}
            {currentUser.role === 'admin' && (
              <nav className="bg-slate-900 border-t border-slate-800 px-3 py-1.5 shrink-0">
                <div className="grid grid-cols-3 gap-2">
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

        {/* Sheets & Apps Script Setup Modal */}
        <SheetsInstructionsModal
          isOpen={isSheetsModalOpen}
          onClose={() => setIsSheetsModalOpen(false)}
          currentWebhookUrl={sheetConfig.webhookUrl}
          onSaveWebhookUrl={handleSaveWebhookUrl}
          onSyncAll={handleSyncAll}
          unsyncedCount={transactions.filter((t) => !t.sincronizadoSheet).length}
          spreadsheetUrl={spreadsheetUrl}
          onClearSheet={handleClearSheet}
        />
      </div>
    </div>
  );
}
