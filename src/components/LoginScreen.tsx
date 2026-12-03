import React, { useState } from 'react';
import { User, StoreLocal } from '../types';
import { normalizeLocalCode } from '../utils/storage';
import {
  Laptop,
  ShieldCheck,
  Wrench,
  Delete,
  ArrowRight,
  Store,
  PlusCircle,
  KeyRound,
  Building2,
} from 'lucide-react';
import { triggerHaptic } from '../utils/audioFeedback';

interface LoginScreenProps {
  users: User[];
  activeLocal: StoreLocal;
  onLogin: (user: User) => void;
  onConnectLocalByCode: (code: string) => Promise<{ ok: boolean; message?: string }>;
  onCreateNewLocal: (data: {
    code: string;
    name: string;
    adminName: string;
    adminPin: string;
  }) => Promise<{ ok: boolean; message?: string }>;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({
  users,
  activeLocal,
  onLogin,
  onConnectLocalByCode,
  onCreateNewLocal,
}) => {
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [pin, setPin] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Multi-Local Switcher / Registration Modal State
  const [showLocalModal, setShowLocalModal] = useState(false);
  const [localTab, setLocalTab] = useState<'connect' | 'create'>('connect');
  const [inputLocalCode, setInputLocalCode] = useState('');
  const [newLocalCode, setNewLocalCode] = useState('');
  const [newLocalName, setNewLocalName] = useState('');
  const [newAdminName, setNewAdminName] = useState('');
  const [newAdminPin, setNewAdminPin] = useState('');
  const [localLoading, setLocalLoading] = useState(false);
  const [localModalError, setLocalModalError] = useState<string | null>(null);

  const activeUsers = users.filter((u) => u.active !== false);

  const handleSelectUser = (user: User) => {
    setSelectedUser(user);
    setPin('');
    setErrorMsg(null);
    triggerHaptic(30);
  };

  const handlePinDigit = (digit: string) => {
    if (pin.length < 4) {
      const nextPin = pin + digit;
      setPin(nextPin);
      setErrorMsg(null);
      triggerHaptic(25);

      if (selectedUser && nextPin.length === 4) {
        if (nextPin === selectedUser.pin) {
          triggerHaptic(60);
          setTimeout(() => {
            onLogin(selectedUser);
          }, 80);
        } else {
          setTimeout(() => {
            setErrorMsg('Clave PIN incorrecta');
            triggerHaptic(90);
            setPin('');
          }, 150);
        }
      }
    }
  };

  const handlePinDelete = () => {
    setPin((prev) => prev.slice(0, -1));
    setErrorMsg(null);
    triggerHaptic(20);
  };

  const handlePinSubmit = () => {
    if (!selectedUser) return;
    if (pin === selectedUser.pin) {
      triggerHaptic(60);
      onLogin(selectedUser);
    } else {
      setErrorMsg('Clave PIN incorrecta');
      triggerHaptic(90);
      setPin('');
    }
  };

  const handleConnectExistingLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = normalizeLocalCode(inputLocalCode);
    if (!cleaned || cleaned.length < 2) {
      setLocalModalError('Ingresa un código de local válido');
      return;
    }
    setLocalLoading(true);
    setLocalModalError(null);
    const res = await onConnectLocalByCode(cleaned);
    setLocalLoading(false);
    if (res.ok) {
      setSelectedUser(null);
      setShowLocalModal(false);
      setInputLocalCode('');
    } else {
      setLocalModalError(res.message || 'No se encontró un local con ese código');
    }
  };

  const handleRegisterNewLocal = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanedCode = normalizeLocalCode(newLocalCode);
    const cleanedName = newLocalName.trim();
    const cleanedAdmin = newAdminName.trim();
    const cleanedPin = newAdminPin.replace(/\D/g, '');

    if (!cleanedCode || cleanedCode.length < 3) {
      setLocalModalError('El código del local debe tener al menos 3 letras o números');
      return;
    }
    if (!cleanedName) {
      setLocalModalError('Ingresa el nombre comercial del taller o local');
      return;
    }
    if (!cleanedAdmin) {
      setLocalModalError('Ingresa el nombre del Administrador del local');
      return;
    }
    if (cleanedPin.length !== 4) {
      setLocalModalError('El PIN del Administrador debe tener exactamente 4 números');
      return;
    }

    setLocalLoading(true);
    setLocalModalError(null);
    const res = await onCreateNewLocal({
      code: cleanedCode,
      name: cleanedName,
      adminName: cleanedAdmin,
      adminPin: cleanedPin,
    });
    setLocalLoading(false);

    if (res.ok) {
      setShowLocalModal(false);
      setNewLocalCode('');
      setNewLocalName('');
      setNewAdminName('');
      setNewAdminPin('');
    } else {
      setLocalModalError(res.message || 'No se pudo crear el local');
    }
  };

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto w-full overflow-y-auto">
      {/* Top Branding + Active Local Switcher */}
      <div className="pt-4 pb-2 text-center">
        <div className="w-13 h-13 rounded-2xl bg-gradient-to-tr from-sky-600 to-cyan-500 mx-auto flex items-center justify-center shadow-lg shadow-sky-950/60 mb-2 border border-sky-400/30">
          <Laptop className="w-7 h-7 text-white" />
        </div>
        <h1 className="text-lg font-bold tracking-tight text-white">
          {activeLocal.name || 'Compufast'}
        </h1>
        <p className="text-[11px] text-slate-400 mt-0.5">
          Servicio Técnico y Venta de Cómputo
        </p>

        {/* Active Local Pill & Switch Button */}
        <div className="mt-2.5 inline-flex items-center gap-2 bg-slate-900 border border-slate-800 px-3 py-1.5 rounded-xl">
          <span className="text-[11px] text-slate-300 flex items-center gap-1">
            <Store className="w-3.5 h-3.5 text-amber-400" />
            <span>Código Local:</span>
            <strong className="font-mono text-amber-300">{activeLocal.code}</strong>
          </span>
          <button
            type="button"
            onClick={() => {
              triggerHaptic(25);
              setLocalModalError(null);
              setShowLocalModal(true);
            }}
            className="text-[10px] font-bold text-sky-400 hover:text-sky-300 bg-sky-950/80 border border-sky-800/70 px-2 py-0.5 rounded-lg transition-colors cursor-pointer"
          >
            Cambiar / Crear Local
          </button>
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 flex flex-col justify-center my-auto pb-4">
        {selectedUser ? (
          /* Sub-view: Enter PIN for selected worker */
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl flex flex-col items-center animate-in fade-in zoom-in-95 duration-150">
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-bold text-white shadow-md mb-2"
              style={{ backgroundColor: selectedUser.color || '#0284c7' }}
            >
              {selectedUser.name.charAt(0).toUpperCase()}
            </div>
            <h2 className="text-base font-bold text-white">{selectedUser.name}</h2>
            <span className="text-[11px] font-semibold text-slate-400 mt-0.5">
              {selectedUser.role === 'admin' ? 'Administrador' : 'Técnico'} · Local{' '}
              {activeLocal.code}
            </span>

            {/* PIN Dots Display */}
            <div className="flex items-center gap-3.5 my-4">
              {[0, 1, 2, 3].map((idx) => (
                <div
                  key={idx}
                  className={`w-4 h-4 rounded-full border-2 transition-all ${
                    pin.length > idx
                      ? 'bg-sky-500 border-sky-400 scale-110 shadow-sm shadow-sky-500'
                      : 'border-slate-700 bg-slate-950'
                  }`}
                />
              ))}
            </div>

            {errorMsg ? (
              <p className="text-xs font-semibold text-rose-400 mb-3">{errorMsg}</p>
            ) : (
              <p className="text-[11px] text-slate-400 mb-3">
                Ingresa tu clave PIN de 4 dígitos
              </p>
            )}

            {/* Tactile Keypad */}
            <div className="grid grid-cols-3 gap-2.5 w-full max-w-[260px]">
              {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((digit) => (
                <button
                  key={digit}
                  type="button"
                  onClick={() => handlePinDigit(digit)}
                  className="h-12 rounded-xl bg-slate-800/80 hover:bg-slate-700 active:bg-sky-600 text-lg font-bold text-white border border-slate-700/60 shadow-sm transition-colors cursor-pointer"
                >
                  {digit}
                </button>
              ))}
              <button
                type="button"
                onClick={() => setSelectedUser(null)}
                className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 text-xs font-medium text-slate-400 transition-colors cursor-pointer"
              >
                Volver
              </button>
              <button
                type="button"
                onClick={() => handlePinDigit('0')}
                className="h-12 rounded-xl bg-slate-800/80 hover:bg-slate-700 active:bg-sky-600 text-lg font-bold text-white border border-slate-700/60 shadow-sm transition-colors cursor-pointer"
              >
                0
              </button>
              <button
                type="button"
                onClick={handlePinDelete}
                className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors cursor-pointer"
                aria-label="Borrar dígito"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            <button
              onClick={handlePinSubmit}
              disabled={pin.length === 0}
              className="mt-4 w-full py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <span>Ingresar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : (
          /* Profile Cards List for the Active Local */
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Personal del Local ({activeLocal.code}):
              </span>
            </div>

            {activeUsers.length === 0 ? (
              <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 text-center">
                <p className="text-xs font-bold text-slate-200 mb-1">
                  No se encontraron usuarios en el local "{activeLocal.code}"
                </p>
                <p className="text-[11px] text-slate-400 mb-3">
                  Verifica tu conexión a internet o selecciona otro Código de Local.
                </p>
                <button
                  type="button"
                  onClick={() => setShowLocalModal(true)}
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Cambiar o Crear Local
                </button>
              </div>
            ) : (
              <div className="flex flex-col gap-2">
                {activeUsers.map((user) => (
                  <button
                    key={user.id}
                    onClick={() => handleSelectUser(user)}
                    className="w-full bg-slate-900/90 hover:bg-slate-800/80 border border-slate-800 hover:border-slate-700 rounded-xl p-3 flex items-center justify-between text-left transition-all active:scale-[0.99] cursor-pointer shadow-sm group"
                  >
                    <div className="flex items-center gap-3">
                      <div
                        className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold text-white shadow-md"
                        style={{ backgroundColor: user.color || '#0284c7' }}
                      >
                        {user.name.charAt(0).toUpperCase()}
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-white group-hover:text-sky-300 transition-colors">
                          {user.name}
                        </h3>
                        <span className="text-[11px] text-slate-400">
                          {user.role === 'admin'
                            ? 'Acceso Administrador'
                            : 'Registro y Consulta del Local'}
                        </span>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5">
                      {user.role === 'admin' ? (
                        <span className="text-[10px] font-bold text-sky-400 bg-sky-950/80 px-2 py-0.5 rounded-full border border-sky-800/50 flex items-center gap-1">
                          <ShieldCheck className="w-3 h-3" />
                          Admin
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-emerald-400 bg-emerald-950/60 px-2 py-0.5 rounded-full border border-emerald-800/40 flex items-center gap-1">
                          <Wrench className="w-3 h-3" />
                          Técnico
                        </span>
                      )}
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}
      </div>

      {/* Modal to Connect to an Existing Local by Code OR Register a Brand-New Isolated Local */}
      {showLocalModal && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 max-w-sm w-full shadow-2xl my-auto flex flex-col gap-3">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800">
              <div className="flex items-center gap-2">
                <Building2 className="w-5 h-5 text-amber-400" />
                <div>
                  <h3 className="text-sm font-bold text-white">
                    Configurar Local / Taller
                  </h3>
                  <p className="text-[11px] text-slate-400">
                    Cada local maneja sus técnicos y ventas por separado
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setShowLocalModal(false)}
                className="text-slate-400 hover:text-white text-xs font-bold px-2 py-1 cursor-pointer"
              >
                ✕
              </button>
            </div>

            {/* Switch Tabs: Ingresar Código vs Crear Nuevo Local */}
            <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-950 rounded-xl border border-slate-800">
              <button
                type="button"
                onClick={() => {
                  setLocalTab('connect');
                  setLocalModalError(null);
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  localTab === 'connect'
                    ? 'bg-sky-600 text-white shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <KeyRound className="w-3.5 h-3.5" />
                <span>Ingresar Código</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setLocalTab('create');
                  setLocalModalError(null);
                }}
                className={`py-2 text-xs font-bold rounded-lg transition-all cursor-pointer flex items-center justify-center gap-1 ${
                  localTab === 'create'
                    ? 'bg-amber-500 text-slate-950 shadow'
                    : 'text-slate-400 hover:text-slate-200'
                }`}
              >
                <PlusCircle className="w-3.5 h-3.5" />
                <span>Nuevo Local</span>
              </button>
            </div>

            {localTab === 'connect' ? (
              <form onSubmit={handleConnectExistingLocal} className="flex flex-col gap-3">
                <div className="bg-slate-950/90 border border-slate-800 rounded-2xl p-3">
                  <label className="text-[11px] font-bold text-sky-400 uppercase block mb-1">
                    Código Privado de tu Local
                  </label>
                  <input
                    type="text"
                    required
                    value={inputLocalCode}
                    onChange={(e) => setInputLocalCode(e.target.value.toUpperCase())}
                    placeholder="Ej: COMPUFAST o LOCAL-2"
                    className="w-full bg-slate-900 text-amber-300 font-mono font-black uppercase text-sm px-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                  <p className="text-[11px] text-slate-400 mt-1.5 leading-snug">
                    Ingresa el código que te dio el administrador de tu local. Este celular
                    solo verá los usuarios y ventas de ese local.
                  </p>
                </div>

                {localModalError && (
                  <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center font-semibold">
                    {localModalError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={localLoading}
                  className="w-full py-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl shadow-lg cursor-pointer"
                >
                  {localLoading ? 'Verificando Local...' : 'Conectar Celular a este Local'}
                </button>
              </form>
            ) : (
              <form onSubmit={handleRegisterNewLocal} className="flex flex-col gap-2.5">
                <div>
                  <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                    1. Crea un Código Único para tu Local
                  </label>
                  <input
                    type="text"
                    required
                    value={newLocalCode}
                    onChange={(e) =>
                      setNewLocalCode(
                        e.target.value.toUpperCase().replace(/[^A-Z0-9\-_]/g, '')
                      )
                    }
                    placeholder="Ej: TALLER-JUAN o LOCAL-SUR"
                    className="w-full bg-slate-950 text-amber-300 font-mono font-black uppercase text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-amber-500"
                  />
                </div>

                <div>
                  <label className="text-[10px] font-bold text-slate-300 uppercase block mb-1">
                    2. Nombre de tu Taller / Tienda
                  </label>
                  <input
                    type="text"
                    required
                    value={newLocalName}
                    onChange={(e) => setNewLocalName(e.target.value)}
                    placeholder="Ej: Compufast Sede Norte"
                    className="w-full bg-slate-950 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-semibold"
                  />
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <div>
                    <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                      3. Tu Nombre (Admin)
                    </label>
                    <input
                      type="text"
                      required
                      value={newAdminName}
                      onChange={(e) => setNewAdminName(e.target.value)}
                      placeholder="Ej: Julio"
                      className="w-full bg-slate-950 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-semibold"
                    />
                  </div>
                  <div>
                    <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">
                      4. Tu PIN (4 dígitos)
                    </label>
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      required
                      value={newAdminPin}
                      onChange={(e) =>
                        setNewAdminPin(e.target.value.replace(/\D/g, '').slice(0, 4))
                      }
                      placeholder="1234"
                      className="w-full bg-slate-950 text-amber-300 font-mono font-black tracking-widest text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                </div>

                {localModalError && (
                  <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center font-semibold">
                    {localModalError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={localLoading}
                  className="w-full py-3 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase rounded-xl shadow-lg cursor-pointer mt-1"
                >
                  {localLoading ? 'Creando Local...' : 'Crear Local Independiente'}
                </button>
              </form>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
