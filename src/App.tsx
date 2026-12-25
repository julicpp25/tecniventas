import React, { useState, useEffect } from 'react';
import {
  User,
  Transaction,
  ServiceOrder,
  StoreLocal,
  AdminViewTab,
  Product,
  ShiftRecord,
  BackupPayload,
  TransactionType,
} from './types';
import {
  getActiveLocal,
  setActiveLocal,
  normalizeLocalCode,
  getStoredUsers,
  saveStoredUsers,
  getStoredTransactions,
  addTransaction,
  updateTransaction,
  deleteTransaction,
  getStoredServiceOrders,
  saveStoredServiceOrders,
  addServiceOrder,
  updateServiceOrder,
  deleteServiceOrder,
  getStoredProducts,
  saveStoredProducts,
  getStoredShifts,
  saveStoredShifts,
  enqueueOfflineItem,
  getCurrentUser,
  setCurrentUser,
  saveStoredTransactions,
  getCurrency,
  getAppBrandName,
  setAppBrandName,
} from './utils/storage';
import {
  fetchLocalByCodeFromFirestore,
  subscribeToLocalFirestore,
  saveLocalToFirestore,
  fetchGlobalAppConfig,
  fetchTransactionsFromFirestore,
  subscribeToTransactionsFirestore,
  saveTransactionToFirestore,
  deleteTransactionFromFirestore,
  fetchServiceOrdersFromFirestore,
  subscribeToServiceOrdersFirestore,
  saveServiceOrderToFirestore,
  deleteServiceOrderFromFirestore,
  fetchUsersFromFirestore,
  subscribeToUsersFirestore,
  saveUserToFirestore,
  deleteUserFromFirestore,
  fetchProductsFromFirestore,
  subscribeToProductsFirestore,
  saveProductToFirestore,
  adjustProductStockInFirestore,
  deleteProductFromFirestore,
  subscribeToShiftsFirestore,
  saveShiftToFirestore,
  flushOfflineQueueForLocal,
} from './utils/firestoreService';
import { buildBackupPayload, saveDailyAutoBackup } from './utils/backupService';
import { pickGoogleAccountWithPopup, getApiUrl } from './firebase';
import { sendWelcomeEmail, sendRecoveryEmail } from './utils/emailService';
import { Header } from './components/Header';
import { VoiceRecorder } from './components/VoiceRecorder';
import { QuickManualModal } from './components/QuickManualModal';
import { ServiceOrderModal } from './components/ServiceOrderModal';
import { LoginScreen } from './components/LoginScreen';
import { PendingActivationScreen } from './components/PendingActivationScreen';
import { SuperAdminPanel, SUPER_ADMIN_EMAIL } from './components/SuperAdminPanel';
import { AdminDashboard } from './components/AdminDashboard';
import { AdminHistory } from './components/AdminHistory';
import { CustomerHistory } from './components/CustomerHistory';
import { AdminUserManager } from './components/AdminUserManager';
import { ProductsManager } from './components/ProductsManager';
import { SuccessReceiptModal } from './components/SuccessReceiptModal';
import {
  Mic,
  BarChart3,
  ListFilter,
  Users,
  ShieldCheck,
  Package,
} from 'lucide-react';

export default function App() {
  const [activeLocal, setActiveLocalState] = useState<StoreLocal>(() => getActiveLocal());
  const [appBrandName, setAppBrandNameState] = useState<string>(() => getAppBrandName());
  const [currentUser, setCurrentUserLocal] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [serviceOrders, setServiceOrders] = useState<ServiceOrder[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [shifts, setShifts] = useState<ShiftRecord[]>([]);
  const [currency, setCurrencyState] = useState<string>('S/');

  // View state
  const [adminTab, setAdminTab] = useState<AdminViewTab>('registro');
  const [selectedCustomerForHistory, setSelectedCustomerForHistory] = useState<string | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [manualModalDefaultType, setManualModalDefaultType] = useState<TransactionType>('ingreso');
  const [pendingQuickProduct, setPendingQuickProduct] = useState<Product | null>(null);
  const [isServiceOrderModalOpen, setIsServiceOrderModalOpen] = useState(false);
  const [lastSavedTx, setLastSavedTx] = useState<Transaction | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [supportWhatsapp, setSupportWhatsapp] = useState('');
  const [isSuperAdminOpen, setIsSuperAdminOpen] = useState(false);

  const localCode = normalizeLocalCode(activeLocal.code);

  // Load initial data & subscribe to real-time Firebase Firestore updates scoped to activeLocal.code
  useEffect(() => {
    const loadedUsers = getStoredUsers(localCode);
    setUsers(loadedUsers);

    const loadedTx = getStoredTransactions(localCode);
    setTransactions(loadedTx);

    const loadedOrders = getStoredServiceOrders(localCode);
    setServiceOrders(loadedOrders);

    const loadedProducts = getStoredProducts(localCode);
    setProducts(loadedProducts);

    const loadedShifts = getStoredShifts(localCode);
    setShifts(loadedShifts);

    const savedUser = getCurrentUser();
    if (
      savedUser &&
      normalizeLocalCode(savedUser.localId || 'COMPUFAST') === localCode
    ) {
      setCurrentUserLocal(savedUser);
    } else if (savedUser) {
      setCurrentUser(null);
      setCurrentUserLocal(null);
    }

    setCurrencyState(getCurrency());

    Promise.all([
      fetchGlobalAppConfig(),
      fetchLocalByCodeFromFirestore('COMPUFAST'),
      fetch(getApiUrl('/api/config/public'))
        .then((r) => r.json())
        .catch(() => ({ supportWhatsapp: '' })),
    ]).then(([fsCfg, compufastLoc, apiCfg]) => {
      const wa =
        compufastLoc?.ownerWhatsapp || apiCfg?.supportWhatsapp || fsCfg.supportWhatsapp || '';
      if (wa) {
        setSupportWhatsapp(wa);
      }
    });

    // Refresh local metadata from Firestore if online
    fetchLocalByCodeFromFirestore(localCode).then((cloudLocal) => {
      if (cloudLocal) {
        setActiveLocal(cloudLocal);
        setActiveLocalState(cloudLocal);
      }
    });

    const unsubLocal = subscribeToLocalFirestore(localCode, (cloudLocal) => {
      setActiveLocal(cloudLocal);
      setActiveLocalState(cloudLocal);
    });

    // Push any local transactions for this Local that aren't in Firestore yet
    fetchTransactionsFromFirestore(localCode).then(async (cloudTxs) => {
      const cloudCodes = new Set(cloudTxs.map((t) => t.code));
      const localNow = getStoredTransactions(localCode);
      for (const localItem of localNow) {
        if (!cloudCodes.has(localItem.code)) {
          await saveTransactionToFirestore(localItem, localCode);
        }
      }
    });

    // Push any local service orders for this Local that aren't in Firestore yet
    fetchServiceOrdersFromFirestore(localCode).then(async (cloudOrders) => {
      const cloudCodes = new Set(cloudOrders.map((o) => o.code));
      const localOrdersNow = getStoredServiceOrders(localCode);
      for (const localOrd of localOrdersNow) {
        if (!cloudCodes.has(localOrd.code)) {
          await saveServiceOrderToFirestore(localOrd, localCode);
        }
      }
    });

    // 1. Real-time subscription to transactions for this Local
    const unsubTransactions = subscribeToTransactionsFirestore(
      localCode,
      (firestoreTxs) => {
        setTransactions(firestoreTxs);
        saveStoredTransactions(firestoreTxs, localCode);
      }
    );

    // 2. Real-time subscription to service orders for this Local
    const unsubOrders = subscribeToServiceOrdersFirestore(
      localCode,
      (firestoreOrders) => {
        setServiceOrders(firestoreOrders);
        saveStoredServiceOrders(firestoreOrders, localCode);
      }
    );

    // 3. Real-time subscription to users/technicians for this Local
    const unsubUsers = subscribeToUsersFirestore(localCode, (firestoreUsers) => {
      if (firestoreUsers.length > 0) {
        setUsers(firestoreUsers);
        saveStoredUsers(firestoreUsers, localCode);
      }

      const cur = getCurrentUser();
      if (cur && normalizeLocalCode(cur.localId || 'COMPUFAST') === localCode) {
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

    // 4. Real-time subscription to products for this Local
    const unsubProducts = subscribeToProductsFirestore(localCode, (firestoreProducts) => {
      setProducts(firestoreProducts);
      saveStoredProducts(firestoreProducts, localCode);
    });

    // 5. Real-time subscription to shifts (cierres de turno) for this Local
    const unsubShifts = subscribeToShiftsFirestore(localCode, (firestoreShifts) => {
      setShifts(firestoreShifts);
      saveStoredShifts(firestoreShifts, localCode);
    });

    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      if (navigator.onLine) {
        flushOfflineQueueForLocal(localCode).catch(() => {});
      }
      const handleOnline = () => {
        setIsOnline(true);
        flushOfflineQueueForLocal(localCode).catch(() => {});
      };
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        unsubLocal();
        unsubTransactions();
        unsubOrders();
        unsubUsers();
        unsubProducts();
        unsubShifts();
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    return () => {
      unsubLocal();
      unsubTransactions();
      unsubOrders();
      unsubUsers();
      unsubProducts();
      unsubShifts();
    };
  }, [localCode]);

  const handleConnectLocalByCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const code = normalizeLocalCode(rawCode);
    const foundLocal = await fetchLocalByCodeFromFirestore(code);
    if (!foundLocal) {
      const localCachedUsers = getStoredUsers(code);
      if (localCachedUsers.length === 0) {
        return {
          ok: false,
          message: `El código de local "${code}" no existe. Si eres nuevo, usa la pestaña "Nuevo Local".`,
        };
      }
      const offlineLocal: StoreLocal = {
        id: code,
        code,
        name: `Compufast (${code})`,
        createdAt: new Date().toISOString(),
      };
      setCurrentUser(null);
      setCurrentUserLocal(null);
      setActiveLocal(offlineLocal);
      setActiveLocalState(offlineLocal);
      return { ok: true };
    }

    setCurrentUser(null);
    setCurrentUserLocal(null);
    setActiveLocal(foundLocal);
    setActiveLocalState(foundLocal);

    const cloudUsers = await fetchUsersFromFirestore(code);
    if (cloudUsers.length > 0) {
      setUsers(cloudUsers);
      saveStoredUsers(cloudUsers, code);
    }
    return { ok: true };
  };

  const handleCreateNewLocal = async (data: {
    code: string;
    name: string;
    adminName: string;
    adminPin: string;
    ownerEmail: string;
    ownerWhatsapp: string;
  }): Promise<{ ok: boolean; message?: string }> => {
    const code = normalizeLocalCode(data.code);
    const existing = await fetchLocalByCodeFromFirestore(code);
    if (existing) {
      return {
        ok: false,
        message: `El código "${code}" ya está registrado por otro local. Elige un código distinto.`,
      };
    }

    const cleanEmail = data.ownerEmail.trim().toLowerCase();
    const cleanWhatsapp = data.ownerWhatsapp.trim();

    const newLocal: StoreLocal = {
      id: code,
      code,
      name: data.name.trim(),
      createdAt: new Date().toISOString(),
      ownerEmail: cleanEmail,
      ...(cleanWhatsapp ? { ownerWhatsapp: cleanWhatsapp } : {}),
      licenseStatus: code === 'COMPUFAST' ? 'activo' : 'pendiente',
    };

    const newAdmin: User = {
      id: `user_${code}_admin_${Date.now()}`,
      localId: code,
      name: data.adminName.trim(),
      username: data.adminName.trim().toLowerCase().replace(/\s+/g, '_'),
      pin: data.adminPin.trim(),
      role: 'admin',
      color: '#0284c7',
      active: true,
      email: cleanEmail,
    };

    await saveLocalToFirestore(newLocal);
    await saveUserToFirestore(newAdmin, code);

    saveStoredUsers([newAdmin], code);
    saveStoredTransactions([], code);
    saveStoredServiceOrders([], code);

    setActiveLocal(newLocal);
    setActiveLocalState(newLocal);
    setUsers([newAdmin]);
    setTransactions([]);
    setServiceOrders([]);
    setCurrentUser(newAdmin);
    setCurrentUserLocal(newAdmin);
    setAdminTab('registro');
    // Send automatic Welcome Email silently in the background (uses free Google Apps Script if configured, else server)
    sendWelcomeEmail({
      toEmail: cleanEmail,
      storeName: newLocal.name,
      storeCode: code,
      adminName: newAdmin.name,
      password: newAdmin.pin,
      brandName: appBrandName,
    }).catch(() => {
      // Silent background dispatch: never surface email delivery errors to registering customers
    });

    return { ok: true };
  };

  const handleUpdateLocalName = async (newName: string) => {
    const updated: StoreLocal = {
      ...activeLocal,
      name: newName,
    };
    setActiveLocal(updated);
    setActiveLocalState(updated);
    await saveLocalToFirestore(updated);
  };

  const handleUpdateCustomOrderText = async (newText: string) => {
    const cleanText = newText.trim().slice(0, 1000);
    const updated: StoreLocal = {
      ...activeLocal,
      customOrderText: cleanText,
    };
    setActiveLocal(updated);
    setActiveLocalState(updated);
    await saveLocalToFirestore(updated);
  };

  const handleUpdateLocalSettings = async (patch: Partial<StoreLocal>) => {
    const updated: StoreLocal = {
      ...activeLocal,
      ...patch,
      id: activeLocal.id || localCode,
      code: activeLocal.code || localCode,
    };
    setActiveLocal(updated);
    setActiveLocalState(updated);
    await saveLocalToFirestore(updated);
  };

  const handleUpdateAppBrandName = (newBrand: string) => {
    const clean = (newBrand || 'TecniControl 360').trim() || 'TecniControl 360';
    setAppBrandName(clean);
    setAppBrandNameState(clean);
  };

  const handleActivateWithCode = async (
    rawCode: string
  ): Promise<{ ok: boolean; message?: string }> => {
    const entered = rawCode.trim().toUpperCase();
    const cloudLocal = (await fetchLocalByCodeFromFirestore(localCode)) || activeLocal;

    if (cloudLocal.licenseStatus === 'activo') {
      setActiveLocal(cloudLocal);
      setActiveLocalState(cloudLocal);
      return { ok: true };
    }

    if (
      cloudLocal.activationCode &&
      cloudLocal.activationCode.trim().toUpperCase() === entered
    ) {
      const activated: StoreLocal = {
        ...cloudLocal,
        licenseStatus: 'activo',
        activatedAt: new Date().toISOString(),
      };
      await saveLocalToFirestore(activated);
      setActiveLocal(activated);
      setActiveLocalState(activated);
      return { ok: true };
    }

    return {
      ok: false,
      message: 'Código de activación incorrecto o aún no asignado a tu tienda.',
    };
  };

  const handleRefreshLicenseStatus = async () => {
    const cloudLocal = await fetchLocalByCodeFromFirestore(localCode);
    if (cloudLocal) {
      setActiveLocal(cloudLocal);
      setActiveLocalState(cloudLocal);
    }
    const cfg = await fetchGlobalAppConfig();
    if (cfg.supportWhatsapp) {
      setSupportWhatsapp(cfg.supportWhatsapp);
    }
  };

  const handleVerifyRecoveryWithGoogle = async (data: {
    storeCode: string;
    username: string;
  }): Promise<{ ok: boolean; message?: string; matchedEmail?: string }> => {
    const code = normalizeLocalCode(data.storeCode);
    const cleanUser = data.username.trim().toLowerCase();
    const targetLocal = await fetchLocalByCodeFromFirestore(code);
    if (!targetLocal) {
      return { ok: false, message: `La tienda "${code}" no existe.` };
    }
    const resolvedCode = normalizeLocalCode(targetLocal.code || code);

    const storeUsers = await fetchUsersFromFirestore(resolvedCode);
    const matchedUser = storeUsers.find(
      (u) =>
        u.active !== false &&
        (u.name.trim().toLowerCase() === cleanUser ||
          u.username.trim().toLowerCase() === cleanUser ||
          u.name.trim().toLowerCase().replace(/\s+/g, '_') ===
            cleanUser.replace(/\s+/g, '_'))
    );

    if (!matchedUser) {
      return {
        ok: false,
        message: `No se encontró el usuario "${data.username}" en "${code}".`,
      };
    }

    const allowedEmails = [
      matchedUser.email?.trim().toLowerCase(),
      matchedUser.role === 'admin' ? targetLocal.ownerEmail?.trim().toLowerCase() : undefined,
    ].filter(Boolean) as string[];

    if (allowedEmails.length === 0) {
      return {
        ok: false,
        message: 'Este usuario no tiene un correo Google asociado en la tienda.',
      };
    }

    try {
      const picked = await pickGoogleAccountWithPopup();
      const pickedEmail = picked.email.trim().toLowerCase();
      if (!allowedEmails.includes(pickedEmail)) {
        return {
          ok: false,
          message: `El correo "${picked.email}" no coincide con el correo registrado para este usuario.`,
        };
      }
      return { ok: true, matchedEmail: picked.email };
    } catch (err: any) {
      return {
        ok: false,
        message: err?.message || 'No se pudo completar la verificación con Google.',
      };
    }
  };

  const handleRequestRecoveryCode = async (data: {
    storeCode: string;
    username: string;
    email: string;
  }): Promise<{ ok: boolean; message?: string; emailSent?: boolean }> => {
    const code = normalizeLocalCode(data.storeCode);
    const cleanUser = data.username.trim().toLowerCase();
    const cleanEmail = data.email.trim().toLowerCase();

    const targetLocal = await fetchLocalByCodeFromFirestore(code);
    if (!targetLocal) {
      return { ok: false, message: `La tienda "${code}" no existe.` };
    }
    const resolvedCode = normalizeLocalCode(targetLocal.code || code);

    const storeUsers = await fetchUsersFromFirestore(resolvedCode);
    const matchedUser = storeUsers.find(
      (u) =>
        u.active !== false &&
        (u.name.trim().toLowerCase() === cleanUser ||
          u.username.trim().toLowerCase() === cleanUser ||
          u.name.trim().toLowerCase().replace(/\s+/g, '_') ===
            cleanUser.replace(/\s+/g, '_'))
    );

    if (!matchedUser) {
      return {
        ok: false,
        message: `El usuario "${data.username}" no existe en "${code}".`,
      };
    }

    const allowedEmails = [
      matchedUser.email?.trim().toLowerCase(),
      matchedUser.role === 'admin' ? targetLocal.ownerEmail?.trim().toLowerCase() : undefined,
    ].filter(Boolean) as string[];

    if (!allowedEmails.includes(cleanEmail)) {
      return {
        ok: false,
        message: 'Ese correo no coincide con el correo registrado para este usuario.',
      };
    }

    const recoveryCode = String(Math.floor(100000 + Math.random() * 900000));
    const recoveryExpiresAt = new Date(Date.now() + 15 * 60 * 1000).toISOString();

    await saveUserToFirestore(
      {
        ...matchedUser,
        email: matchedUser.email || cleanEmail,
        recoveryCode,
        recoveryExpiresAt,
      },
      resolvedCode
    );

    const res = await sendRecoveryEmail({
      toEmail: cleanEmail,
      storeCode: resolvedCode,
      username: matchedUser.name,
      recoveryCode,
      brandName: appBrandName,
    });
    if (res.sent) {
      return { ok: true, emailSent: true };
    }
    return {
      ok: false,
      emailSent: res.reason === 'smtp_not_configured' ? false : undefined,
      message: res.error || 'No se pudo enviar el correo.',
    };
  };

  const handleResetPasswordWithCode = async (data: {
    storeCode: string;
    username: string;
    recoveryCode?: string;
    verifiedByGoogle?: boolean;
    newPassword: string;
  }): Promise<{ ok: boolean; message?: string }> => {
    const code = normalizeLocalCode(data.storeCode);
    const cleanUser = data.username.trim().toLowerCase();
    const newPass = data.newPassword.trim();

    if (newPass.length < 6 || newPass.length > 32) {
      return { ok: false, message: 'La nueva clave debe tener entre 6 y 32 caracteres.' };
    }

    const targetLocal = await fetchLocalByCodeFromFirestore(code);
    const resolvedCode = normalizeLocalCode(targetLocal?.code || code);
    const storeUsers = await fetchUsersFromFirestore(resolvedCode);
    const matchedUser = storeUsers.find(
      (u) =>
        u.active !== false &&
        (u.name.trim().toLowerCase() === cleanUser ||
          u.username.trim().toLowerCase() === cleanUser ||
          u.name.trim().toLowerCase().replace(/\s+/g, '_') ===
            cleanUser.replace(/\s+/g, '_'))
    );

    if (!matchedUser) {
      return { ok: false, message: 'Usuario no encontrado.' };
    }

    if (!data.verifiedByGoogle) {
      const validCode =
        matchedUser.recoveryCode &&
        matchedUser.recoveryCode === (data.recoveryCode || '').trim();
      const notExpired =
        matchedUser.recoveryExpiresAt &&
        new Date(matchedUser.recoveryExpiresAt).getTime() > Date.now();

      if (!validCode || !notExpired) {
        return {
          ok: false,
          message: 'El código es incorrecto o ya expiró. Solicita uno nuevo.',
        };
      }
    }

    const updatedUser: User = {
      ...matchedUser,
      pin: newPass,
      recoveryCode: '',
      recoveryExpiresAt: '',
    };

    await saveUserToFirestore(updatedUser, resolvedCode);
    const nextUsers = storeUsers.map((u) => (u.id === updatedUser.id ? updatedUser : u));
    saveStoredUsers(nextUsers, resolvedCode);
    if (resolvedCode === localCode) {
      setUsers(nextUsers);
    }

    return { ok: true };
  };

  const handleLoginWithCredentials = async (data: {
    storeCode: string;
    username: string;
    pin: string;
  }): Promise<{ ok: boolean; message?: string }> => {
    const code = normalizeLocalCode(data.storeCode);
    const cleanUser = data.username.trim().toLowerCase();
    const cleanPin = data.pin.trim();

    // 1. Verify store local in cloud or offline cache (supports exact code OR commercial name like "TECNISUR")
    let targetLocal = await fetchLocalByCodeFromFirestore(code);
    if (!targetLocal) {
      const cachedUsers = getStoredUsers(code);
      const cachedActive = getActiveLocal();
      if (cachedUsers.length === 0 && normalizeLocalCode(cachedActive.name || '') !== code) {
        return {
          ok: false,
          message: `El Código de Tienda "${code}" no existe. Regístralo en "Registrar Tienda".`,
        };
      }
      targetLocal =
        normalizeLocalCode(cachedActive.name || '') === code
          ? cachedActive
          : {
              id: code,
              code,
              name: code === 'COMPUFAST' ? 'Compufast' : `Tienda ${code}`,
              createdAt: new Date().toISOString(),
            };
    }

    const resolvedCode = normalizeLocalCode(targetLocal.code || targetLocal.id || code);

    // 2. Load users for that store code (cloud first, fallback to offline cache)
    let storeUsers = await fetchUsersFromFirestore(resolvedCode);
    if (storeUsers.length > 0) {
      saveStoredUsers(storeUsers, resolvedCode);
    } else {
      storeUsers = getStoredUsers(resolvedCode);
    }

    const activeStoreUsers = storeUsers.filter((u) => u.active !== false);
    const matchedUser = activeStoreUsers.find(
      (u) =>
        u.name.trim().toLowerCase() === cleanUser ||
        u.username.trim().toLowerCase() === cleanUser ||
        u.name.trim().toLowerCase().replace(/\s+/g, '_') ===
          cleanUser.replace(/\s+/g, '_')
    );

    if (!matchedUser) {
      setActiveLocal(targetLocal);
      setActiveLocalState(targetLocal);
      setUsers(storeUsers);
      return {
        ok: false,
        message: `El usuario "${data.username}" no existe en la tienda "${targetLocal.name || resolvedCode}".`,
      };
    }

    if (matchedUser.pin !== cleanPin) {
      setActiveLocal(targetLocal);
      setActiveLocalState(targetLocal);
      setUsers(storeUsers);
      return {
        ok: false,
        message: 'Clave PIN incorrecta.',
      };
    }

    // 3. Activate store and log in user
    setActiveLocal(targetLocal);
    setActiveLocalState(targetLocal);
    setUsers(storeUsers);

    const userWithLocal: User = {
      ...matchedUser,
      localId: resolvedCode,
    };
    setCurrentUser(userWithLocal);
    setCurrentUserLocal(userWithLocal);
    setAdminTab('registro');

    fetchTransactionsFromFirestore(resolvedCode).then((firestoreTxs) => {
      setTransactions(firestoreTxs);
      saveStoredTransactions(firestoreTxs, resolvedCode);
    });
    fetchServiceOrdersFromFirestore(resolvedCode).then((firestoreOrders) => {
      setServiceOrders(firestoreOrders);
      saveStoredServiceOrders(firestoreOrders, resolvedCode);
    });

    return { ok: true };
  };

  const handleLogin = (user: User) => {
    const userWithLocal: User = {
      ...user,
      localId: localCode,
    };
    setCurrentUser(userWithLocal);
    setCurrentUserLocal(userWithLocal);
    setAdminTab('registro');

    fetchTransactionsFromFirestore(localCode).then((firestoreTxs) => {
      setTransactions(firestoreTxs);
      saveStoredTransactions(firestoreTxs, localCode);
    });
    fetchServiceOrdersFromFirestore(localCode).then((firestoreOrders) => {
      setServiceOrders(firestoreOrders);
      saveStoredServiceOrders(firestoreOrders, localCode);
    });
  };

  const handleLogout = () => {
    setCurrentUser(null);
    setCurrentUserLocal(null);
  };

  const handleSaveTransaction = async (
    data: Omit<Transaction, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt' | 'sincronizadoSheet'>
  ) => {
    const newTx = addTransaction({ ...data, localId: localCode }, localCode);
    const updated = getStoredTransactions(localCode);
    setTransactions(updated);
    setLastSavedTx(newTx);

    // Optional stock decrement when selling a linked product with stock control enabled
    if (newTx.tipo === 'ingreso' && newTx.productId) {
      const qty = Math.max(1, Number(newTx.cantidad) || 1);
      const targetProd = products.find((p) => p.id === newTx.productId);
      if (targetProd && targetProd.controlarStock) {
        await handleAdjustProductStock(targetProd.id, -qty);
      }
    }

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOfflineItem('transaction', { ...newTx } as unknown as Record<string, unknown>, localCode);
      return;
    }

    const ok = await saveTransactionToFirestore(newTx, localCode);
    if (!ok) {
      enqueueOfflineItem('transaction', { ...newTx } as unknown as Record<string, unknown>, localCode);
    }
  };

  const handleUpdateTransaction = async (tx: Transaction) => {
    const tagged = { ...tx, localId: localCode };
    updateTransaction(tagged, localCode);
    setTransactions(getStoredTransactions(localCode));

    const ok = await saveTransactionToFirestore(tagged, localCode);
    if (!ok) {
      enqueueOfflineItem('transaction', { ...tagged } as unknown as Record<string, unknown>, localCode);
    }
  };

  const handleDeleteTransaction = async (id: string) => {
    const tx = transactions.find((t) => t.id === id || t.code === id);
    deleteTransaction(id, localCode);
    setTransactions(getStoredTransactions(localCode));

    if (tx) {
      await deleteTransactionFromFirestore(tx);
    }
  };

  // Products & Optional Stock Handlers
  const handleSaveProduct = async (product: Product) => {
    const tagged: Product = {
      ...product,
      localId: localCode,
      updatedAt: new Date().toISOString(),
    };
    const current = getStoredProducts(localCode);
    const exists = current.some((p) => p.id === tagged.id);
    const next = exists
      ? current.map((p) => (p.id === tagged.id ? tagged : p))
      : [tagged, ...current];
    saveStoredProducts(next, localCode);
    setProducts(next);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOfflineItem('product', { ...tagged } as unknown as Record<string, unknown>, localCode);
      return;
    }

    const ok = await saveProductToFirestore(tagged, localCode);
    if (!ok) {
      enqueueOfflineItem('product', { ...tagged } as unknown as Record<string, unknown>, localCode);
    }
  };

  const handleAdjustProductStock = async (productId: string, delta: number) => {
    const current = getStoredProducts(localCode);
    const next = current.map((p) =>
      p.id === productId
        ? {
            ...p,
            stock: Math.max(0, (Number(p.stock) || 0) + delta),
            updatedAt: new Date().toISOString(),
          }
        : p
    );
    saveStoredProducts(next, localCode);
    setProducts(next);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOfflineItem('product_stock_delta', { productId, delta }, localCode);
      return;
    }

    const ok = await adjustProductStockInFirestore(productId, delta);
    if (!ok) {
      enqueueOfflineItem('product_stock_delta', { productId, delta }, localCode);
    }
  };

  const handleDeleteProduct = async (productId: string) => {
    const next = getStoredProducts(localCode).filter((p) => p.id !== productId);
    saveStoredProducts(next, localCode);
    setProducts(next);
    await deleteProductFromFirestore(productId);
  };

  // Shift Closing + Automatic Daily Local Backup
  const handleCloseShift = async (summary: {
    fecha: string;
    totalIngresos: number;
    totalEgresos: number;
    balanceNeto: number;
    efectivoIngresos: number;
    efectivoEgresosCaja: number;
    efectivoEsperado: number;
    movimientosCount: number;
    notas?: string;
  }) => {
    const nowIso = new Date().toISOString();
    const newShift: ShiftRecord = {
      id: `shift_${localCode}_${Date.now()}`,
      localId: localCode,
      fecha: summary.fecha,
      closedAt: nowIso,
      closedById: currentUser?.id || 'admin',
      closedByName: currentUser?.name || 'Admin',
      totalIngresos: summary.totalIngresos,
      totalEgresos: summary.totalEgresos,
      balanceNeto: summary.balanceNeto,
      efectivoIngresos: summary.efectivoIngresos,
      efectivoEgresosCaja: summary.efectivoEgresosCaja,
      efectivoEsperado: summary.efectivoEsperado,
      movimientosCount: summary.movimientosCount,
      notas: summary.notas,
      createdAt: nowIso,
    };

    const nextShifts = [newShift, ...getStoredShifts(localCode)];
    saveStoredShifts(nextShifts, localCode);
    setShifts(nextShifts);

    // Save automatic daily local backup (7-day retention)
    const backupPayload = buildBackupPayload({
      local: activeLocal,
      transactions,
      serviceOrders,
      products,
      shifts: nextShifts,
      users,
    });
    saveDailyAutoBackup(backupPayload);

    if (typeof navigator !== 'undefined' && !navigator.onLine) {
      enqueueOfflineItem('shift', { ...newShift } as unknown as Record<string, unknown>, localCode);
      return;
    }

    const ok = await saveShiftToFirestore(newShift, localCode);
    if (!ok) {
      enqueueOfflineItem('shift', { ...newShift } as unknown as Record<string, unknown>, localCode);
    }
  };

  // Safe Tenant-Scoped Backup Restore (never deletes existing Firestore records)
  const handleRestoreBackup = async (payload: BackupPayload, mode: 'merge' | 'replace') => {
    const curTxs = mode === 'merge' ? getStoredTransactions(localCode) : [];
    const curOrders = mode === 'merge' ? getStoredServiceOrders(localCode) : [];
    const curProducts = mode === 'merge' ? getStoredProducts(localCode) : [];
    const curShifts = mode === 'merge' ? getStoredShifts(localCode) : [];

    const incomingTxs = payload.data?.transactions || [];
    const incomingOrders = payload.data?.serviceOrders || [];
    const incomingProducts = payload.data?.products || [];
    const incomingShifts = payload.data?.shifts || [];

    const txMap = new Map<string, Transaction>();
    for (const tx of curTxs) txMap.set(tx.id || tx.code, tx);
    for (const tx of incomingTxs) {
      const tagged = { ...tx, localId: localCode };
      const key = tagged.id || tagged.code;
      if (!txMap.has(key) || mode === 'replace') {
        txMap.set(key, tagged);
      }
    }
    const nextTxs = Array.from(txMap.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );

    const ordMap = new Map<string, ServiceOrder>();
    for (const ord of curOrders) ordMap.set(ord.id || ord.code, ord);
    for (const ord of incomingOrders) {
      const tagged = { ...ord, localId: localCode };
      const key = tagged.id || tagged.code;
      if (!ordMap.has(key) || mode === 'replace') {
        ordMap.set(key, tagged);
      }
    }
    const nextOrders = Array.from(ordMap.values()).sort((a, b) =>
      (b.createdAt || '').localeCompare(a.createdAt || '')
    );

    const prodMap = new Map<string, Product>();
    for (const p of curProducts) prodMap.set(p.id, p);
    for (const p of incomingProducts) {
      const tagged = { ...p, localId: localCode };
      if (!prodMap.has(tagged.id) || mode === 'replace') {
        prodMap.set(tagged.id, tagged);
      }
    }
    const nextProducts = Array.from(prodMap.values());

    const shiftMap = new Map<string, ShiftRecord>();
    for (const s of curShifts) shiftMap.set(s.id, s);
    for (const s of incomingShifts) {
      const tagged = { ...s, localId: localCode };
      if (!shiftMap.has(tagged.id) || mode === 'replace') {
        shiftMap.set(tagged.id, tagged);
      }
    }
    const nextShifts = Array.from(shiftMap.values()).sort((a, b) =>
      (b.closedAt || '').localeCompare(a.closedAt || '')
    );

    saveStoredTransactions(nextTxs, localCode);
    setTransactions(nextTxs);
    saveStoredServiceOrders(nextOrders, localCode);
    setServiceOrders(nextOrders);
    saveStoredProducts(nextProducts, localCode);
    setProducts(nextProducts);
    saveStoredShifts(nextShifts, localCode);
    setShifts(nextShifts);

    // Sync restored items up to Firestore non-destructively (scoped to current localCode)
    for (const tx of incomingTxs) {
      await saveTransactionToFirestore({ ...tx, localId: localCode }, localCode);
    }
    for (const ord of incomingOrders) {
      await saveServiceOrderToFirestore({ ...ord, localId: localCode }, localCode);
    }
    for (const p of incomingProducts) {
      await saveProductToFirestore({ ...p, localId: localCode }, localCode);
    }
    for (const s of incomingShifts) {
      await saveShiftToFirestore({ ...s, localId: localCode }, localCode);
    }
  };

  // Service Orders Handlers
  const handleSaveServiceOrder = async (
    data: Omit<ServiceOrder, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt'>
  ): Promise<ServiceOrder> => {
    const newOrder = addServiceOrder({ ...data, localId: localCode }, localCode);
    setServiceOrders(getStoredServiceOrders(localCode));
    await saveServiceOrderToFirestore(newOrder, localCode);
    return newOrder;
  };

  const handleUpdateServiceOrder = async (order: ServiceOrder) => {
    const tagged = { ...order, localId: localCode };
    updateServiceOrder(tagged, localCode);
    setServiceOrders(getStoredServiceOrders(localCode));
    await saveServiceOrderToFirestore(tagged, localCode);
  };

  const handleDeleteServiceOrder = async (idOrCode: string) => {
    const target = serviceOrders.find((o) => o.id === idOrCode || o.code === idOrCode);
    deleteServiceOrder(idOrCode, localCode);
    setServiceOrders(getStoredServiceOrders(localCode));
    if (target) {
      await deleteServiceOrderFromFirestore(target);
    }
  };

  const handleSaveUser = async (user: User) => {
    const tagged: User = { ...user, localId: localCode };
    const currentList = getStoredUsers(localCode);
    const exists = currentList.some((u) => u.id === tagged.id);
    const nextList = exists
      ? currentList.map((u) => (u.id === tagged.id ? tagged : u))
      : [...currentList, tagged];
    saveStoredUsers(nextList, localCode);
    setUsers(nextList);
    await saveUserToFirestore(tagged, localCode);
  };

  const handleDeleteUser = async (userId: string) => {
    const currentList = getStoredUsers(localCode).filter((u) => u.id !== userId);
    saveStoredUsers(currentList, localCode);
    setUsers(currentList);
    await deleteUserFromFirestore(userId);
  };

  const handleSyncAll = async (): Promise<string> => {
    await flushOfflineQueueForLocal(localCode).catch(() => {});
    const localNow = getStoredTransactions(localCode);
    for (const tx of localNow) {
      await saveTransactionToFirestore(tx, localCode);
    }
    const [firestoreTxs, firestoreProds] = await Promise.all([
      fetchTransactionsFromFirestore(localCode),
      fetchProductsFromFirestore(localCode),
    ]);
    setTransactions(firestoreTxs);
    saveStoredTransactions(firestoreTxs, localCode);
    if (firestoreProds.length > 0) {
      setProducts(firestoreProds);
      saveStoredProducts(firestoreProds, localCode);
    }
    return `¡Local ${localCode} actualizado! ${firestoreTxs.length} mov. · ${firestoreProds.length} prod.`;
  };

  const handleOpenCustomerProfile = (customerName: string) => {
    setSelectedCustomerForHistory(customerName);
    setAdminTab('clientes');
  };

  const effectiveLicenseStatus =
    localCode === 'COMPUFAST' ? 'activo' : activeLocal.licenseStatus || 'activo';
  const isLicenseLocked =
    Boolean(currentUser) &&
    localCode !== 'COMPUFAST' &&
    (effectiveLicenseStatus === 'pendiente' || effectiveLicenseStatus === 'suspendido');
  const isCompufastAdmin =
    Boolean(currentUser) && localCode === 'COMPUFAST' && currentUser?.role === 'admin';
  const canRegisterExpense =
    currentUser?.role === 'admin' ||
    Boolean(currentUser?.puedeRegistrarEgresos) ||
    Boolean(activeLocal.allowTechMinorExpenses);

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100 flex items-center justify-center font-sans antialiased selection:bg-sky-500 selection:text-white">
      <div className="w-full h-screen sm:h-[94vh] max-w-[440px] flex flex-col bg-slate-950 sm:rounded-[36px] sm:border-[8px] sm:border-slate-800 sm:shadow-[0_25px_60px_-15px_rgba(0,0,0,0.9)] sm:ring-1 sm:ring-slate-700/60 overflow-hidden">
        {!currentUser ? (
          /* Login Screen with Private Local Code Support */
          <LoginScreen
            users={users}
            activeLocal={activeLocal}
            appBrandName={appBrandName}
            onUpdateAppBrandName={handleUpdateAppBrandName}
            onLogin={handleLogin}
            onLoginWithCredentials={handleLoginWithCredentials}
            onConnectLocalByCode={handleConnectLocalByCode}
            onCreateNewLocal={handleCreateNewLocal}
            onVerifyRecoveryWithGoogle={handleVerifyRecoveryWithGoogle}
            onRequestRecoveryCode={handleRequestRecoveryCode}
            onResetPasswordWithCode={handleResetPasswordWithCode}
            onOpenSuperAdmin={() => setIsSuperAdminOpen(true)}
          />
        ) : isLicenseLocked ? (
          /* Commercial License Lockout Screen while Pending or Suspended */
          <PendingActivationScreen
            activeLocal={activeLocal}
            currentUser={currentUser}
            appBrandName={appBrandName}
            supportWhatsapp={supportWhatsapp}
            onActivateWithCode={handleActivateWithCode}
            onRefreshStatus={handleRefreshLicenseStatus}
            onLogout={handleLogout}
          />
        ) : (
          /* Authenticated & Active Screen */
          <>
            {/* Mobile Header */}
            <Header
              currentUser={currentUser}
              activeLocal={activeLocal}
              onLogout={handleLogout}
              onOpenSuperAdmin={
                isCompufastAdmin ? () => setIsSuperAdminOpen(true) : undefined
              }
              isOnline={isOnline}
              currency={currency}
            />

            {/* Active View Container */}
            <main className="flex-1 overflow-hidden relative flex flex-col">
              {adminTab === 'registro' && (
                <VoiceRecorder
                  currentUser={currentUser}
                  currency={currency}
                  products={products}
                  canRegisterExpense={canRegisterExpense}
                  isOnline={isOnline}
                  pendingQuickProduct={pendingQuickProduct}
                  onClearPendingQuickProduct={() => setPendingQuickProduct(null)}
                  onSaveTransaction={handleSaveTransaction}
                  onOpenManualModal={(defaultType = 'ingreso') => {
                    setManualModalDefaultType(defaultType);
                    setIsManualModalOpen(true);
                  }}
                  onOpenServiceOrderModal={() => setIsServiceOrderModalOpen(true)}
                />
              )}

              {adminTab === 'productos' && (
                <ProductsManager
                  products={products}
                  transactions={transactions}
                  currency={currency}
                  localCode={localCode}
                  defaultStockThreshold={activeLocal.stockUmbralDefault ?? 3}
                  readOnly={false}
                  onSaveProduct={handleSaveProduct}
                  onAdjustStock={handleAdjustProductStock}
                  onDeleteProduct={handleDeleteProduct}
                  onSellProductQuick={(product) => {
                    setPendingQuickProduct(product);
                    setAdminTab('registro');
                  }}
                />
              )}

              {adminTab === 'cuentas' && currentUser.role === 'admin' && (
                <AdminDashboard
                  transactions={transactions}
                  users={users}
                  currency={currency}
                  storeName={activeLocal.name}
                  shifts={shifts}
                  onCloseShift={handleCloseShift}
                  onNavigateToHistory={() => setAdminTab('historial')}
                />
              )}

              {adminTab === 'historial' && (
                <AdminHistory
                  transactions={transactions}
                  users={users}
                  currency={currency}
                  storeName={activeLocal.name}
                  readOnly={currentUser.role === 'tecnico'}
                  onUpdateTransaction={handleUpdateTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  onSyncAll={handleSyncAll}
                  onSelectCustomer={handleOpenCustomerProfile}
                />
              )}

              {adminTab === 'clientes' && (
                <CustomerHistory
                  transactions={transactions}
                  serviceOrders={serviceOrders}
                  currency={currency}
                  storeName={activeLocal.name}
                  activeLocal={activeLocal}
                  customOrderText={activeLocal.customOrderText}
                  readOnly={currentUser.role === 'tecnico'}
                  initialCustomer={selectedCustomerForHistory}
                  onClearInitialCustomer={() => setSelectedCustomerForHistory(null)}
                  onUpdateOrder={handleUpdateServiceOrder}
                  onDeleteOrder={handleDeleteServiceOrder}
                  onUpdateTransaction={handleUpdateTransaction}
                  onDeleteTransaction={handleDeleteTransaction}
                  onOpenNewOrderModal={() => setIsServiceOrderModalOpen(true)}
                />
              )}

              {adminTab === 'equipo' && currentUser.role === 'admin' && (
                <AdminUserManager
                  users={users}
                  currentUser={currentUser}
                  activeLocal={activeLocal}
                  appBrandName={appBrandName}
                  transactions={transactions}
                  serviceOrders={serviceOrders}
                  products={products}
                  shifts={shifts}
                  onSaveUser={handleSaveUser}
                  onDeleteUser={handleDeleteUser}
                  onUpdateLocalName={handleUpdateLocalName}
                  onUpdateLocalSettings={handleUpdateLocalSettings}
                  onUpdateAppBrandName={handleUpdateAppBrandName}
                  onUpdateCustomOrderText={handleUpdateCustomOrderText}
                  onRestoreBackup={handleRestoreBackup}
                  onOpenSuperAdmin={
                    isCompufastAdmin ? () => setIsSuperAdminOpen(true) : undefined
                  }
                />
              )}
            </main>

            {/* Bottom Navigation Bar (6 tabs for Admin, 4 tabs for Caja/Técnico) */}
            <nav className="bg-slate-900 border-t border-slate-800 px-1 py-1.5 shrink-0">
              <div
                className={`grid gap-0.5 ${
                  currentUser.role === 'admin' ? 'grid-cols-6' : 'grid-cols-4'
                }`}
              >
                <button
                  onClick={() => setAdminTab('registro')}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                    adminTab === 'registro'
                      ? 'text-sky-400 bg-sky-950/60 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Mic className="w-4 h-4 mb-0.5" />
                  <span className="text-[9px] leading-tight">Caja</span>
                </button>

                <button
                  onClick={() => setAdminTab('productos')}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                    adminTab === 'productos'
                      ? 'text-sky-400 bg-sky-950/60 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <Package className="w-4 h-4 mb-0.5" />
                  <span className="text-[9px] leading-tight">Productos</span>
                </button>

                {currentUser.role === 'admin' && (
                  <button
                    onClick={() => setAdminTab('cuentas')}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'cuentas'
                        ? 'text-sky-400 bg-sky-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <BarChart3 className="w-4 h-4 mb-0.5" />
                    <span className="text-[9px] leading-tight">Cuentas</span>
                  </button>
                )}

                <button
                  onClick={() => setAdminTab('historial')}
                  className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                    adminTab === 'historial'
                      ? 'text-sky-400 bg-sky-950/60 font-bold'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ListFilter className="w-4 h-4 mb-0.5" />
                  <span className="text-[9px] leading-tight">Historial</span>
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
                  <span className="text-[9px] leading-tight">Clientes</span>
                </button>

                {currentUser.role === 'admin' && (
                  <button
                    onClick={() => setAdminTab('equipo')}
                    className={`flex flex-col items-center justify-center py-1.5 rounded-xl transition-all cursor-pointer ${
                      adminTab === 'equipo'
                        ? 'text-sky-400 bg-sky-950/60 font-bold'
                        : 'text-slate-400 hover:text-slate-200'
                    }`}
                  >
                    <ShieldCheck className="w-4 h-4 mb-0.5" />
                    <span className="text-[9px] leading-tight">Mi Tienda</span>
                  </button>
                )}
              </div>
            </nav>
          </>
        )}

        {/* Quick Manual Entry Modal */}
        {currentUser && !isLicenseLocked && (
          <QuickManualModal
            currentUser={currentUser}
            currency={currency}
            isOpen={isManualModalOpen}
            defaultType={manualModalDefaultType}
            canRegisterExpense={canRegisterExpense}
            onClose={() => setIsManualModalOpen(false)}
            onSave={handleSaveTransaction}
          />
        )}

        {/* Service Order Intake + PDF Modal */}
        {currentUser && !isLicenseLocked && (
          <ServiceOrderModal
            isOpen={isServiceOrderModalOpen}
            onClose={() => setIsServiceOrderModalOpen(false)}
            currentUser={currentUser}
            currency={currency}
            storeName={activeLocal.name}
            activeLocal={activeLocal}
            customOrderText={activeLocal.customOrderText}
            onUpdateCustomOrderText={handleUpdateCustomOrderText}
            allTransactions={transactions}
            allOrders={serviceOrders}
            onSaveOrder={handleSaveServiceOrder}
            onUpdateOrder={handleUpdateServiceOrder}
          />
        )}

        {/* Success Receipt & Optional Customer Capture Modal */}
        {!isLicenseLocked && (
          <SuccessReceiptModal
            transaction={lastSavedTx}
            allTransactions={transactions}
            currency={currency}
            onClose={() => setLastSavedTx(null)}
            onUpdateCustomer={handleUpdateTransaction}
            isTechnician={currentUser?.role === 'tecnico'}
          />
        )}

        {/* Super-Admin License Management Panel */}
        {isSuperAdminOpen && (
          <SuperAdminPanel
            appBrandName={appBrandName}
            preAuthorizedEmail={isCompufastAdmin ? SUPER_ADMIN_EMAIL : null}
            onClose={() => setIsSuperAdminOpen(false)}
          />
        )}
      </div>
    </div>
  );
}
