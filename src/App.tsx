import React, { useState, useEffect } from 'react';
import {
  User,
  Transaction,
  ServiceOrder,
  StoreLocal,
  AdminViewTab,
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
} from './utils/firestoreService';
import { pickGoogleAccountWithPopup, getApiUrl } from './firebase';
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
import { SuccessReceiptModal } from './components/SuccessReceiptModal';
import {
  Mic,
  BarChart3,
  ListFilter,
  Users,
  ShieldCheck,
} from 'lucide-react';

export default function App() {
  const [activeLocal, setActiveLocalState] = useState<StoreLocal>(() => getActiveLocal());
  const [appBrandName, setAppBrandNameState] = useState<string>(() => getAppBrandName());
  const [currentUser, setCurrentUserLocal] = useState<User | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [transactions, setTransactions] = useState<Transaction[]>([]);
  const [serviceOrders, setServiceOrders] = useState<ServiceOrder[]>([]);
  const [currency, setCurrencyState] = useState<string>('S/');

  // View state
  const [adminTab, setAdminTab] = useState<AdminViewTab>('registro');
  const [selectedCustomerForHistory, setSelectedCustomerForHistory] = useState<string | null>(null);
  const [isManualModalOpen, setIsManualModalOpen] = useState(false);
  const [isServiceOrderModalOpen, setIsServiceOrderModalOpen] = useState(false);
  const [lastSavedTx, setLastSavedTx] = useState<Transaction | null>(null);
  const [isOnline, setIsOnline] = useState(true);
  const [supportWhatsapp, setSupportWhatsapp] = useState('');
  const [welcomeEmailStatus, setWelcomeEmailStatus] = useState<
    'sending' | 'sent' | 'not_configured' | 'error' | null
  >(null);
  const [welcomeEmailError, setWelcomeEmailError] = useState<string | null>(null);
  const [lastWelcomePayload, setLastWelcomePayload] = useState<{
    toEmail: string;
    storeName: string;
    storeCode: string;
    adminName: string;
    password: string;
    brandName: string;
  } | null>(null);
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

    if (typeof window !== 'undefined') {
      setIsOnline(navigator.onLine);
      const handleOnline = () => setIsOnline(true);
      const handleOffline = () => setIsOnline(false);
      window.addEventListener('online', handleOnline);
      window.addEventListener('offline', handleOffline);

      return () => {
        unsubLocal();
        unsubTransactions();
        unsubOrders();
        unsubUsers();
        window.removeEventListener('online', handleOnline);
        window.removeEventListener('offline', handleOffline);
      };
    }

    return () => {
      unsubLocal();
      unsubTransactions();
      unsubOrders();
      unsubUsers();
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
    const welcomePayload = {
      toEmail: cleanEmail,
      storeName: newLocal.name,
      storeCode: code,
      adminName: newAdmin.name,
      password: newAdmin.pin,
      brandName: appBrandName,
    };
    setLastWelcomePayload(welcomePayload);
    dispatchWelcomeEmail(welcomePayload);

    return { ok: true };
  };

  const dispatchWelcomeEmail = async (payload: {
    toEmail: string;
    storeName: string;
    storeCode: string;
    adminName: string;
    password: string;
    brandName: string;
  }) => {
    setWelcomeEmailStatus('sending');
    setWelcomeEmailError(null);
    try {
      const res = await fetch(getApiUrl('/api/email/welcome'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const contentType = res.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        setWelcomeEmailStatus('error');
        setWelcomeEmailError(
          res.status === 404
            ? 'El servidor público aún no está publicado en AI Studio (Error 404). Publica/comparte la app para enviar correos desde la APK.'
            : `El servidor devolvió una respuesta inválida (HTTP ${res.status}).`
        );
        return;
      }
      const json = await res.json();
      if (json?.sent) {
        setWelcomeEmailStatus('sent');
      } else if (json?.reason === 'smtp_not_configured') {
        setWelcomeEmailStatus('not_configured');
        setWelcomeEmailError(
          'Falta configurar SMTP_USER y SMTP_APP_PASSWORD en los Secrets del servidor.'
        );
      } else {
        setWelcomeEmailStatus('error');
        setWelcomeEmailError(json?.error || 'No se pudo enviar el correo desde Gmail.');
      }
    } catch {
      setWelcomeEmailStatus('error');
      setWelcomeEmailError(
        'Error de conexión con el servidor de correos. Verifica internet o que la app esté publicada.'
      );
    }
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

    const storeUsers = await fetchUsersFromFirestore(code);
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

    const storeUsers = await fetchUsersFromFirestore(code);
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
      code
    );

    try {
      const resp = await fetch(getApiUrl('/api/email/recovery'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toEmail: cleanEmail,
          storeCode: code,
          username: matchedUser.name,
          recoveryCode,
          brandName: appBrandName,
        }),
      });
      const contentType = resp.headers.get('content-type') || '';
      if (!contentType.includes('application/json')) {
        return {
          ok: false,
          message:
            resp.status === 404
              ? 'El servidor público aún no está publicado (Error 404). Toca "Verificar con mi Google del celular" arriba.'
              : 'El servidor de correo no respondió correctamente.',
        };
      }
      const json = await resp.json();
      if (json.sent) {
        return { ok: true, emailSent: true };
      }
      if (json.reason === 'smtp_not_configured') {
        return {
          ok: false,
          emailSent: false,
          message:
            'El envío por correo aún no está activado en el servidor. Toca "Verificar con mi Google del celular" arriba.',
        };
      }
      return { ok: false, message: json.error || 'No se pudo enviar el correo.' };
    } catch {
      return { ok: false, message: 'Error de conexión al enviar correo.' };
    }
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

    const storeUsers = await fetchUsersFromFirestore(code);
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

    await saveUserToFirestore(updatedUser, code);
    const nextUsers = storeUsers.map((u) => (u.id === updatedUser.id ? updatedUser : u));
    saveStoredUsers(nextUsers, code);
    if (code === localCode) {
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

    // 1. Verify store local in cloud or offline cache
    let targetLocal = await fetchLocalByCodeFromFirestore(code);
    if (!targetLocal) {
      const cachedUsers = getStoredUsers(code);
      if (cachedUsers.length === 0) {
        return {
          ok: false,
          message: `El Código de Tienda "${code}" no existe. Regístralo en "Registrar Tienda".`,
        };
      }
      targetLocal = {
        id: code,
        code,
        name: code === 'COMPUFAST' ? 'Compufast' : `Tienda ${code}`,
        createdAt: new Date().toISOString(),
      };
    }

    // 2. Load users for that store code (cloud first, fallback to offline cache)
    let storeUsers = await fetchUsersFromFirestore(code);
    if (storeUsers.length > 0) {
      saveStoredUsers(storeUsers, code);
    } else {
      storeUsers = getStoredUsers(code);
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
        message: `El usuario "${data.username}" no existe en la tienda "${code}".`,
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
      localId: code,
    };
    setCurrentUser(userWithLocal);
    setCurrentUserLocal(userWithLocal);
    setAdminTab('registro');

    fetchTransactionsFromFirestore(code).then((firestoreTxs) => {
      setTransactions(firestoreTxs);
      saveStoredTransactions(firestoreTxs, code);
    });
    fetchServiceOrdersFromFirestore(code).then((firestoreOrders) => {
      setServiceOrders(firestoreOrders);
      saveStoredServiceOrders(firestoreOrders, code);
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

    await saveTransactionToFirestore(newTx, localCode);
  };

  const handleUpdateTransaction = async (tx: Transaction) => {
    const tagged = { ...tx, localId: localCode };
    updateTransaction(tagged, localCode);
    setTransactions(getStoredTransactions(localCode));

    await saveTransactionToFirestore(tagged, localCode);
  };

  const handleDeleteTransaction = async (id: string) => {
    const tx = transactions.find((t) => t.id === id || t.code === id);
    deleteTransaction(id, localCode);
    setTransactions(getStoredTransactions(localCode));

    if (tx) {
      await deleteTransactionFromFirestore(tx);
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
    const localNow = getStoredTransactions(localCode);
    for (const tx of localNow) {
      await saveTransactionToFirestore(tx, localCode);
    }
    const firestoreTxs = await fetchTransactionsFromFirestore(localCode);
    setTransactions(firestoreTxs);
    saveStoredTransactions(firestoreTxs, localCode);
    return `¡Local ${localCode} actualizado! ${firestoreTxs.length} registro(s).`;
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
            welcomeEmailStatus={welcomeEmailStatus}
            welcomeEmailError={welcomeEmailError}
            onResendWelcomeEmail={
              lastWelcomePayload
                ? () => dispatchWelcomeEmail(lastWelcomePayload)
                : undefined
            }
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
                  onSaveTransaction={handleSaveTransaction}
                  onOpenManualModal={() => setIsManualModalOpen(true)}
                  onOpenServiceOrderModal={() => setIsServiceOrderModalOpen(true)}
                />
              )}

              {adminTab === 'cuentas' && currentUser.role === 'admin' && (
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
                  onSaveUser={handleSaveUser}
                  onDeleteUser={handleDeleteUser}
                  onUpdateLocalName={handleUpdateLocalName}
                  onUpdateAppBrandName={handleUpdateAppBrandName}
                  onUpdateCustomOrderText={handleUpdateCustomOrderText}
                  onOpenSuperAdmin={
                    isCompufastAdmin ? () => setIsSuperAdminOpen(true) : undefined
                  }
                />
              )}
            </main>

            {/* Bottom Navigation Bar (5 tabs for Admin, 3 tabs for Technician) */}
            <nav className="bg-slate-900 border-t border-slate-800 px-1.5 py-1.5 shrink-0">
              <div
                className={`grid gap-1 ${
                  currentUser.role === 'admin' ? 'grid-cols-5' : 'grid-cols-3'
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
                  <span className="text-[10px] leading-tight">Registrar</span>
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
                    <span className="text-[10px] leading-tight">Cuentas</span>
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
                    <span className="text-[10px] leading-tight">Personal</span>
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
