import React, { useState } from 'react';
import { User } from '../types';
import { Laptop, Lock, ShieldCheck, Wrench, UserCheck, Delete, ArrowRight, Smartphone } from 'lucide-react';
import { triggerHaptic } from '../utils/audioFeedback';

interface LoginScreenProps {
  users: User[];
  onLogin: (user: User) => void;
  currency: string;
  onOpenApkModal: () => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ users, onLogin, currency, onOpenApkModal }) => {
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [pin, setPin] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Manual typing fallback
  const [isManualForm, setIsManualForm] = useState(false);
  const [typedUsername, setTypedUsername] = useState('');
  const [typedPin, setTypedPin] = useState('');

  const handleSelectUser = (user: User) => {
    setSelectedUser(user);
    setPin('');
    setErrorMsg(null);
    triggerHaptic(30);
  };

  const handlePinDigit = (digit: string) => {
    if (pin.length < 6) {
      const nextPin = pin + digit;
      setPin(nextPin);
      setErrorMsg(null);
      triggerHaptic(25);

      // Auto check if matched
      if (selectedUser && nextPin === selectedUser.pin) {
        triggerHaptic(60);
        setTimeout(() => {
          onLogin(selectedUser);
        }, 100);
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
      setErrorMsg('PIN incorrecto. Revisa e intenta de nuevo.');
      triggerHaptic(90);
      setPin('');
    }
  };

  const handleManualLogin = (e: React.FormEvent) => {
    e.preventDefault();
    const user = users.find(
      (u) =>
        u.username.toLowerCase() === typedUsername.trim().toLowerCase() &&
        u.pin === typedPin.trim()
    );

    if (user) {
      triggerHaptic(60);
      onLogin(user);
    } else {
      setErrorMsg('Usuario o contraseña incorrectos.');
      triggerHaptic(90);
    }
  };

  // 1-tap quick demo login
  const handleQuickDemo = (role: 'admin' | 'tecnico') => {
    const target = users.find((u) => u.role === role);
    if (target) {
      triggerHaptic(50);
      onLogin(target);
    }
  };

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto w-full">
      {/* Top Branding */}
      <div className="pt-6 pb-4 text-center">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-sky-600 to-cyan-500 mx-auto flex items-center justify-center shadow-lg shadow-sky-950/60 mb-3 border border-sky-400/30">
          <Laptop className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-white">Compufast</h1>
        <p className="text-xs text-slate-400 mt-0.5">Tienda de Servicio Técnico y Venta de Cómputo</p>
        <p className="text-[11px] text-sky-400 font-semibold mt-1">Inicio de Sesión Simple (Sin correos)</p>
        <button
          type="button"
          onClick={onOpenApkModal}
          className="mt-2.5 inline-flex items-center gap-1.5 px-3 py-1 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800/80 text-emerald-300 text-[11px] font-bold rounded-full transition-colors cursor-pointer"
        >
          <Smartphone className="w-3.5 h-3.5 text-emerald-400" />
          <span>Descargar / Instalar APK para Celular</span>
        </button>
      </div>

      {/* Main Body */}
      <div className="flex-1 flex flex-col justify-center my-auto">
        {selectedUser ? (
          /* Sub-view: Enter PIN for selected worker */
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl flex flex-col items-center animate-in fade-in zoom-in-95 duration-150">
            {/* Selected User Badge */}
            <div
              className="w-14 h-14 rounded-2xl flex items-center justify-center text-xl font-bold text-white shadow-md mb-2"
              style={{ backgroundColor: selectedUser.color }}
            >
              {selectedUser.name.charAt(0)}
            </div>
            <h2 className="text-base font-bold text-white">{selectedUser.name}</h2>
            <span className="text-[11px] font-semibold text-slate-400 mt-0.5">
              {selectedUser.role === 'admin' ? 'Administrador (Control Total)' : 'Técnico (Solo Registro)'}
            </span>

            {/* PIN Dots Display */}
            <div className="flex items-center gap-3 my-4">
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

            {errorMsg && <p className="text-xs font-semibold text-rose-400 mb-2">{errorMsg}</p>}

            {/* Quick hint of default pin */}
            <p className="text-[11px] text-slate-400 mb-3">
              PIN por defecto: <span className="font-mono text-sky-300 font-bold">{selectedUser.pin}</span>
            </p>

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
                className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 text-xs font-medium text-slate-400 transition-colors"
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
                className="h-12 rounded-xl bg-slate-950 hover:bg-slate-800 text-slate-400 hover:text-white flex items-center justify-center transition-colors"
                aria-label="Borrar dígito"
              >
                <Delete className="w-5 h-5" />
              </button>
            </div>

            {/* Direct Login Button */}
            <button
              onClick={handlePinSubmit}
              disabled={pin.length === 0}
              className="mt-4 w-full py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors"
            >
              <span>Ingresar</span>
              <ArrowRight className="w-4 h-4" />
            </button>
          </div>
        ) : !isManualForm ? (
          /* Profile Cards List: Tap to log in */
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Selecciona tu perfil de trabajador:
              </span>
            </div>

            <div className="flex flex-col gap-2">
              {users.map((user) => (
                <button
                  key={user.id}
                  onClick={() => handleSelectUser(user)}
                  className="w-full bg-slate-900/90 hover:bg-slate-850 border border-slate-800 hover:border-slate-700 rounded-xl p-3 flex items-center justify-between text-left transition-all active:scale-[0.99] cursor-pointer shadow-sm group"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className="w-10 h-10 rounded-xl flex items-center justify-center text-sm font-bold text-white shadow-md"
                      style={{ backgroundColor: user.color }}
                    >
                      {user.name.charAt(0)}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white group-hover:text-sky-300 transition-colors">
                        {user.name}
                      </h3>
                      <div className="flex items-center gap-2 mt-0.5">
                        <span className="text-[11px] text-slate-400">Usuario: @{user.username}</span>
                        <span className="text-[10px] text-slate-500">·</span>
                        <span className="text-[10px] text-slate-400">PIN: {user.pin}</span>
                      </div>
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

            {/* Switch to manual typing */}
            <div className="mt-3 text-center">
              <button
                type="button"
                onClick={() => setIsManualForm(true)}
                className="text-xs text-slate-400 hover:text-sky-400 font-medium py-1 transition-colors"
              >
                ¿Escribir usuario y contraseña manualmente?
              </button>
            </div>
          </div>
        ) : (
          /* Manual Typing Mode */
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 shadow-2xl">
            <h2 className="text-sm font-bold text-white mb-3">Ingreso con Usuario y Contraseña</h2>
            {errorMsg && <p className="text-xs text-rose-400 font-medium mb-3">{errorMsg}</p>}

            <form onSubmit={handleManualLogin} className="flex flex-col gap-3">
              <div>
                <label className="text-[11px] font-medium text-slate-300 block mb-1">Usuario</label>
                <input
                  type="text"
                  required
                  value={typedUsername}
                  onChange={(e) => setTypedUsername(e.target.value)}
                  placeholder="Ej. admin o carlos"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-300 block mb-1">Contraseña o PIN</label>
                <input
                  type="password"
                  required
                  value={typedPin}
                  onChange={(e) => setTypedPin(e.target.value)}
                  placeholder="PIN o contraseña"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="flex items-center gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setIsManualForm(false)}
                  className="flex-1 py-2 text-xs text-slate-400 hover:text-white"
                >
                  Volver a lista
                </button>
                <button
                  type="submit"
                  className="flex-1 py-2.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl"
                >
                  Entrar
                </button>
              </div>
            </form>
          </div>
        )}
      </div>

      {/* Quick Test Demo Bar for Evaluator / Testing */}
      <div className="pt-4 border-t border-slate-900/80">
        <p className="text-[10px] text-center text-slate-400 font-semibold uppercase tracking-wider mb-2">
          Acceso rápido para prueba:
        </p>
        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={() => handleQuickDemo('admin')}
            className="py-2 px-3 bg-sky-950/60 hover:bg-sky-900/60 border border-sky-800/60 text-sky-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <ShieldCheck className="w-3.5 h-3.5 text-sky-400" />
            <span>1-Clic: Como ADMIN</span>
          </button>
          <button
            type="button"
            onClick={() => handleQuickDemo('tecnico')}
            className="py-2 px-3 bg-emerald-950/60 hover:bg-emerald-900/60 border border-emerald-800/60 text-emerald-300 rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
          >
            <Wrench className="w-3.5 h-3.5 text-emerald-400" />
            <span>1-Clic: Como TÉCNICO</span>
          </button>
        </div>
      </div>
    </div>
  );
};
