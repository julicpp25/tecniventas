import React, { useState, useEffect } from 'react';
import { User, StoreLocal } from '../types';
import { normalizeLocalCode } from '../utils/storage';
import { pickGoogleAccountWithPopup, isNativeAndroidApp } from '../firebase';
import {
  Wrench,
  Store,
  PlusCircle,
  KeyRound,
  UserCheck,
  Edit2,
  Check,
  X,
  Smartphone,
  Tv,
  Laptop,
  Printer,
  LogIn,
  Mail,
  Phone,
  Eye,
  EyeOff,
  HelpCircle,
  Sparkles,
  CheckCircle2,
} from 'lucide-react';
import { triggerHaptic } from '../utils/audioFeedback';

interface LoginScreenProps {
  users: User[];
  activeLocal: StoreLocal;
  appBrandName: string;
  onUpdateAppBrandName: (newBrand: string) => void;
  onLogin: (user: User) => void;
  onLoginWithCredentials: (data: {
    storeCode: string;
    username: string;
    pin: string;
  }) => Promise<{ ok: boolean; message?: string }>;
  onConnectLocalByCode: (code: string) => Promise<{ ok: boolean; message?: string }>;
  onCreateNewLocal: (data: {
    code: string;
    name: string;
    adminName: string;
    adminPin: string;
    ownerEmail: string;
    ownerWhatsapp: string;
  }) => Promise<{ ok: boolean; message?: string }>;
  onVerifyRecoveryWithGoogle: (data: {
    storeCode: string;
    username: string;
  }) => Promise<{ ok: boolean; message?: string; matchedEmail?: string }>;
  onRequestRecoveryCode: (data: {
    storeCode: string;
    username: string;
    email: string;
  }) => Promise<{ ok: boolean; message?: string; emailSent?: boolean }>;
  onResetPasswordWithCode: (data: {
    storeCode: string;
    username: string;
    recoveryCode?: string;
    verifiedByGoogle?: boolean;
    newPassword: string;
  }) => Promise<{ ok: boolean; message?: string }>;
  onOpenSuperAdmin: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  appBrandName,
  onUpdateAppBrandName,
  onLoginWithCredentials,
  onCreateNewLocal,
  onVerifyRecoveryWithGoogle,
  onRequestRecoveryCode,
  onResetPasswordWithCode,
  onOpenSuperAdmin,
}) => {
  // Primary Mode: 'login' ("Tengo una cuenta") or 'register' ("Registrar Tienda")
  const [mode, setMode] = useState<'login' | 'register'>('login');

  // Editable Welcome Screen Brand Title
  const [isEditingBrand, setIsEditingBrand] = useState(false);
  const [brandInput, setBrandInput] = useState(appBrandName);

  // Login Form ("Tengo una cuenta") - 100% BLANK by default so no store or user data is exposed
  const [storeCode, setStoreCode] = useState('');
  const [usernameInput, setUsernameInput] = useState('');
  const [pinInput, setPinInput] = useState('');
  const [showLoginPin, setShowLoginPin] = useState(false);
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);
  const [loginSuccessMsg, setLoginSuccessMsg] = useState<string | null>(null);

  // Register Form ("Registrar Nueva Tienda / Taller") - 100% BLANK
  const [newLocalCode, setNewLocalCode] = useState('');
  const [newLocalName, setNewLocalName] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [showRegPin, setShowRegPin] = useState(false);
  const [ownerEmail, setOwnerEmail] = useState('');
  const [ownerWhatsapp, setOwnerWhatsapp] = useState('');
  const [pickingGoogleEmail, setPickingGoogleEmail] = useState(false);
  const [registerLoading, setRegisterLoading] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  // Password / PIN Recovery Modal
  const [isRecoveryOpen, setIsRecoveryOpen] = useState(false);
  const [recStoreCode, setRecStoreCode] = useState('');
  const [recUsername, setRecUsername] = useState('');
  const [recEmail, setRecEmail] = useState('');
  const [recCode, setRecCode] = useState('');
  const [recNewPassword, setRecNewPassword] = useState('');
  const [showRecPass, setShowRecPass] = useState(false);
  const [recStage, setRecStage] = useState<'identify' | 'code_sent' | 'google_verified'>('identify');
  const [recLoading, setRecLoading] = useState(false);
  const [recError, setRecError] = useState<string | null>(null);
  const [recNotice, setRecNotice] = useState<string | null>(null);
  const [secretTapCount, setSecretTapCount] = useState(0);

  useEffect(() => {
    setBrandInput(appBrandName);
  }, [appBrandName]);

  useEffect(() => {
    if (secretTapCount === 0) return;
    const timer = setTimeout(() => setSecretTapCount(0), 2500);
    return () => clearTimeout(timer);
  }, [secretTapCount]);

  const handleSecretHeaderTap = () => {
    const next = secretTapCount + 1;
    if (next >= 5) {
      setSecretTapCount(0);
      triggerHaptic(50);
      onOpenSuperAdmin();
    } else {
      setSecretTapCount(next);
    }
  };

  const handleSaveBrand = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = brandInput.trim() || 'TecniControl 360';
    onUpdateAppBrandName(cleaned);
    setIsEditingBrand(false);
    triggerHaptic(30);
  };

  const isNativeApp = isNativeAndroidApp();

  const handlePickGoogleEmail = async () => {
    setPickingGoogleEmail(true);
    setRegisterError(null);
    triggerHaptic(25);
    try {
      const account = await pickGoogleAccountWithPopup();
      setOwnerEmail(account.email);
      if (!newAdminName.trim() && account.displayName) {
        setNewAdminName(account.displayName);
      }
      triggerHaptic(45);
    } catch (err: any) {
      setRegisterError(
        err?.message ||
          'Toca la casilla de correo para elegir tu Gmail desde el teclado o escríbelo.'
      );
    } finally {
      setPickingGoogleEmail(false);
    }
  };

  const handleDirectLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedStore = normalizeLocalCode(storeCode);
    const cleanedUser = usernameInput.trim();
    const cleanedPin = pinInput.trim();

    if (!storeCode.trim() || cleanedStore.length < 2) {
      setLoginError('Ingresa el Código de tu Tienda o Local');
      return;
    }
    if (!cleanedUser) {
      setLoginError('Ingresa tu Usuario');
      return;
    }
    if (cleanedPin.length < 4) {
      setLoginError('Ingresa tu Clave o PIN (mínimo 4 caracteres)');
      return;
    }

    setLoginLoading(true);
    setLoginError(null);
    setLoginSuccessMsg(null);
    triggerHaptic(35);

    const res = await onLoginWithCredentials({
      storeCode: cleanedStore,
      username: cleanedUser,
      pin: cleanedPin,
    });

    setLoginLoading(false);
    if (!res.ok) {
      triggerHaptic(80);
      setLoginError(res.message || 'Datos incorrectos. Verifica Código de Tienda, Usuario y Clave.');
    }
  };

  const handleRegisterNewLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = normalizeLocalCode(newLocalCode);
    const cleanedName = newLocalName.trim();
    const cleanedAdmin = newAdminName.trim();
    const cleanedPin = newAdminPin.trim();
    const cleanedEmail = ownerEmail.trim().toLowerCase();
    const cleanedWa = ownerWhatsapp.trim();

    if (!newLocalCode.trim() || cleanedCode.length < 3) {
      setRegisterError('El Código de Tienda debe tener al menos 3 letras o números');
      return;
    }
    if (!cleanedName) {
      setRegisterError('Ingresa el nombre comercial de tu tienda o taller');
      return;
    }
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setRegisterError('Elige tu correo de Google del celular o escribe un correo válido');
      return;
    }
    if (!cleanedAdmin) {
      setRegisterError('Ingresa tu usuario o nombre de Administrador');
      return;
    }
    if (cleanedPin.length < 6 || cleanedPin.length > 32) {
      setRegisterError('Crea una contraseña segura de al menos 6 caracteres');
      return;
    }

    setRegisterLoading(true);
    setRegisterError(null);
    triggerHaptic(40);

    const res = await onCreateNewLocal({
      code: cleanedCode,
      name: cleanedName,
      adminName: cleanedAdmin,
      adminPin: cleanedPin,
      ownerEmail: cleanedEmail,
      ownerWhatsapp: cleanedWa,
    });
    setRegisterLoading(false);

    if (!res.ok) {
      triggerHaptic(80);
      setRegisterError(res.message || 'No se pudo registrar la tienda');
    }
  };

  const openRecoveryModal = () => {
    triggerHaptic(25);
    setRecStoreCode(storeCode);
    setRecUsername(usernameInput);
    setRecEmail('');
    setRecCode('');
    setRecNewPassword('');
    setRecStage('identify');
    setRecError(null);
    setRecNotice(null);
    setIsRecoveryOpen(true);
  };

  const handleVerifyWithGoogle = async () => {
    const cleanedStore = normalizeLocalCode(recStoreCode);
    const cleanedUser = recUsername.trim();
    if (!recStoreCode.trim() || cleanedStore.length < 2 || !cleanedUser) {
      setRecError('Primero ingresa tu Código de Tienda y tu Usuario.');
      return;
    }

    setRecLoading(true);
    setRecError(null);
    setRecNotice(null);
    triggerHaptic(30);

    const res = await onVerifyRecoveryWithGoogle({
      storeCode: cleanedStore,
      username: cleanedUser,
    });

    setRecLoading(false);
    if (res.ok) {
      triggerHaptic(60);
      setRecStage('google_verified');
      setRecNotice(
        `¡Identidad verificada con Google (${res.matchedEmail})! Crea tu nueva clave abajo.`
      );
    } else {
      triggerHaptic(80);
      setRecError(res.message || 'No se pudo verificar con Google.');
    }
  };

  const handleSendRecoveryEmail = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedStore = normalizeLocalCode(recStoreCode);
    const cleanedUser = recUsername.trim();
    const cleanedEmail = recEmail.trim().toLowerCase();

    if (!recStoreCode.trim() || !cleanedUser) {
      setRecError('Ingresa tu Código de Tienda y tu Usuario.');
      return;
    }
    if (!cleanedEmail || !cleanedEmail.includes('@')) {
      setRecError('Ingresa tu correo registrado para recibir el código.');
      return;
    }

    setRecLoading(true);
    setRecError(null);
    setRecNotice(null);
    triggerHaptic(30);

    const res = await onRequestRecoveryCode({
      storeCode: cleanedStore,
      username: cleanedUser,
      email: cleanedEmail,
    });

    setRecLoading(false);
    if (res.ok) {
      triggerHaptic(55);
      setRecStage('code_sent');
      setRecNotice(`Enviamos un código de 6 dígitos a ${cleanedEmail}.`);
    } else {
      triggerHaptic(80);
      setRecError(res.message || 'No se pudo enviar el código de recuperación.');
    }
  };

  const handleConfirmPasswordReset = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedStore = normalizeLocalCode(recStoreCode);
    const cleanedUser = recUsername.trim();
    const cleanedNewPass = recNewPassword.trim();

    if (cleanedNewPass.length < 6 || cleanedNewPass.length > 32) {
      setRecError('La nueva contraseña debe tener al menos 6 caracteres.');
      return;
    }
    if (recStage === 'code_sent' && recCode.trim().length < 4) {
      setRecError('Ingresa el código de 6 dígitos recibido en tu correo.');
      return;
    }

    setRecLoading(true);
    setRecError(null);

    const res = await onResetPasswordWithCode({
      storeCode: cleanedStore,
      username: cleanedUser,
      recoveryCode: recStage === 'code_sent' ? recCode.trim() : undefined,
      verifiedByGoogle: recStage === 'google_verified',
      newPassword: cleanedNewPass,
    });

    setRecLoading(false);
    if (res.ok) {
      triggerHaptic(70);
      setIsRecoveryOpen(false);
      setStoreCode(cleanedStore);
      setUsernameInput(cleanedUser);
      setPinInput('');
      setLoginError(null);
      setLoginSuccessMsg('¡Clave restablecida! Ya puedes ingresar con tu nueva contraseña.');
    } else {
      triggerHaptic(80);
      setRecError(res.message || 'No se pudo cambiar la contraseña.');
    }
  };

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto w-full overflow-y-auto">
      {/* Top Multi-Business Branding Header */}
      <div className="pt-2 pb-2 text-center">
        <div
          onClick={handleSecretHeaderTap}
          className="inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-2xl bg-gradient-to-r from-sky-600/20 via-cyan-500/20 to-amber-500/20 border border-sky-500/30 mb-2 shadow-lg cursor-default select-none"
        >
          <Laptop className="w-4 h-4 text-sky-400" />
          <Printer className="w-4 h-4 text-cyan-400" />
          <Smartphone className="w-4 h-4 text-emerald-400" />
          <Tv className="w-4 h-4 text-amber-400" />
          <Wrench className="w-4 h-4 text-purple-400" />
        </div>

        {/* Editable Welcome Screen Title */}
        {isEditingBrand ? (
          <form
            onSubmit={handleSaveBrand}
            className="flex items-center justify-center gap-1.5 max-w-xs mx-auto my-1"
          >
            <input
              type="text"
              value={brandInput}
              onChange={(e) => setBrandInput(e.target.value)}
              placeholder="Nombre del sistema"
              autoFocus
              className="bg-slate-900 text-white text-sm font-bold px-2.5 py-1 rounded-xl border border-sky-500 focus:outline-none text-center w-48"
            />
            <button
              type="submit"
              className="p-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl cursor-pointer"
              title="Guardar título"
            >
              <Check className="w-3.5 h-3.5" />
            </button>
            <button
              type="button"
              onClick={() => {
                setBrandInput(appBrandName);
                setIsEditingBrand(false);
              }}
              className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl cursor-pointer"
              title="Cancelar"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </form>
        ) : (
          <div className="flex items-center justify-center gap-1.5">
            <h1 className="text-xl font-black tracking-tight text-white">
              {appBrandName || 'TecniControl 360'}
            </h1>
            <button
              type="button"
              onClick={() => {
                setBrandInput(appBrandName || 'TecniControl 360');
                setIsEditingBrand(true);
              }}
              className="p-1 text-slate-500 hover:text-sky-400 rounded-lg transition-colors cursor-pointer"
              title="Cambiar nombre de bienvenida"
            >
              <Edit2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <p className="text-[11px] text-slate-400 mt-0.5">
          Gestión Multinegocio: PC · Laptops · Impresoras · Celulares · TV · Ventas
        </p>

        {/* Top Switcher Tabs: "Tengo una cuenta" vs "Registrar Tienda" */}
        <div className="grid grid-cols-2 gap-1.5 p-1 mt-3 bg-slate-900 rounded-2xl border border-slate-800">
          <button
            type="button"
            onClick={() => {
              triggerHaptic(20);
              setMode('login');
              setLoginError(null);
            }}
            className={`py-2 px-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'login'
                ? 'bg-sky-600 text-white shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <LogIn className="w-3.5 h-3.5" />
            <span>Tengo una cuenta</span>
          </button>

          <button
            type="button"
            onClick={() => {
              triggerHaptic(20);
              setMode('register');
              setRegisterError(null);
            }}
            className={`py-2 px-2 text-xs font-bold rounded-xl transition-all cursor-pointer flex items-center justify-center gap-1.5 ${
              mode === 'register'
                ? 'bg-amber-500 text-slate-950 shadow-md'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            <PlusCircle className="w-3.5 h-3.5" />
            <span>Registrar Tienda</span>
          </button>
        </div>
      </div>

      {/* Main Content Card */}
      <div className="flex-1 flex flex-col justify-center my-auto py-2">
        {mode === 'login' ? (
          /* VIEW 1: TENGO UNA CUENTA (100% Blank & Private: Store Code + Username + Password/PIN) */
          <div className="bg-slate-900/95 border border-slate-800 rounded-3xl p-4 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-950 border border-sky-700/60 flex items-center justify-center text-sky-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">Iniciar Sesión</h2>
                <p className="text-[10px] text-slate-400">
                  Ingresa tu código de tienda, usuario y clave
                </p>
              </div>
            </div>

            {loginSuccessMsg && (
              <div className="bg-emerald-950/90 border border-emerald-700 text-emerald-200 text-xs py-2 px-3 rounded-xl flex items-center gap-2 font-semibold">
                <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                <span>{loginSuccessMsg}</span>
              </div>
            )}

            <form
              onSubmit={handleDirectLoginSubmit}
              autoComplete="off"
              className="flex flex-col gap-3"
            >
              {/* 1. Store Code (Blank) */}
              <div>
                <label className="text-[10px] font-bold text-amber-400 uppercase tracking-wider block mb-1">
                  1. Código de Tienda / Local
                </label>
                <div className="relative flex items-center">
                  <Store className="w-4 h-4 text-amber-400 absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={storeCode}
                    onChange={(e) => {
                      setStoreCode(e.target.value.toUpperCase());
                      setLoginError(null);
                    }}
                    placeholder="Escribe el código de tu tienda"
                    className="w-full bg-slate-950 text-amber-300 font-mono font-black uppercase text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* 2. User / Technician Name (Blank, no exposed user list) */}
              <div>
                <label className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block mb-1">
                  2. Usuario
                </label>
                <div className="relative flex items-center">
                  <UserCheck className="w-4 h-4 text-sky-400 absolute left-3 pointer-events-none" />
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={usernameInput}
                    onChange={(e) => {
                      setUsernameInput(e.target.value);
                      setLoginError(null);
                    }}
                    placeholder="Escribe tu usuario"
                    className="w-full bg-slate-950 text-white font-semibold text-xs pl-9 pr-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              {/* 3. Password or PIN (Blank) */}
              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider">
                    3. Contraseña o PIN
                  </label>
                  <button
                    type="button"
                    onClick={openRecoveryModal}
                    className="text-[10px] font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <HelpCircle className="w-3 h-3" />
                    <span>¿Olvidaste tu clave?</span>
                  </button>
                </div>
                <div className="relative flex items-center">
                  <KeyRound className="w-4 h-4 text-emerald-400 absolute left-3 pointer-events-none" />
                  <input
                    type={showLoginPin ? 'text' : 'password'}
                    maxLength={32}
                    required
                    autoComplete="new-password"
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value);
                      setLoginError(null);
                    }}
                    placeholder="Ingresa tu contraseña o PIN"
                    className="w-full bg-slate-950 text-amber-300 font-mono font-bold tracking-wider text-xs pl-9 pr-10 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowLoginPin(!showLoginPin)}
                    className="absolute right-2.5 text-slate-400 hover:text-white p-1 cursor-pointer"
                    title={showLoginPin ? 'Ocultar clave' : 'Ver clave'}
                  >
                    {showLoginPin ? (
                      <EyeOff className="w-4 h-4" />
                    ) : (
                      <Eye className="w-4 h-4" />
                    )}
                  </button>
                </div>
              </div>

              {loginError && (
                <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center font-semibold">
                  {loginError}
                </div>
              )}

              <button
                type="submit"
                disabled={loginLoading}
                className="w-full py-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-black text-xs uppercase tracking-wide rounded-xl shadow-lg shadow-sky-950/60 flex items-center justify-center gap-2 transition-colors cursor-pointer mt-0.5"
              >
                <LogIn className="w-4 h-4" />
                <span>{loginLoading ? 'Verificando...' : 'Ingresar'}</span>
              </button>
            </form>

            {/* Always visible link to Register a New Store */}
            <div className="pt-2 border-t border-slate-800/80 text-center">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(25);
                  setMode('register');
                  setRegisterError(null);
                }}
                className="text-xs font-bold text-amber-400 hover:text-amber-300 inline-flex items-center gap-1.5 cursor-pointer py-1"
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>¿Nuevo taller o tienda? Regístrate aquí</span>
              </button>
            </div>
          </div>
        ) : (
          /* VIEW 2: REGISTRAR NUEVA TIENDA / TALLER INDEPENDIENTE */
          <div className="bg-slate-900/95 border border-amber-800/50 rounded-3xl p-4 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
              <div className="w-8 h-8 rounded-xl bg-amber-950 border border-amber-700/60 flex items-center justify-center text-amber-400">
                <PlusCircle className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">
                  Registrar Nueva Tienda / Taller
                </h2>
                <p className="text-[10px] text-slate-400">
                  Recibirás tus datos en tu correo · Estado inicial: Pendiente
                </p>
              </div>
            </div>

            <form
              onSubmit={handleRegisterNewLocal}
              autoComplete="on"
              className="flex flex-col gap-2.5"
            >
              <div>
                <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                  1. Crea tu Código de Tienda (Sin espacios)
                </label>
                <input
                  type="text"
                  required
                  maxLength={64}
                  autoComplete="off"
                  value={newLocalCode}
                  onChange={(e) =>
                    setNewLocalCode(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9\-_]/g, '')
                    )
                  }
                  placeholder="Ej: TECNICENTRO01"
                  className="w-full bg-slate-950 text-amber-300 font-mono font-black uppercase text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                  2. Nombre Comercial de tu Negocio (Para tus PDFs)
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  autoComplete="organization"
                  value={newLocalName}
                  onChange={(e) => setNewLocalName(e.target.value)}
                  placeholder="Escribe el nombre de tu negocio"
                  className="w-full bg-slate-950 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-semibold"
                />
              </div>

              {/* 3. Phone Email Input (Native Android Account Dialog on APK + Keyboard Email Suggestion on Web) */}
              <div className="bg-slate-950/70 border border-sky-900/60 rounded-2xl p-2.5 flex flex-col gap-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[10px] font-bold text-sky-400 uppercase">
                    3. Tu Correo (Para bienvenida y recuperar clave)
                  </span>
                </div>

                {isNativeApp ? (
                  <button
                    type="button"
                    onClick={handlePickGoogleEmail}
                    disabled={pickingGoogleEmail}
                    className="w-full py-2 px-3 bg-slate-800 hover:bg-slate-700 border border-sky-600/60 text-sky-200 text-[11px] font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer transition-colors"
                  >
                    <Sparkles className="w-3.5 h-3.5 text-amber-400" />
                    <span>
                      {pickingGoogleEmail
                        ? 'Abriendo cuentas del celular...'
                        : 'Elegir correo guardado en el celular'}
                    </span>
                  </button>
                ) : null}

                <div className="relative flex items-center">
                  <Mail className="w-3.5 h-3.5 text-sky-400 absolute left-3 pointer-events-none" />
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    required
                    maxLength={150}
                    value={ownerEmail}
                    onChange={(e) => setOwnerEmail(e.target.value)}
                    placeholder="Toca para elegir correo del teclado o escríbelo"
                    className="w-full bg-slate-950 text-white text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>
                {!isNativeApp && (
                  <span className="text-[10px] text-slate-400 leading-tight px-0.5">
                    En tu celular, al tocar la casilla aparecerán tus correos arriba del teclado.
                  </span>
                )}
              </div>

              {/* 4. WhatsApp Number */}
              <div>
                <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">
                  4. WhatsApp de Contacto (Para enviarte tu código)
                </label>
                <div className="relative flex items-center">
                  <Phone className="w-3.5 h-3.5 text-emerald-400 absolute left-3 pointer-events-none" />
                  <input
                    type="tel"
                    maxLength={40}
                    value={ownerWhatsapp}
                    onChange={(e) => setOwnerWhatsapp(e.target.value)}
                    placeholder="Ej: 987654321"
                    className="w-full bg-slate-950 text-white text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-emerald-500"
                  />
                </div>
              </div>

              {/* 5. Admin Username + Stronger Password */}
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                    5. Usuario (Admin)
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    autoComplete="off"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Tu usuario"
                    className="w-full bg-slate-950 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">
                    6. Clave (Mín. 6 caract.)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showRegPin ? 'text' : 'password'}
                      maxLength={32}
                      required
                      autoComplete="new-password"
                      value={newAdminPin}
                      onChange={(e) => setNewAdminPin(e.target.value)}
                      placeholder="••••••"
                      className="w-full bg-slate-950 text-amber-300 font-mono font-bold text-xs pl-2.5 pr-8 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRegPin(!showRegPin)}
                      className="absolute right-2 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showRegPin ? (
                        <EyeOff className="w-3.5 h-3.5" />
                      ) : (
                        <Eye className="w-3.5 h-3.5" />
                      )}
                    </button>
                  </div>
                </div>
              </div>

              {registerError && (
                <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center font-semibold">
                  {registerError}
                </div>
              )}

              <button
                type="submit"
                disabled={registerLoading}
                className="w-full py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase rounded-xl shadow-lg cursor-pointer mt-1"
              >
                {registerLoading ? 'Registrando Tienda...' : 'Crear Cuenta de Tienda'}
              </button>
            </form>

            {/* Always visible button/link "Tengo una cuenta" */}
            <div className="pt-2 border-t border-slate-800/80 text-center">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(25);
                  setMode('login');
                  setLoginError(null);
                }}
                className="text-xs font-bold text-sky-400 hover:text-sky-300 inline-flex items-center gap-1.5 cursor-pointer py-1"
              >
                <LogIn className="w-3.5 h-3.5" />
                <span>Ya tengo una cuenta · Iniciar Sesión</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Footer Info (100% clean, no Super-Admin clutter on welcome screen) */}
      <div className="text-center pt-1 pb-1">
        <p className="text-[10px] text-slate-500">
          Acceso privado · Ingresa tus credenciales para acceder a tu tienda.
        </p>
      </div>

      {/* Password / PIN Recovery Modal */}
      {isRecoveryOpen && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 max-w-sm w-full shadow-2xl my-auto flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div className="flex items-center gap-2">
                <KeyRound className="w-4 h-4 text-sky-400" />
                <h3 className="text-sm font-bold text-white">Recuperar Contraseña</h3>
              </div>
              <button
                type="button"
                onClick={() => setIsRecoveryOpen(false)}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {recNotice && (
              <div className="bg-emerald-950/80 border border-emerald-700 text-emerald-200 text-xs py-2 px-3 rounded-xl font-medium">
                {recNotice}
              </div>
            )}

            {recError && (
              <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl font-semibold text-center">
                {recError}
              </div>
            )}

            {recStage === 'identify' ? (
              <div className="flex flex-col gap-3">
                <div>
                  <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                    Código de Tienda
                  </label>
                  <input
                    type="text"
                    value={recStoreCode}
                    onChange={(e) => setRecStoreCode(e.target.value.toUpperCase())}
                    placeholder="Código de tu tienda"
                    className="w-full bg-slate-950 text-amber-300 font-mono font-bold uppercase text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                    Usuario
                  </label>
                  <input
                    type="text"
                    value={recUsername}
                    onChange={(e) => setRecUsername(e.target.value)}
                    placeholder="Tu usuario"
                    className="w-full bg-slate-950 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                </div>

                {/* Option 1: 6-Digit Email Recovery Code (Works reliably on Phone, APK, and PC without popups) */}
                <form onSubmit={handleSendRecoveryEmail} className="flex flex-col gap-2">
                  <input
                    type="email"
                    name="email"
                    autoComplete="email"
                    inputMode="email"
                    value={recEmail}
                    onChange={(e) => setRecEmail(e.target.value)}
                    placeholder="Tu correo registrado (@gmail.com)"
                    className="w-full bg-slate-950 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={recLoading}
                    className="w-full py-2.5 px-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Mail className="w-3.5 h-3.5" />
                    <span>Enviar código de recuperación a mi correo</span>
                  </button>
                </form>

                <div className="relative flex items-center justify-center my-1">
                  <div className="border-t border-slate-800 w-full" />
                  <span className="bg-slate-900 px-2 text-[10px] text-slate-500 uppercase">
                    o verifica directo
                  </span>
                  <div className="border-t border-slate-800 w-full" />
                </div>

                {/* Option 2: Native Phone Account Picker (APK) / Google Popup (PC) */}
                <button
                  type="button"
                  onClick={handleVerifyWithGoogle}
                  disabled={recLoading}
                  className="w-full py-2 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 disabled:opacity-50 text-sky-300 text-xs font-bold rounded-xl flex items-center justify-center gap-2 cursor-pointer"
                >
                  <Sparkles className="w-3.5 h-3.5 text-amber-300" />
                  <span>
                    {recLoading
                      ? 'Verificando...'
                      : isNativeApp
                      ? 'Elegir correo guardado en el celular'
                      : 'Verificar con cuenta Google'}
                  </span>
                </button>
              </div>
            ) : (
              /* Stage 2: Set New Password (via Email Code OR Verified Google) */
              <form onSubmit={handleConfirmPasswordReset} className="flex flex-col gap-3">
                {recStage === 'code_sent' && (
                  <div>
                    <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                      Código de 6 dígitos recibido
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={10}
                      required
                      value={recCode}
                      onChange={(e) => setRecCode(e.target.value.trim())}
                      placeholder="Ej: 482910"
                      className="w-full bg-slate-950 text-amber-300 font-mono font-black tracking-[0.3em] text-sm px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 text-center"
                    />
                  </div>
                )}

                <div>
                  <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">
                    Nueva Contraseña Segura (Mín. 6 caracteres)
                  </label>
                  <div className="relative flex items-center">
                    <input
                      type={showRecPass ? 'text' : 'password'}
                      maxLength={32}
                      required
                      value={recNewPassword}
                      onChange={(e) => setRecNewPassword(e.target.value)}
                      placeholder="Crea tu nueva clave"
                      className="w-full bg-slate-950 text-white font-mono font-bold text-xs pl-3 pr-9 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-emerald-500"
                    />
                    <button
                      type="button"
                      onClick={() => setShowRecPass(!showRecPass)}
                      className="absolute right-2.5 text-slate-400 hover:text-white cursor-pointer"
                    >
                      {showRecPass ? (
                        <EyeOff className="w-4 h-4" />
                      ) : (
                        <Eye className="w-4 h-4" />
                      )}
                    </button>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setRecStage('identify');
                      setRecError(null);
                      setRecNotice(null);
                    }}
                    className="px-3 py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
                  >
                    Atrás
                  </button>
                  <button
                    type="submit"
                    disabled={recLoading}
                    className="flex-1 py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs uppercase rounded-xl cursor-pointer"
                  >
                    {recLoading ? 'Guardando...' : 'Guardar Nueva Clave'}
                  </button>
                </div>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
