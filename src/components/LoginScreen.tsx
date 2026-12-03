import React, { useState } from 'react';
import { User } from '../types';
import { Laptop, ShieldCheck, Wrench, Delete, ArrowRight } from 'lucide-react';
import { triggerHaptic } from '../utils/audioFeedback';

interface LoginScreenProps {
  users: User[];
  onLogin: (user: User) => void;
}

export const LoginScreen: React.FC<LoginScreenProps> = ({ users, onLogin }) => {
  const [selectedUser, setSelectedUser] = useState<User | null>(null);
  const [pin, setPin] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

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

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto w-full overflow-y-auto">
      {/* Top Branding */}
      <div className="pt-5 pb-3 text-center">
        <div className="w-14 h-14 rounded-2xl bg-gradient-to-tr from-sky-600 to-cyan-500 mx-auto flex items-center justify-center shadow-lg shadow-sky-950/60 mb-2.5 border border-sky-400/30">
          <Laptop className="w-8 h-8 text-white" />
        </div>
        <h1 className="text-xl font-bold tracking-tight text-white">Compufast</h1>
        <p className="text-xs text-slate-400 mt-0.5">Servicio Técnico y Venta de Cómputo</p>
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
              {selectedUser.role === 'admin' ? 'Administrador' : 'Técnico'}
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
              <p className="text-[11px] text-slate-400 mb-3">Ingresa tu clave PIN de 4 dígitos</p>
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
          /* Profile Cards List */
          <div className="flex flex-col gap-2">
            <div className="flex items-center justify-between px-1 mb-1">
              <span className="text-[11px] font-bold text-slate-400 uppercase tracking-wider">
                Selecciona tu usuario:
              </span>
            </div>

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
                        {user.role === 'admin' ? 'Acceso Administrador' : 'Registro de Servicios y Ventas'}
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
          </div>
        )}
      </div>
    </div>
  );
};
