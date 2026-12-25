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
  fetchLocalByCodeFromFirestore,
  fetchGlobalAppConfig,
  saveGlobalAppConfig,
  fetchUsersFromFirestore,
  deleteLocalAndDataFromFirestore,
} from '../utils/firestoreService';
import {
  APPS_SCRIPT_CODE,
  isValidAppsScriptUrl,
  requestSuperAdminOtp,
  verifySuperAdminOtp,
  sendActivationEmail,
  testAppsScriptConnection,
} from '../utils/emailService';
import { isProtectedLocalCode } from '../utils/storage';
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
  Trash2,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';
import { triggerHaptic } from '../utils/audioFeedback';

export const SUPER_ADMIN_EMAIL = 'juliocporrasp1985@gmail.com';

interface SuperAdminPanelProps {
  appBrandName: string;
  preAuthorizedEmail?: string | null;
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
  preAuthorizedEmail,
  onClose,
}) => {
  const [authEmail, setAuthEmail] = useState<string | null>(() => {
    if (
      preAuthorizedEmail &&
      preAuthorizedEmail.toLowerCase() === SUPER_ADMIN_EMAIL.toLowerCase()
    ) {
      return SUPER_ADMIN_EMAIL.toLowerCase();
    }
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
  const [ownerEmailInput, setOwnerEmailInput] = useState('');
  const [adminUserInput, setAdminUserInput] = useState('');
  const [adminPinInput, setAdminPinInput] = useState('');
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
  const [noticeIsError, setNoticeIsError] = useState(false);
  const [sendingEmailId, setSendingEmailId] = useState<string | null>(null);
  const [confirmDeleteCode, setConfirmDeleteCode] = useState<string | null>(null);
  const [deletingCode, setDeletingCode] = useState<string | null>(null);
  const [emailWebhookUrl, setEmailWebhookUrl] = useState('');
  const [savedWebhookUrl, setSavedWebhookUrl] = useState('');
  const [isEmailSetupOpen, setIsEmailSetupOpen] = useState(false);
  const [copiedScript, setCopiedScript] = useState(false);
  const [savingWebhook, setSavingWebhook] = useState(false);

  const isAuthorized = authEmail === SUPER_ADMIN_EMAIL.toLowerCase();

  useEffect(() => {
    fetchLocalByCodeFromFirestore('COMPUFAST').then((compufastLoc) => {
      if (compufastLoc?.emailWebhookUrl) {
        setEmailWebhookUrl(compufastLoc.emailWebhookUrl);
        setSavedWebhookUrl(compufastLoc.emailWebhookUrl);
      }
    });
  }, []);

  useEffect(() => {
    if (!isAuthorized) return;

    const unsub = subscribeToAllLocalesFirestore((list) => {
      setLocales(list);
    });

    Promise.all([
      fetchGlobalAppConfig(),
      fetchLocalByCodeFromFirestore('COMPUFAST'),
      fetch(getApiUrl('/api/config/public'))
        .then((r) => r.json())
        .catch(() => ({ supportWhatsapp: '' })),
    ]).then(([fsCfg, compufastLoc, apiCfg]) => {
      setSupportWhatsapp(
        compufastLoc?.ownerWhatsapp || apiCfg?.supportWhatsapp || fsCfg.supportWhatsapp || ''
      );
      if (compufastLoc?.emailWebhookUrl) {
        setEmailWebhookUrl(compufastLoc.emailWebhookUrl);
        setSavedWebhookUrl(compufastLoc.emailWebhookUrl);
      }
    });

    return () => unsub();
  }, [isAuthorized]);

  const showTempNotice = (msg: string, isError = false) => {
    setStatusNotice(msg);
    setNoticeIsError(isError);
    setTimeout(() => {
      setStatusNotice(null);
      setNoticeIsError(false);
    }, 4500);
  };

  const handleDirectFirestoreLogin = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = ownerEmailInput.trim().toLowerCase();
    const cleanUser = adminUserInput.trim().toLowerCase();
    const cleanPin = adminPinInput.trim();

    if (cleanEmail !== SUPER_ADMIN_EMAIL.toLowerCase()) {
      setAuthError('El correo de propietario no coincide.');
      return;
    }
    if (!cleanUser || !cleanPin) {
      setAuthError('Ingresa tu usuario y clave de Administrador de COMPUFAST.');
      return;
    }

    setAuthLoading(true);
    setAuthError(null);
    triggerHaptic(30);

    try {
      const storeUsers = await fetchUsersFromFirestore('COMPUFAST');
      const matchedAdmin = storeUsers.find(
        (u) =>
          u.active !== false &&
          u.role === 'admin' &&
          (u.name.trim().toLowerCase() === cleanUser ||
            u.username.trim().toLowerCase() === cleanUser ||
            u.name.trim().toLowerCase().replace(/\s+/g, '_') ===
              cleanUser.replace(/\s+/g, '_'))
      );

      if (!matchedAdmin || matchedAdmin.pin !== cleanPin) {
        setAuthError('Usuario o clave de Administrador COMPUFAST incorrectos.');
        setAuthLoading(false);
        return;
      }

      setAuthEmail(SUPER_ADMIN_EMAIL.toLowerCase());
      triggerHaptic(60);
    } catch {
      setAuthError('No se pudo verificar con Firebase en este momento.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleRequestOtpCode = async () => {
    setOtpLoading(true);
    setAuthError(null);
    setAuthNotice(null);
    triggerHaptic(30);
    try {
      const json = await requestSuperAdminOtp(savedWebhookUrl || emailWebhookUrl);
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
      setAuthError(
        'No se pudo contactar al servidor de correo desde aquí. Usa el acceso directo arriba.'
      );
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
      const json = await verifySuperAdminOtp(
        cleaned,
        savedWebhookUrl || emailWebhookUrl
      );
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

  const handleDeleteLocal = async (local: StoreLocal) => {
    if (isProtectedLocalCode(local.code)) {
      showTempNotice(`La tienda protegida ${local.code} no puede eliminarse.`, true);
      return;
    }
    setDeletingCode(local.code);
    triggerHaptic(55);
    const res = await deleteLocalAndDataFromFirestore(local.code);
    setDeletingCode(null);
    setConfirmDeleteCode(null);

    if (res.ok) {
      setLocales((prev) => prev.filter((item) => item.code !== local.code));
      showTempNotice(`Negocio "${local.name}" (${local.code}) eliminado correctamente.`);
    } else {
      showTempNotice(res.error || 'No se pudo eliminar el negocio.', true);
    }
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
      const json = await sendActivationEmail(
        {
          toEmail: local.ownerEmail,
          storeName: local.name,
          storeCode: local.code,
          activationCode: codeToSend,
          brandName: appBrandName,
        },
        savedWebhookUrl || emailWebhookUrl
      );
      if (json.sent) {
        showTempNotice(`Correo enviado con éxito a ${local.ownerEmail}`);
      } else {
        showTempNotice(json.error || 'No se pudo enviar el correo.', true);
      }
    } catch {
      showTempNotice('Error de conexión al enviar correo.', true);
    } finally {
      setSendingEmailId(null);
    }
  };

  const handleSaveAndTestWebhook = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleaned = emailWebhookUrl.trim();
    if (!cleaned) {
      const compufastLocal =
        locales.find((l) => l.code === 'COMPUFAST') ||
        (await fetchLocalByCodeFromFirestore('COMPUFAST'));
      if (compufastLocal) {
        await saveLocalToFirestore({
          ...compufastLocal,
          emailWebhookUrl: '',
        });
      }
      setSavedWebhookUrl('');
      showTempNotice('Enlace de Apps Script borrado.');
      return;
    }

    if (!isValidAppsScriptUrl(cleaned)) {
      showTempNotice(
        'La URL debe empezar con https://script.google.com/...',
        true
      );
      return;
    }

    setSavingWebhook(true);
    triggerHaptic(35);

    const testRes = await testAppsScriptConnection(cleaned, appBrandName);
    if (!testRes.sent) {
      setSavingWebhook(false);
      showTempNotice(
        testRes.error || 'No se pudo verificar la URL de Google Apps Script.',
        true
      );
      return;
    }

    const compufastLocal =
      locales.find((l) => l.code === 'COMPUFAST') ||
      (await fetchLocalByCodeFromFirestore('COMPUFAST'));
    if (compufastLocal) {
      await saveLocalToFirestore({
        ...compufastLocal,
        emailWebhookUrl: cleaned,
      });
    }
    setSavedWebhookUrl(cleaned);
    setSavingWebhook(false);
    setIsEmailSetupOpen(false);
    triggerHaptic(60);
    showTempNotice(
      `¡Listo! Enlace guardado y correo de prueba enviado a ${SUPER_ADMIN_EMAIL}.`
    );
  };

  const handleSaveSupportWhatsapp = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingConfig(true);
    triggerHaptic(35);
    const cleaned = supportWhatsapp.trim().slice(0, 40);
    let saved = false;

    const compufastLocal =
      locales.find((l) => l.code === 'COMPUFAST') ||
      (await fetchLocalByCodeFromFirestore('COMPUFAST'));
    if (compufastLocal) {
      const okLocal = await saveLocalToFirestore({
        ...compufastLocal,
        ownerWhatsapp: cleaned,
      });
      if (okLocal) saved = true;
    }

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
        // Fallback already saved to Firestore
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
        : 'No se pudo guardar la configuración.'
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
        /* Super-Admin Authentication Gate: Direct Owner+Admin Firestore verification + optional Gmail OTP / Google */
        <div className="flex-1 flex flex-col justify-center items-center p-5 text-center gap-3 overflow-y-auto">
          <div className="w-12 h-12 rounded-2xl bg-slate-900 border border-amber-700/50 flex items-center justify-center text-amber-400 shadow-xl shrink-0">
            <KeyRound className="w-6 h-6" />
          </div>
          <div>
            <h3 className="text-base font-bold text-white">
              Acceso Exclusivo del Propietario
            </h3>
            <p className="text-[11px] text-slate-400 mt-0.5 max-w-xs">
              Ingresa con tu correo de propietario y tus credenciales de Admin principal, o entra directo desde tu tienda COMPUFAST.
            </p>
          </div>

          {authNotice && (
            <div className="bg-emerald-950/80 border border-emerald-700 text-emerald-200 text-xs py-2 px-3 rounded-xl max-w-xs font-medium">
              {authNotice}
            </div>
          )}

          {authError && (
            <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl max-w-xs font-semibold">
              {authError}
            </div>
          )}

          <form
            onSubmit={handleDirectFirestoreLogin}
            className="w-full max-w-xs bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2.5 text-left"
          >
            <div>
              <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                Correo del Propietario
              </label>
              <input
                type="email"
                name="email"
                autoComplete="email"
                required
                value={ownerEmailInput}
                onChange={(e) => setOwnerEmailInput(e.target.value)}
                placeholder="Tu Gmail de propietario"
                className="w-full bg-slate-950 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-amber-500"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                  Usuario COMPUFAST
                </label>
                <input
                  type="text"
                  required
                  value={adminUserInput}
                  onChange={(e) => setAdminUserInput(e.target.value)}
                  placeholder="Usuario admin"
                  className="w-full bg-slate-950 text-white text-xs px-2.5 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">
                  Clave / PIN
                </label>
                <input
                  type="password"
                  required
                  value={adminPinInput}
                  onChange={(e) => setAdminPinInput(e.target.value)}
                  placeholder="Tu clave"
                  className="w-full bg-slate-950 text-amber-300 font-mono font-bold text-xs px-2.5 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-emerald-500"
                />
              </div>
            </div>

            <button
              type="submit"
              disabled={authLoading}
              className="w-full py-2.5 bg-amber-500 hover:bg-amber-400 disabled:opacity-50 text-slate-950 font-black text-xs uppercase rounded-xl shadow cursor-pointer mt-0.5"
            >
              {authLoading ? 'Verificando...' : 'Ingresar a Licencias'}
            </button>
          </form>

          {/* Optional Gmail OTP & Google PC Sign-in */}
          <div className="w-full max-w-xs pt-1 flex flex-col gap-2">
            {!otpSent ? (
              <button
                type="button"
                onClick={handleRequestOtpCode}
                disabled={otpLoading}
                className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 disabled:opacity-50 text-slate-300 font-semibold text-[11px] rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Mail className="w-3.5 h-3.5 text-amber-400" />
                <span>
                  {otpLoading ? 'Enviando código...' : 'O recibir código de 6 dígitos en Gmail'}
                </span>
              </button>
            ) : (
              <form
                onSubmit={handleVerifyOtpCode}
                className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2"
              >
                <input
                  type="text"
                  inputMode="numeric"
                  maxLength={8}
                  required
                  value={otpCode}
                  onChange={(e) => setOtpCode(e.target.value.replace(/\D/g, ''))}
                  placeholder="Código 6 dígitos"
                  className="w-full bg-slate-950 text-amber-300 font-mono font-black tracking-[0.3em] text-sm text-center py-2 rounded-xl border border-slate-700"
                />
                <button
                  type="submit"
                  disabled={otpLoading}
                  className="w-full py-2 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl cursor-pointer"
                >
                  {otpLoading ? 'Verificando...' : 'Confirmar código'}
                </button>
              </form>
            )}

            {!isNativeAndroidApp() && (
              <button
                type="button"
                onClick={handleGoogleSignIn}
                disabled={authLoading}
                className="w-full py-2 px-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 disabled:opacity-50 text-slate-400 font-semibold text-[11px] rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <LogIn className="w-3.5 h-3.5 text-sky-400" />
                <span>O ingresar con ventana Google (PC)</span>
              </button>
            )}
          </div>
        </div>
      ) : (
        /* Authenticated Super-Admin Workspace */
        <div className="flex-1 flex flex-col overflow-hidden">
          {statusNotice && (
            <div
              className={`mx-4 mt-3 py-2 px-3 rounded-xl border text-xs font-semibold ${
                noticeIsError
                  ? 'bg-rose-950/90 border-rose-700 text-rose-200'
                  : 'bg-emerald-950/90 border-emerald-700 text-emerald-200'
              }`}
            >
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

          {/* Free Gmail Apps Script Mailer Configuration (Works in APK & Web with 0 billing) */}
          <div className="mx-4 mt-2 bg-slate-900 border border-slate-800 rounded-2xl overflow-hidden shrink-0">
            <button
              type="button"
              onClick={() => {
                triggerHaptic(20);
                setIsEmailSetupOpen(!isEmailSetupOpen);
              }}
              className="w-full px-3 py-2 flex items-center justify-between text-xs cursor-pointer hover:bg-slate-800/50"
            >
              <div className="flex items-center gap-2">
                <Mail className="w-3.5 h-3.5 text-sky-400" />
                <span className="font-bold text-slate-200">
                  Correos Gratis (Apps Script)
                </span>
              </div>
              <div className="flex items-center gap-1.5">
                <span
                  className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full border ${
                    isValidAppsScriptUrl(savedWebhookUrl)
                      ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                      : 'bg-amber-950 text-amber-300 border-amber-700'
                  }`}
                >
                  {isValidAppsScriptUrl(savedWebhookUrl) ? 'Activo' : 'Configurar'}
                </span>
                {isEmailSetupOpen ? (
                  <ChevronUp className="w-4 h-4 text-slate-400" />
                ) : (
                  <ChevronDown className="w-4 h-4 text-slate-400" />
                )}
              </div>
            </button>

            {isEmailSetupOpen && (
              <form
                onSubmit={handleSaveAndTestWebhook}
                className="px-3 pb-3 pt-1 border-t border-slate-800 flex flex-col gap-2 text-[11px]"
              >
                <ol className="text-slate-300 space-y-1 list-decimal list-inside leading-snug">
                  <li>
                    Entra a <strong className="text-sky-300">script.google.com</strong> con{' '}
                    <span className="text-amber-300">{SUPER_ADMIN_EMAIL}</span> y crea un proyecto nuevo.
                  </li>
                  <li>Borra el contenido y pega el código del botón de abajo.</li>
                  <li>
                    Pulsa <strong>Implementar → Nueva implementación → Aplicación web</strong> (Acceso:{' '}
                    <strong>Cualquier persona</strong>).
                  </li>
                  <li>Pega aquí la URL final (termina en <code className="text-amber-300">/exec</code>):</li>
                </ol>

                <button
                  type="button"
                  onClick={() => {
                    if (navigator.clipboard) {
                      navigator.clipboard.writeText(APPS_SCRIPT_CODE);
                    }
                    setCopiedScript(true);
                    triggerHaptic(25);
                    setTimeout(() => setCopiedScript(false), 2500);
                  }}
                  className="w-full py-1.5 px-3 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  {copiedScript ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-400" />
                      <span>¡Código copiado al portapapeles!</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5" />
                      <span>Copiar código para Google Apps Script</span>
                    </>
                  )}
                </button>

                <div className="flex items-center gap-1.5">
                  <input
                    type="url"
                    value={emailWebhookUrl}
                    onChange={(e) => setEmailWebhookUrl(e.target.value)}
                    placeholder="https://script.google.com/macros/s/.../exec"
                    className="flex-1 bg-slate-950 text-white text-[11px] px-2.5 py-1.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="submit"
                    disabled={savingWebhook}
                    className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white text-[11px] font-bold rounded-xl cursor-pointer shrink-0"
                  >
                    {savingWebhook ? 'Probando...' : 'Guardar y Probar'}
                  </button>
                </div>
              </form>
            )}
          </div>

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
                          <span>Activar</span>
                        </button>
                      )}
                      {status !== 'suspendido' && !isProtectedLocalCode(loc.code) && (
                        <button
                          type="button"
                          onClick={() => handleSetStatus(loc, 'suspendido')}
                          className="flex-1 py-1.5 bg-amber-950/80 hover:bg-amber-900 border border-amber-800 text-amber-300 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                        >
                          <Ban className="w-3.5 h-3.5" />
                          <span>Suspender</span>
                        </button>
                      )}
                      {!isProtectedLocalCode(loc.code) && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(25);
                            setConfirmDeleteCode(
                              confirmDeleteCode === loc.code ? null : loc.code
                            );
                          }}
                          disabled={deletingCode === loc.code}
                          className="py-1.5 px-2.5 bg-rose-950 hover:bg-rose-900 border border-rose-800 text-rose-300 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer shrink-0"
                          title="Eliminar negocio registrado"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Eliminar</span>
                        </button>
                      )}
                    </div>

                    {confirmDeleteCode === loc.code && !isProtectedLocalCode(loc.code) && (
                      <div className="bg-rose-950/70 border border-rose-700/80 rounded-xl p-2.5 flex flex-col gap-2">
                        <p className="text-[11px] text-rose-200 font-semibold leading-snug">
                          ¿Eliminar definitivamente <strong>{loc.name}</strong> ({loc.code}) junto con sus usuarios, movimientos y órdenes?
                        </p>
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteCode(null)}
                            disabled={deletingCode === loc.code}
                            className="px-3 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold rounded-lg cursor-pointer"
                          >
                            Cancelar
                          </button>
                          <button
                            type="button"
                            onClick={() => handleDeleteLocal(loc)}
                            disabled={deletingCode === loc.code}
                            className="px-3 py-1 bg-rose-600 hover:bg-rose-500 disabled:opacity-50 text-white text-[11px] font-black rounded-lg cursor-pointer"
                          >
                            {deletingCode === loc.code ? 'Eliminando...' : 'Sí, eliminar'}
                          </button>
                        </div>
                      </div>
                    )}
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
