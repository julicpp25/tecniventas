import React from 'react';
import { User, StoreLocal } from '../types';
import { LogOut, Laptop, Wifi, WifiOff, ShieldCheck } from 'lucide-react';

interface HeaderProps {
  currentUser: User;
  activeLocal: StoreLocal;
  onLogout: () => void;
  onOpenSuperAdmin?: () => void;
  isOnline: boolean;
  currency: string;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  activeLocal,
  onLogout,
  onOpenSuperAdmin,
  isOnline,
  currency,
}) => {
  return (
    <header className="bg-slate-900 text-white px-4 py-3 border-b border-slate-800 shrink-0">
      <div className="flex items-center justify-between gap-2">
        {/* Brand & Store Local Name */}
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-600 to-cyan-500 flex items-center justify-center shadow-md shadow-sky-950/40 shrink-0">
            <Laptop className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <h1 className="text-sm sm:text-base font-bold tracking-tight text-white leading-none truncate max-w-[140px]">
                {activeLocal.name || 'Compufast'}
              </h1>
              <span className="text-[9px] font-mono font-bold text-amber-300 bg-amber-950/80 px-1.5 py-0.5 rounded border border-amber-800/60 leading-none shrink-0">
                {activeLocal.code}
              </span>
              <span className="text-[10px] font-semibold text-sky-400 bg-sky-950/80 px-1.5 py-0.5 rounded border border-sky-800/60 leading-none shrink-0 hidden sm:inline">
                {currency}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-tight mt-0.5 flex items-center gap-1">
              <span
                className={`w-1.5 h-1.5 rounded-full ${
                  isOnline ? 'bg-emerald-400 animate-pulse' : 'bg-amber-400'
                }`}
              />
              <span>{isOnline ? 'Nube en Tiempo Real' : 'Modo Sin Internet'}</span>
            </p>
          </div>
        </div>

        {/* User Profile Info, Super-Admin Shortcut (COMPUFAST Admin only) & Logout */}
        <div className="flex items-center gap-1.5 shrink-0">
          {onOpenSuperAdmin && (
            <button
              type="button"
              onClick={onOpenSuperAdmin}
              className="flex items-center gap-1 px-2 py-1.5 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/50 text-amber-300 text-[10px] font-bold rounded-xl transition-colors cursor-pointer"
              title="Panel Super-Admin de Licencias"
            >
              <ShieldCheck className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden xs:inline">Licencias</span>
            </button>
          )}

          <div
            className="flex items-center gap-1 text-[11px] text-slate-400 hidden sm:flex"
            title={isOnline ? 'Sincronizado en tiempo real' : 'Modo sin conexión'}
          >
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
          </div>

          <div className="flex items-center gap-2 bg-slate-800/90 pl-2 pr-1 py-1 rounded-xl border border-slate-700/70">
            <div className="flex items-center gap-1.5">
              <div
                className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold text-white shadow-inner"
                style={{ backgroundColor: currentUser.color || '#0284c7' }}
              >
                {currentUser.name.charAt(0).toUpperCase()}
              </div>
              <div className="text-left">
                <span className="text-xs font-medium text-slate-200 block leading-tight max-w-[85px] truncate">
                  {currentUser.name.split(' ')[0]}
                </span>
                <span className="text-[10px] text-sky-400 block leading-none font-semibold">
                  {currentUser.role === 'admin' ? 'Admin' : 'Técnico'}
                </span>
              </div>
            </div>

            <button
              onClick={onLogout}
              className="flex items-center gap-1 px-2 py-1 bg-rose-950/80 hover:bg-rose-900 border border-rose-800 text-rose-300 text-xs font-bold rounded-lg transition-colors ml-1 cursor-pointer"
              title="Cerrar sesión"
            >
              <LogOut className="w-3.5 h-3.5 text-rose-400" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      </div>
    </header>
  );
};
