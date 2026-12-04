import React, { useState } from 'react';
import { StoreLocal, User } from '../types';
import {
  Lock,
  KeyRound,
  CheckCircle2,
  LogOut,
  MessageCircle,
  Mail,
  Store,
  RefreshCw,
  ShieldAlert,
} from 'lucide-react';
import { triggerHaptic } from '../utils/audioFeedback';

interface PendingActivationScreenProps {
  activeLocal: StoreLocal;
  currentUser: User;
  appBrandName: string;
  supportWhatsapp: string;
  welcomeEmailStatus?: 'sending' | 'sent' | 'not_configured' | 'error' | null;
  welcomeEmailError?: string | null;
  onResendWelcomeEmail?: () => Promise<void>;
  onActivateWithCode: (code: string) => Promise<{ ok: boolean; message?: string }>;
  onRefreshStatus: () => Promise<void>;
  onLogout: () => void;
}

export const PendingActivationScreen: React.FC<PendingActivationScreenProps> = ({
  activeLocal,
  currentUser,
  appBrandName,
  supportWhatsapp,
  welcomeEmailStatus,
  welcomeEmailError,
  onResendWelcomeEmail,
  onActivateWithCode,
  onRefreshStatus,
  onLogout,
}) => {
  const [activationInput, setActivationInput] = useState('');
  const [loading, setLoading] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [resendingEmail, setResendingEmail] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  const isSuspended = activeLocal.licenseStatus === 'suspendido';
  const contactEmail = activeLocal.ownerEmail || currentUser.email || '';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = activationInput.trim().toUpperCase();
    if (!cleaned || cleaned.length < 4) {
      setErrorMsg('Ingresa el código único de activación que recibiste.');
      return;
    }

    setLoading(true);
    setErrorMsg(null);
    triggerHaptic(35);

    const res = await onActivateWithCode(cleaned);
    setLoading(false);

    if (res.ok) {
      triggerHaptic(70);
      setSuccessMsg('¡Cuenta activada correctamente! Desbloqueando sistema...');
    } else {
      triggerHaptic(90);
      setErrorMsg(
        res.message || 'Código inválido o aún no asignado para esta tienda.'
      );
    }
  };

  const handleRefresh = async () => {
    setRefreshing(true);
    triggerHaptic(25);
    await onRefreshStatus();
    setRefreshing(false);
  };

  const handleResend = async () => {
    if (!onResendWelcomeEmail) return;
    setResendingEmail(true);
    triggerHaptic(25);
    await onResendWelcomeEmail();
    setResendingEmail(false);
  };

  const cleanSupportPhone = (supportWhatsapp || '').replace(/\D/g, '');
  const supportPhoneFormatted =
    cleanSupportPhone.length === 9 ? `51${cleanSupportPhone}` : cleanSupportPhone;
  const whatsappRequestText =
    `Hola, acabo de registrar mi tienda en *${appBrandName}* y solicito mi código de activación:\n` +
    `• *Código de Tienda:* ${activeLocal.code}\n` +
    `• *Negocio:* ${activeLocal.name}\n` +
    (contactEmail ? `• *Correo:* ${contactEmail}\n` : '') +
    `• *Usuario:* ${currentUser.name}`;

  const whatsappUrl = supportPhoneFormatted
    ? `https://wa.me/${supportPhoneFormatted}?text=${encodeURIComponent(whatsappRequestText)}`
    : `https://wa.me/?text=${encodeURIComponent(whatsappRequestText)}`;

  return (
    <div className="min-h-full bg-slate-950 text-slate-100 flex flex-col justify-between p-4 max-w-md mx-auto w-full overflow-y-auto">
      {/* Top Status Banner */}
      <div className="pt-3 pb-2 text-center">
        <div
          className={`w-14 h-14 rounded-2xl mx-auto flex items-center justify-center shadow-lg mb-3 border ${
            isSuspended
              ? 'bg-rose-950/90 border-rose-700 text-rose-400'
              : 'bg-amber-950/90 border-amber-700 text-amber-400'
          }`}
        >
          {isSuspended ? (
            <ShieldAlert className="w-7 h-7" />
          ) : (
            <Lock className="w-7 h-7" />
          )}
        </div>

        <h1 className="text-lg font-black text-white">
          {isSuspended ? 'Licencia Suspendida' : 'Activación Pendiente'}
        </h1>
        <p className="text-xs text-slate-400 mt-1 px-2">
          {isSuspended
            ? 'El acceso de esta tienda fue suspendido temporalmente. Contacta al administrador del sistema.'
            : 'Tu registro fue enviado correctamente. Ingresa el código único de activación para desbloquear todas las funciones.'}
        </p>
      </div>

      {/* Main Activation Card */}
      <div className="flex-1 flex flex-col justify-center my-auto py-2 gap-3">
        {/* Welcome Email Notification Notice */}
        {(welcomeEmailStatus === 'sending' || resendingEmail) && contactEmail && (
          <div className="bg-sky-950/70 border border-sky-800/80 rounded-2xl p-3 flex items-center gap-2.5 text-xs text-sky-200">
            <RefreshCw className="w-4 h-4 text-sky-400 shrink-0 animate-spin" />
            <span>
              Enviando correo de bienvenida a <strong>{contactEmail}</strong>...
            </span>
          </div>
        )}

        {welcomeEmailStatus === 'sent' && !resendingEmail && contactEmail && (
          <div className="bg-emerald-950/70 border border-emerald-800/80 rounded-2xl p-3 flex items-start justify-between gap-2 text-xs text-emerald-200">
            <div className="flex items-start gap-2.5">
              <Mail className="w-4 h-4 text-emerald-400 shrink-0 mt-0.5" />
              <div>
                <strong className="block text-emerald-300">
                  ¡Correo de bienvenida enviado!
                </strong>
                <span>
                  Enviamos tus datos de acceso a <strong>{contactEmail}</strong> (revisa Recibidos o Spam).
                </span>
              </div>
            </div>
            {onResendWelcomeEmail && (
              <button
                type="button"
                onClick={handleResend}
                className="text-[10px] font-bold text-emerald-300 underline shrink-0 cursor-pointer"
              >
                Reenviar
              </button>
            )}
          </div>
        )}

        {(welcomeEmailStatus === 'error' || welcomeEmailStatus === 'not_configured') &&
          !resendingEmail &&
          contactEmail && (
            <div className="bg-amber-950/70 border border-amber-700/80 rounded-2xl p-3 flex flex-col gap-2 text-xs text-amber-200">
              <div className="flex items-start gap-2.5">
                <Mail className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                <div>
                  <strong className="block text-amber-300">
                    No llegó el correo automático
                  </strong>
                  <span>
                    {welcomeEmailError ||
                      `Tu tienda quedó guardada con el ID ${activeLocal.code}, aunque el servidor no pudo enviar el correo ahora.`}
                  </span>
                </div>
              </div>
              {onResendWelcomeEmail && (
                <button
                  type="button"
                  onClick={handleResend}
                  className="self-end px-3 py-1.5 bg-amber-600 hover:bg-amber-500 text-slate-950 font-bold text-[11px] rounded-xl cursor-pointer"
                >
                  Reintentar envío de correo
                </button>
              )}
            </div>
          )}

        {/* Store Identifier Summary */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[10px] font-bold text-slate-400 uppercase flex items-center gap-1">
              <Store className="w-3.5 h-3.5 text-amber-400" />
              Identificador de tu Tienda
            </span>
            <span
              className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                isSuspended
                  ? 'bg-rose-950 text-rose-300 border-rose-800'
                  : 'bg-amber-950 text-amber-300 border-amber-700'
              }`}
            >
              {isSuspended ? 'Suspendida' : 'Pendiente'}
            </span>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
            <div>
              <span className="text-xs font-bold text-white block">
                {activeLocal.name}
              </span>
              <span className="text-[11px] font-mono font-black text-amber-300">
                ID: {activeLocal.code}
              </span>
              {contactEmail && (
                <span className="text-[10px] text-slate-400 block mt-0.5">
                  {contactEmail}
                </span>
              )}
            </div>
            <button
              type="button"
              onClick={handleRefresh}
              disabled={refreshing}
              className="p-2 bg-slate-800 hover:bg-slate-700 text-sky-400 rounded-xl border border-slate-700 cursor-pointer"
              title="Verificar estado ahora"
            >
              <RefreshCw className={`w-4 h-4 ${refreshing ? 'animate-spin' : ''}`} />
            </button>
          </div>
        </div>

        {/* Code Entry Form */}
        <form
          onSubmit={handleSubmit}
          className="bg-slate-900 border border-slate-800 rounded-3xl p-4 flex flex-col gap-3 shadow-xl"
        >
          <div>
            <label className="text-[10px] font-bold text-sky-400 uppercase tracking-wider block mb-1">
              Ingresa tu Código Único de Activación
            </label>
            <div className="relative flex items-center">
              <KeyRound className="w-4 h-4 text-amber-400 absolute left-3 pointer-events-none" />
              <input
                type="text"
                required
                value={activationInput}
                onChange={(e) => {
                  setActivationInput(e.target.value.toUpperCase());
                  setErrorMsg(null);
                }}
                placeholder="Ej: TC360-XXXX-XXXX"
                className="w-full bg-slate-950 text-amber-300 font-mono font-black uppercase tracking-wider text-sm pl-9 pr-3 py-3 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {errorMsg && (
            <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center font-semibold">
              {errorMsg}
            </div>
          )}

          {successMsg && (
            <div className="bg-emerald-950/90 border border-emerald-800 text-emerald-300 text-xs py-2 px-3 rounded-xl text-center font-semibold">
              {successMsg}
            </div>
          )}

          <button
            type="submit"
            disabled={loading}
            className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs uppercase rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer"
          >
            <CheckCircle2 className="w-4 h-4" />
            <span>{loading ? 'Verificando Código...' : 'Activar mi Cuenta'}</span>
          </button>
        </form>

        {/* Request Activation via WhatsApp */}
        <a
          href={whatsappUrl}
          target="_blank"
          rel="noopener noreferrer"
          className="w-full py-3 px-4 bg-slate-900 hover:bg-slate-800 border border-emerald-700/60 text-emerald-300 font-bold text-xs rounded-2xl flex items-center justify-center gap-2 no-underline transition-colors"
        >
          <MessageCircle className="w-4 h-4 text-emerald-400" />
          <span>Solicitar Código de Activación por WhatsApp</span>
        </a>
      </div>

      {/* Footer Logout */}
      <div className="pt-2 pb-1 text-center">
        <button
          type="button"
          onClick={onLogout}
          className="inline-flex items-center gap-1.5 text-xs font-bold text-rose-400 hover:text-rose-300 py-2 px-4 rounded-xl bg-rose-950/40 border border-rose-900/60 cursor-pointer"
        >
          <LogOut className="w-3.5 h-3.5" />
          <span>Cerrar Sesión / Cambiar Tienda</span>
        </button>
      </div>
    </div>
  );
};
