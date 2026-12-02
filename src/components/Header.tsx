import React from 'react';
import { User } from '../types';
import { LogOut, Laptop, Smartphone, Monitor, Wifi, WifiOff, FileSpreadsheet, ExternalLink } from 'lucide-react';

interface HeaderProps {
  currentUser: User;
  onLogout: () => void;
  isPhoneFrame: boolean;
  onTogglePhoneFrame: () => void;
  isOnline: boolean;
  currency: string;
  onOpenApkModal: () => void;
  spreadsheetUrl?: string;
}

export const Header: React.FC<HeaderProps> = ({
  currentUser,
  onLogout,
  isPhoneFrame,
  onTogglePhoneFrame,
  isOnline,
  currency,
  onOpenApkModal,
  spreadsheetUrl,
}) => {
  return (
    <header className="bg-slate-900 text-white px-4 py-3 border-b border-slate-800 shrink-0">
      <div className="flex items-center justify-between gap-2">
        {/* Brand & Store Name */}
        <div className="flex items-center gap-2.5">
          <div className="w-9 h-9 rounded-xl bg-gradient-to-tr from-sky-600 to-cyan-500 flex items-center justify-center shadow-md shadow-sky-950/40">
            <Laptop className="w-5 h-5 text-white" />
          </div>
          <div>
            <div className="flex items-center gap-1.5">
              <h1 className="text-base font-bold tracking-tight text-white leading-none">Compufast</h1>
              <span className="text-[10px] font-semibold text-sky-400 bg-sky-950/80 px-1.5 py-0.5 rounded border border-sky-800/60 leading-none">
                {currency}
              </span>
            </div>
            <p className="text-[11px] text-slate-400 leading-tight mt-0.5">Servicio y Venta de Cómputo</p>
          </div>
        </div>

        {/* Right controls: Online status, Device frame toggle, User badge & Logout */}
        <div className="flex items-center gap-2">
          {/* Connection status indicator */}
          <div
            className="flex items-center gap-1 text-[11px] text-slate-400 hidden sm:flex"
            title={isOnline ? 'Conexión activa' : 'Modo sin conexión (guarda local)'}
          >
            {isOnline ? (
              <Wifi className="w-3.5 h-3.5 text-emerald-400" />
            ) : (
              <WifiOff className="w-3.5 h-3.5 text-amber-400" />
            )}
          </div>

          {/* Google Sheet Live View button (Admin only) */}
          {currentUser.role === 'admin' && spreadsheetUrl && (
            <a
              href={spreadsheetUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1 text-[11px] font-bold text-emerald-300 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800/80 px-2 py-1 rounded-lg transition-colors"
              title="Abrir Google Sheet en tiempo real"
            >
              <FileSpreadsheet className="w-3.5 h-3.5 text-emerald-400" />
              <span className="hidden xs:inline">Sheet</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
            </a>
          )}

          {/* APK Android button */}
          <button
            onClick={onOpenApkModal}
            className="flex items-center gap-1 text-[11px] font-bold text-sky-300 bg-sky-950/80 hover:bg-sky-900 border border-sky-800/80 px-2 py-1 rounded-lg transition-colors cursor-pointer"
            title="Instalador y Compilación APK para Celular"
          >
            <Smartphone className="w-3.5 h-3.5 text-sky-400" />
            <span className="hidden xs:inline">APK</span>
          </button>

          {/* Device Frame View Switcher (for desktop testing) */}
          <button
            onClick={onTogglePhoneFrame}
            className="hidden md:flex items-center gap-1 text-xs text-slate-400 hover:text-white bg-slate-800/80 hover:bg-slate-800 px-2.5 py-1.5 rounded-lg border border-slate-700/60 transition-colors"
            title={isPhoneFrame ? 'Ver en ancho completo' : 'Ver en marco de celular'}
          >
            {isPhoneFrame ? (
              <>
                <Monitor className="w-3.5 h-3.5" />
                <span>Expandir</span>
              </>
            ) : (
              <>
                <Smartphone className="w-3.5 h-3.5 text-sky-400" />
                <span>Vista Celular</span>
              </>
            )}
          </button>

          {/* User Profile Info & Logout */}
          <div className="flex items-center gap-2 bg-slate-800/90 pl-2 pr-1 py-1 rounded-xl border border-slate-700/70">
            <div className="flex items-center gap-1.5">
              <div
                className="w-6 h-6 rounded-lg flex items-center justify-center text-xs font-bold text-white shadow-inner"
                style={{ backgroundColor: currentUser.color || '#0284c7' }}
              >
                {currentUser.name.charAt(0)}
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
