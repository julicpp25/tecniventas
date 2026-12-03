import React, { useState, useEffect } from 'react';
import { User, StoreLocal } from '../types';
import { normalizeLocalCode } from '../utils/storage';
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
  }) => Promise<{ ok: boolean; message?: string }>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  appBrandName,
  onUpdateAppBrandName,
  onLoginWithCredentials,
  onCreateNewLocal,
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
  const [loginLoading, setLoginLoading] = useState(false);
  const [loginError, setLoginError] = useState<string | null>(null);

  // Register Form ("Registrar Nueva Tienda / Taller") - 100% BLANK
  const [newLocalCode, setNewLocalCode] = useState('');
  const [newLocalName, setNewLocalName] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [registerLoading, setRegisterLoading] = useState(false);
  const [registerError, setRegisterError] = useState<string | null>(null);

  useEffect(() => {
    setBrandInput(appBrandName);
  }, [appBrandName]);

  const handleSaveBrand = (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = brandInput.trim() || 'TecniControl 360';
    onUpdateAppBrandName(cleaned);
    setIsEditingBrand(false);
    triggerHaptic(30);
  };

  const handleDirectLoginSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedStore = normalizeLocalCode(storeCode);
    const cleanedUser = usernameInput.trim();
    const cleanedPin = pinInput.replace(/\D/g, '');

    if (!storeCode.trim() || cleanedStore.length < 2) {
      setLoginError('Ingresa el Código de tu Tienda o Local');
      return;
    }
    if (!cleanedUser) {
      setLoginError('Ingresa tu Usuario');
      return;
    }
    if (cleanedPin.length !== 4) {
      setLoginError('Ingresa tu Clave PIN de 4 dígitos');
      return;
    }

    setLoginLoading(true);
    setLoginError(null);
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
    const cleanedPin = newAdminPin.replace(/\D/g, '');

    if (!newLocalCode.trim() || cleanedCode.length < 3) {
      setRegisterError('El Código de Tienda debe tener al menos 3 letras o números');
      return;
    }
    if (!cleanedName) {
      setRegisterError('Ingresa el nombre comercial de tu tienda o taller');
      return;
    }
    if (!cleanedAdmin) {
      setRegisterError('Ingresa tu usuario o nombre de Administrador');
      return;
    }
    if (cleanedPin.length !== 4) {
      setRegisterError('La clave PIN debe tener exactamente 4 números');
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
    });
    setRegisterLoading(false);

    if (!res.ok) {
      triggerHaptic(80);
      setRegisterError(res.message || 'No se pudo registrar la tienda');
    }
  };

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto w-full overflow-y-auto">
      {/* Top Multi-Business Branding Header */}
      <div className="pt-2 pb-2 text-center">
        <div className="inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-2xl bg-gradient-to-r from-sky-600/20 via-cyan-500/20 to-amber-500/20 border border-sky-500/30 mb-2 shadow-lg">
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
          /* VIEW 1: TENGO UNA CUENTA (100% Blank & Private: Store Code + Username + PIN) */
          <div className="bg-slate-900/95 border border-slate-800 rounded-3xl p-4 shadow-2xl flex flex-col gap-3">
            <div className="flex items-center gap-2 border-b border-slate-800 pb-2.5">
              <div className="w-8 h-8 rounded-xl bg-sky-950 border border-sky-700/60 flex items-center justify-center text-sky-400">
                <KeyRound className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-white">
                  Iniciar Sesión
                </h2>
                <p className="text-[10px] text-slate-400">
                  Ingresa tu código de tienda, usuario y clave
                </p>
              </div>
            </div>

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

              {/* 3. PIN Password (Blank) */}
              <div>
                <label className="text-[10px] font-bold text-emerald-400 uppercase tracking-wider block mb-1">
                  3. Clave PIN (4 dígitos)
                </label>
                <div className="relative flex items-center">
                  <KeyRound className="w-4 h-4 text-emerald-400 absolute left-3 pointer-events-none" />
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    autoComplete="new-password"
                    value={pinInput}
                    onChange={(e) => {
                      setPinInput(e.target.value.replace(/\D/g, '').slice(0, 4));
                      setLoginError(null);
                    }}
                    placeholder="••••"
                    className="w-full bg-slate-950 text-amber-300 font-mono font-black tracking-[0.4em] text-sm pl-9 pr-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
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
                  Crea tu código privado, usuario administrador y clave
                </p>
              </div>
            </div>

            <form
              onSubmit={handleRegisterNewLocal}
              autoComplete="off"
              className="flex flex-col gap-2.5"
            >
              <div>
                <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                  1. Crea tu Código de Tienda (Sin espacios)
                </label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={newLocalCode}
                  onChange={(e) =>
                    setNewLocalCode(
                      e.target.value.toUpperCase().replace(/[^A-Z0-9\-_]/g, '')
                    )
                  }
                  placeholder="Escribe un código único para tu tienda"
                  className="w-full bg-slate-950 text-amber-300 font-mono font-black uppercase text-xs px-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-amber-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                  2. Nombre Comercial de tu Negocio (Para tus PDFs)
                </label>
                <input
                  type="text"
                  required
                  autoComplete="off"
                  value={newLocalName}
                  onChange={(e) => setNewLocalName(e.target.value)}
                  placeholder="Escribe el nombre de tu negocio"
                  className="w-full bg-slate-950 text-white text-xs px-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-semibold"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                    3. Usuario (Admin)
                  </label>
                  <input
                    type="text"
                    required
                    autoComplete="off"
                    value={newAdminName}
                    onChange={(e) => setNewAdminName(e.target.value)}
                    placeholder="Tu usuario"
                    className="w-full bg-slate-950 text-white text-xs px-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-semibold"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">
                    4. Clave PIN (4 dígitos)
                  </label>
                  <input
                    type="password"
                    inputMode="numeric"
                    maxLength={4}
                    required
                    autoComplete="new-password"
                    value={newAdminPin}
                    onChange={(e) =>
                      setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                    }
                    placeholder="••••"
                    className="w-full bg-slate-950 text-amber-300 font-mono font-black tracking-widest text-xs px-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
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

      {/* Footer Info */}
      <div className="text-center pt-1 pb-1">
        <p className="text-[10px] text-slate-500">
          Acceso privado · Ingresa tus credenciales para acceder a tu tienda.
        </p>
      </div>
    </div>
  );
};
