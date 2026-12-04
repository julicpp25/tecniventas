import React, { useState, useEffect, useMemo } from 'react';
import { StoreLocal, LicenseStatus } from '../types';
import {
  pickGoogleAccountWithPopup,
  signOutGoogleAuth,
  auth,
  isNativeAndroidApp,
  getApiUrl,
} from '../firebase';
import {
  subscribeToAllLocalesFirestore,
  saveLocalToFirestore,
  fetchGlobalAppConfig,
  saveGlobalAppConfig,
} from '../utils/firestoreService';
import {
  ShieldCheck,
  KeyRound,
  Mail,
  MessageCircle,
  CheckCircle2,
  Ban,
  Clock,
  Search,
  Copy,
  Check,
  X,
  Phone,
  Sparkles,
  LogIn,
  LogOut,
} from 'lucide-react';
import { triggerHaptic } from '../utils/audioFeedback';

export const SUPER_ADMIN_EMAIL = 'juliocporrasp1985@gmail.com';

interface SuperAdminPanelProps {
  appBrandName: string;
  onClose: () => void;
}

function generateUniqueActivationCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const part = (len: number) => {
    let out = '';
    for (let i = 0; i < len; i++) {
      out += chars.charAt(Math.floor(Math.random() * chars.length));
    }
    return out;
  };
  return `TC360-${part(4)}-${part(4)}`;
}

const SA_TOKEN_STORAGE_KEY = 'tc360_sa_token';

export const SuperAdminPanel: React.FC<SuperAdminPanelProps> = ({
  appBrandName,
  onClose,
}) => {
  const [authEmail, setAuthEmail] = useState<string | null>(() => {
    if (auth.currentUser?.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      return auth.currentUser.email.toLowerCase();
    }
    try {
      if (sessionStorage.getItem(SA_TOKEN_STORAGE_KEY)) {
        return SUPER_ADMIN_EMAIL.toLowerCase();
      }
    } catch {
      // Ignore storage errors
    }
    return null;
  });
  const [saToken, setSaToken] = useState<string | null>(() => {
    try {
      return sessionStorage.getItem(SA_TOKEN_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [otpSent, setOtpSent] = useState(false);
  const [otpCode, setOtpCode] = useState('');
  const [otpLoading, setOtpLoading] = useState(false);
  const [authError, setAuthError] = useState<string | null>(null);
  const [authNotice, setAuthNotice] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [locales, setLocales] = useState<StoreLocal[]>([]);
  const [filterTab, setFilterTab] = useState<'pendiente' | 'activo' | 'suspendido' | 'todas'>('pendiente');
  const [searchTerm, setSearchTerm] = useState('');
  const [supportWhatsapp, setSupportWhatsapp] = useState('');
  const [savingConfig, setSavingConfig] = useState(false);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);

  const isAuthorized = authEmail === SUPER_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    if (!isAuthorized) return;

    const unsub = subscribeToAllLocalesFirestore((list) => {
      setLocales(list);
    });

    Promise.all([
      fetchGlobalAppConfig(),
      fetch(getApiUrl('/api/config/public'))
        .then((r) => r.json())
        .catch(() => ({ supportWhatsapp: '' })),
    ]).then(([fsCfg, apiCfg]) => {
      setSupportWhatsapp(apiCfg?.supportWhatsapp || fsCfg.supportWhatsapp || '');
    });

    return () => unsub();
  }, [isAuthorized]);

  const showTempNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 4000);
  };

  const handleRequestOtpCode = async () => {
    setOtpLoading(true);
    setAuthError(null);
    setAuthNotice(null);
    triggerHaptic(30);
    try {
      const resp = await fetch(getApiUrl('/api/superadmin/request-code'), { method: 'POST' });
      const json = await resp.json();
      if (json.sent) {
        setOtpSent(true);
        setAuthNotice(
          `Código de 6 dígitos enviado a ${SUPER_ADMIN_EMAIL}. Revisa tu Gmail.`
        );
        triggerHaptic(50);
      } else {
        setAuthError(json.error || 'No se pudo enviar el código al correo.');
      }
    } catch {
      setAuthError('Error de conexión al solicitar código.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleVerifyOtpCode = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = otpCode.trim();
    if (cleaned.length < 4) {
      setAuthError('Ingresa el código de 6 dígitos recibido en tu Gmail.');
      return;
    }
    setOtpLoading(true);
    setAuthError(null);
    triggerHaptic(35);
    try {
      const resp = await fetch(getApiUrl('/api/superadmin/verify-code'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ code: cleaned }),
      });
      const json = await resp.json();
      if (json.ok && json.token) {
        try {
          sessionStorage.setItem(SA_TOKEN_STORAGE_KEY, json.token);
        } catch {
          // Ignore storage errors
        }
        setSaToken(json.token);
        setAuthEmail(SUPER_ADMIN_EMAIL.toLowerCase());
        setOtpSent(false);
        setOtpCode('');
        triggerHaptic(60);
      } else {
        setAuthError(json.error || 'Código inválido o expirado.');
      }
    } catch {
      setAuthError('Error de conexión al verificar código.');
    } finally {
      setOtpLoading(false);
    }
  };

  const handleGoogleSignIn = async () => {
    setAuthLoading(true);
    setAuthError(null);
    setAuthNotice(null);
    triggerHaptic(30);
    try {
      const account = await pickGoogleAccountWithPopup();
      const email = account.email.trim().toLowerCase();
      if (email !== SUPER_ADMIN_EMAIL.toLowerCase()) {
        await signOutGoogleAuth();
        setAuthEmail(null);
        setAuthError(
          `Acceso denegado para "${account.email}". Solo el propietario (${SUPER_ADMIN_EMAIL}) puede administrar licencias.`
        );
      } else {
        setAuthEmail(email);
        triggerHaptic(60);
      }
    } catch (err: any) {
      setAuthError(
        err?.message || 'No se pudo completar el inicio de sesión con Google.'
      );
    } finally {
      setAuthLoading(false);
    }
  };

  const handleGenerateCode = async (local: StoreLocal) => {
    triggerHaptic(40);
    const code = generateUniqueActivationCode();
    await saveLocalToFirestore({
      ...local,
      activationCode: code,
    });
    showTempNotice(`Código ${code} generado para ${local.name} (${local.code})`);
  };

  const handleSetStatus = async (local: StoreLocal, status: LicenseStatus) => {
    triggerHaptic(45);
    const updated: StoreLocal = {
      ...local,
      licenseStatus: status,
      activationCode:
        status === 'activo' && !local.activationCode
          ? generateUniqueActivationCode()
          : local.activationCode,
      activatedAt: status === 'activo' ? new Date().toISOString() : local.activatedAt,
    };
    await saveLocalToFirestore(updated);
    showTempNotice(
      status === 'activo'
        ? `¡Tienda ${local.name} ACTIVADA!`
        : status === 'suspendido'
        ? `Tienda ${local.name} suspendida.`
        : `Tienda ${local.name} marcada como pendiente.`
    );
  };

  const handleSendActivationEmail = async (local: StoreLocal) => {
    if (!local.ownerEmail) {
      showTempNotice('Esta tienda no tiene correo registrado.');
      return;
    }

    let codeToSend = local.activationCode;
    if (!codeToSend) {
      codeToSend = generateUniqueActivationCode();
      await saveLocalToFirestore({
        ...local,
        activationCode: codeToSend,
      });
    }

    setSendingEmailId(local.code);
    triggerHaptic(35);
    try {
      const resp = await fetch(getApiUrl('/api/email/activation'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          toEmail: local.ownerEmail,
          storeName: local.name,
          storeCode: local.code,
          activationCode: codeToSend,
          brandName: appBrandName,
        }),
      });
      const json = await resp.json();
      if (json.sent) {
        showTempNotice(`Correo enviado con éxito a ${local.ownerEmail}`);
      } else if (json.reason === 'smtp_not_configured') {
        showTempNotice(
          'Falta configurar SMTP_USER y SMTP_APP_PASSWORD en Secrets del servidor. Usa WhatsApp o copia el código.'
        );
      } else {
        showTempNotice(json.error || 'No se pudo enviar el correo.');
      }
    } catch {
      showTempNotice('Error de conexión al enviar correo.');
    } finally {
      setSendingEmailId(null);
    }
  };

  const handleSaveSupportWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    triggerHaptic(35);
    const cleaned = supportWhatsapp.trim();
    let saved = false;

    if (saToken) {
      try {
        const resp = await fetch(getApiUrl('/api/superadmin/config'), {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${saToken}`,
          },
          body: JSON.stringify({ supportWhatsapp: cleaned }),
        });
        const json = await resp.json();
        if (json.ok) saved = true;
      } catch {
        // Fallback to Firestore if signed in with Firebase Auth
      }
    }

    if (auth.currentUser?.email?.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()) {
      const ok = await saveGlobalAppConfig({
        id: 'global',
        supportWhatsapp: cleaned,
      });
      if (ok) saved = true;
    }

    setSavingConfig(false);
    showTempNotice(
      saved
        ? '¡WhatsApp de soporte guardado para todas las tiendas nuevas!'
        : 'No se pudo guardar. Vuelve a iniciar sesión en Super-Admin.'
    );
  };

  const handleCopy = (text: string) => {
    if (navigator.clipboard) {
      navigator.clipboard.writeText(text);
    }
    setCopiedCode(text);
    triggerHaptic(20);
    setTimeout(() => setCopiedCode(null), 2000);
  };

  const counts = useMemo(() => {
    return {
      pendiente: locales.filter((l) => l.licenseStatus === 'pendiente').length,
      activo: locales.filter((l) => (l.licenseStatus || 'activo') === 'activo').length,
      suspendido: locales.filter((l) => l.licenseStatus === 'suspendido').length,
      todas: locales.length,
    };
  }, [locales]);

  const filteredLocales = useMemo(() => {
    const q = searchTerm.trim().toLowerCase();
    return locales.filter((l) => {
      const status = l.licenseStatus || 'activo';
      if (filterTab !== 'todas' && status !== filterTab) return false;
      if (!q) return true;
      return (
        l.name.toLowerCase().includes(q) ||
        l.code.toLowerCase().includes(q) ||
        (l.ownerEmail || '').toLowerCase().includes(q) ||
        (l.ownerWhatsapp || '').toLowerCase().includes(q)
      );
    });
  }, [locales, filterTab, searchTerm]);

  return (
    <div className="fixed inset-0 z-50 bg-slate-950 text-slate-100 flex flex-col max-w-md mx-auto w-full overflow-hidden">
      {/* Header */}
      <div className="p-4 bg-slate-900 border-b border-slate-800 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-amber-500/20 border border-amber-500/40 flex items-center justify-center text-amber-400">
            <ShieldCheck className="w-5 h-5" />
          </div>
          <div>
            <h2 className="text-sm font-black text-white">
              Super-Admin · Licencias
            </h2>
            <p className="text-[10px] text-slate-400">
              Control comercial de {appBrandName}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          className="p-2 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-xl cursor-pointer"
          title="Cerrar panel"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {!isAuthorized ? (
        /* Super-Admin Authentication Gate (Gmail OTP works everywhere + Google Popup on Desktop Web) */
        <div className="flex-1 flex flex-col justify-center items-center p-5 text-center gap-3 overflow-y-auto">
          <div className="w-14 h-14 rounded-3xl bg-slate-900 border border-amber-700/50 flex items-center justify-center text-amber-400 shadow-xl">
            <KeyRound className="w-7 h-7" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">
              Acceso Exclusivo del Propietario
            </h3>
            <p className="text-xs text-slate-400 mt-1 max-w-xs">
              Verifica tu identidad con un código de 6 dígitos enviado a{' '}
              <strong className="text-amber-300">{SUPER_ADMIN_EMAIL}</strong> sin abrir navegadores.
            </p>
          </div>

          {authNotice && (
            <div className="bg-emerald-950/80 border border-emerald-700 text-emerald-200 text-xs py-2 px-3 rounded-xl max-w-xs font-medium">
              {authNotice}
            </div>
          )}

          {authError && (
            <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2.5 px-3 rounded-xl max-w-xs font-semibold">
              {authError}
            </div>
          )}

          {!otpSent ? (
            <button
              type="button"
              onClick={handleRequestOtpCode}
              disabled={otpLoading}
              className="w-full max-w-xs py-3 px-4 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase rounded-xl shadow-lg flex items-center justify-center gap-2 cursor-pointer"
            >
              <Mail className="w-4 h-4" />
              <span>
                {otpLoading
                  ? 'Enviando código...'
                  : 'Enviar código a mi Gmail'}
              </span>
            </button>
          ) : (
            <form
              onSubmit={handleVerifyOtpCode}
              className="w-full max-w-xs bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2.5"
            >
              <label className="text-[10px] font-bold text-amber-400 uppercase block text-left">
                Ingresa el código de 6 dígitos
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={8}
                required
                autoFocus
                value={otpCode}
                onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                placeholder="000000"
                className="w-full bg-slate-950 text-amber-300 font-mono font-black tracking-[0.4em] text-base text-center py-2.5 rounded-xl border border-slate-700 focus:outline-none focus:border-amber-500"
              />
              <button
                type="submit"
                disabled={otpLoading}
                className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-black text-xs uppercase rounded-xl cursor-pointer"
              >
                {otpLoading ? 'Verificando...' : 'Ingresar al Panel'}
              </button>
              <button
                type="button"
                onClick={handleRequestOtpCode}
                disabled={otpLoading}
                className="text-[11px] text-sky-400 hover:text-sky-300 font-semibold cursor-pointer"
              >
                Reenviar código a mi Gmail
              </button>
            </form>
          )}

          {!isNativeAndroidApp() && (
            <div className="w-full max-w-xs pt-2 border-t border-slate-800/80 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="w-full py-2.5 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-700 disabled:opacity-50 text-slate-300 font-bold text-xs rounded-xl flex items-center justify-center gap-2 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-400" />
                <span>
                  {authLoading
                    ? 'Verificando Google...'
                    : 'O ingresar con ventana Google (PC)'}
                </span>
              </button>
            </div>
          )}
        </div>
      ) : (
        /* Authenticated Super-Admin Workspace */
        <div className="flex-1 flex flex-col overflow-hidden">
          {statusNotice && (
            <div className="mx-4 mt-3 py-2 px-3 rounded-xl bg-emerald-950/90 border border-emerald-700 text-emerald-200 text-xs font-semibold">
              {statusNotice}
            </div>
          )}

          {/* Support WhatsApp Config Bar */}
          <form
            onSubmit={handleSaveSupportWhatsapp}
            className="mx-4 mt-3 bg-slate-900 border border-slate-800 rounded-2xl p-3 flex items-center gap-2"
          >
            <Phone className="w-4 h-4 text-emerald-400 shrink-0" />
            <input
              type="tel"
              value={supportWhatsapp}
              onChange={(e) => setSupportWhatsapp(e.target.value)}
              placeholder="Tu WhatsApp de ventas/soporte (Ej: 51987654321)"
              className="flex-1 bg-slate-950 text-white text-xs px-2.5 py-1.5 rounded-xl border border-slate-800 focus:outline-none focus:border-emerald-500"
            />
            <button
              type="submit"
              disabled={savingConfig}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-xl cursor-pointer shrink-0"
            >
              {savingConfig ? '...' : 'Guardar'}
            </button>
          </form>

          {/* Status Filter Tabs */}
          <div className="px-4 pt-3 flex flex-col gap-2 shrink-0">
            <div className="grid grid-cols-4 gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800">
              {(
                [
                  { id: 'pendiente', label: `Pend. (${counts.pendiente})` },
                  { id: 'activo', label: `Act. (${counts.activo})` },
                  { id: 'suspendido', label: `Susp. (${counts.suspendido})` },
                  { id: 'todas', label: `Todas (${counts.todas})` },
                ] as const
              ).map((t) => (
                <button
                  key={t.id}
                  type="button"
                  onClick={() => setFilterTab(t.id)}
                  className={`py-1.5 px-1 rounded-lg text-[10px] font-bold transition-colors cursor-pointer ${
                    filterTab === t.id
                      ? t.id === 'pendiente'
                        ? 'bg-amber-500 text-slate-950'
                        : t.id === 'activo'
                        ? 'bg-emerald-600 text-white'
                        : t.id === 'suspendido'
                        ? 'bg-rose-600 text-white'
                        : 'bg-sky-600 text-white'
                      : 'text-slate-400 hover:text-white'
                  }`}
                >
                  {t.label}
                </button>
              ))}
            </div>

            <div className="relative flex items-center">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3" />
              <input
                type="text"
                value={searchTerm}
                onChange={(e) => setSearchTerm(e.target.value)}
                placeholder="Buscar por tienda, código, correo o WhatsApp..."
                className="w-full bg-slate-900 text-white text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {/* Stores List */}
          <div className="flex-1 overflow-y-auto p-4 flex flex-col gap-3">
            {filteredLocales.length === 0 ? (
              <div className="bg-slate-900/70 border border-slate-800 rounded-2xl p-6 text-center text-xs text-slate-400">
                No hay tiendas registradas en esta categoría.
              </div>
            ) : (
              filteredLocales.map((loc) => {
                const status = loc.licenseStatus || 'activo';
                const cleanWa = (loc.ownerWhatsapp || '').replace(/\D/g, '');
                const waPhone = cleanWa.length === 9 ? `51${cleanWa}` : cleanWa;
                const waMsg =
                  `¡Hola! Tu licencia de *${appBrandName}* para *${loc.name}* (Código Tienda: *${loc.code}*) ha sido generada.\n\n` +
                  `🔑 *Tu Código Único de Activación es:*\n*${loc.activationCode || 'ACTIVADO'}*\n\n` +
                  `Ingresa a la app con tu tienda, usuario y clave e introduce este código para desbloquear todas las funciones.`;
                const waUrl = waPhone
                  ? `https://wa.me/${waPhone}?text=${encodeURIComponent(waMsg)}`
                  : `https://wa.me/?text=${encodeURIComponent(waMsg)}`;

                return (
                  <div
                    key={loc.code}
                    className={`bg-slate-900 border rounded-2xl p-3.5 flex flex-col gap-2.5 ${
                      status === 'pendiente'
                        ? 'border-amber-600/60'
                        : status === 'suspendido'
                        ? 'border-rose-800/60'
                        : 'border-slate-800'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <h4 className="text-sm font-bold text-white truncate">
                            {loc.name}
                          </h4>
                          <span className="text-[10px] font-mono font-black text-amber-300 bg-amber-950/80 border border-amber-800/70 px-1.5 py-0.5 rounded">
                            {loc.code}
                          </span>
                        </div>
                        {loc.ownerEmail && (
                          <p className="text-[11px] text-sky-300 truncate mt-0.5">
                            {loc.ownerEmail}
                          </p>
                        )}
                        {loc.ownerWhatsapp && (
                          <p className="text-[10px] text-emerald-300 mt-0.5">
                            WhatsApp: {loc.ownerWhatsapp}
                          </p>
                        )}
                      </div>

                      <span
                        className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border shrink-0 flex items-center gap-1 ${
                          status === 'pendiente'
                            ? 'bg-amber-950 text-amber-300 border-amber-700'
                            : status === 'suspendido'
                            ? 'bg-rose-950 text-rose-300 border-rose-700'
                            : 'bg-emerald-950 text-emerald-300 border-emerald-700'
                        }`}
                      >
                        {status === 'pendiente' && <Clock className="w-2.5 h-2.5" />}
                        {status === 'activo' && <CheckCircle2 className="w-2.5 h-2.5" />}
                        {status === 'suspendido' && <Ban className="w-2.5 h-2.5" />}
                        {status}
                      </span>
                    </div>

                    {/* Activation Code Display & Copy */}
                    <div className="bg-slate-950 border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between">
                      <div>
                        <span className="text-[9px] font-bold text-slate-400 uppercase block">
                          Código Único de Activación
                        </span>
                        <span className="font-mono font-black text-xs text-amber-300 tracking-wider">
                          {loc.activationCode || 'Sin generar aún'}
                        </span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        {loc.activationCode && (
                          <button
                            type="button"
                            onClick={() => handleCopy(loc.activationCode!)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 rounded-lg cursor-pointer"
                            title="Copiar código"
                          >
                            {copiedCode === loc.activationCode ? (
                              <Check className="w-3.5 h-3.5 text-emerald-400" />
                            ) : (
                              <Copy className="w-3.5 h-3.5" />
                            )}
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => handleGenerateCode(loc)}
                          className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold rounded-lg flex items-center gap-1 cursor-pointer"
                        >
                          <Sparkles className="w-3 h-3" />
                          <span>{loc.activationCode ? 'Regenerar' : 'Generar'}</span>
                        </button>
                      </div>
                    </div>

                    {/* Send & Status Actions */}
                    <div className="grid grid-cols-2 gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleSendActivationEmail(loc)}
                        disabled={!loc.ownerEmail || sendingEmailId === loc.code}
                        className="py-2 px-2 bg-slate-800 hover:bg-slate-700 disabled:opacity-40 text-sky-300 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Mail className="w-3.5 h-3.5" />
                        <span>
                          {sendingEmailId === loc.code ? 'Enviando...' : 'Enviar Correo'}
                        </span>
                      </button>

                      <a
                        href={waUrl}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="py-2 px-2 bg-emerald-700/80 hover:bg-emerald-600 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 no-underline"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>Enviar WhatsApp</span>
                      </a>
                    </div>

                    <div className="flex items-center gap-1.5 pt-0.5">
                      {status !== 'activo' && (
                        <button
                          type="button"
                          onClick={() => handleSetStatus(loc, 'activo')}
                          className="flex-1 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>Activar Directo</span>
                        </button>
                      )}
                      {status !== 'suspendido' && loc.code !== 'COMPUFAST' && (
                        <button
                          type="button"
                          onClick={() => handleSetStatus(loc, 'suspendido')}
                          className="flex-1 py-1.5 bg-rose-950 hover:bg-rose-900 border border-rose-800 text-rose-300 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Suspender</span>
                        </button>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>

          {/* Footer Logout Super-Admin */}
          <div className="p-3 bg-slate-900 border-t border-slate-800 flex items-center justify-between text-[11px]">
            <span className="text-slate-400 truncate">{authEmail}</span>
            <button
              type="button"
              onClick={async () => {
                try {
                  sessionStorage.removeItem(SA_TOKEN_STORAGE_KEY);
                } catch {
                  // Ignore storage errors
                }
                setSaToken(null);
                await signOutGoogleAuth();
                setAuthEmail(null);
              }}
              className="text-rose-400 hover:text-rose-300 font-bold flex items-center gap-1 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Salir</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
