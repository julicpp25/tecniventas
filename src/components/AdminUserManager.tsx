import React, { useState, useRef } from 'react';
import {
  User,
  Role,
  StoreLocal,
  RubroPresetId,
  Transaction,
  ServiceOrder,
  Product,
  ShiftRecord,
  BackupPayload,
} from '../types';
import { triggerHaptic } from '../utils/audioFeedback';
import { MANDATORY_LEGAL_TEXT } from '../utils/orderPdfGenerator';
import { RUBRO_PRESETS, getRubroPreset, resolveLegalClause } from '../utils/rubroPresets';
import {
  buildBackupPayload,
  exportBackupJSON,
  validateBackupJSON,
  getDailyAutoBackups,
  exportEnhancedCSV,
} from '../utils/backupService';
import { openDeviceVoiceSettings } from '../utils/offlineVoice';
import {
  UserPlus,
  Edit2,
  Trash2,
  ShieldCheck,
  Wrench,
  KeyRound,
  X,
  Check,
  Eye,
  EyeOff,
  Store,
  MessageCircle,
  Mail,
  FileText,
  RotateCcw,
  Download,
  Upload,
  MicOff,
  Wallet,
  Settings2,
} from 'lucide-react';

interface AdminUserManagerProps {
  users: User[];
  currentUser: User;
  activeLocal: StoreLocal;
  appBrandName?: string;
  transactions?: Transaction[];
  serviceOrders?: ServiceOrder[];
  products?: Product[];
  shifts?: ShiftRecord[];
  onSaveUser: (user: User) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
  onUpdateLocalName?: (newName: string) => Promise<void>;
  onUpdateLocalSettings?: (patch: Partial<StoreLocal>) => Promise<void>;
  onUpdateAppBrandName?: (newBrand: string) => void;
  onUpdateCustomOrderText?: (newText: string) => Promise<void>;
  onRestoreBackup?: (payload: BackupPayload, mode: 'merge' | 'replace') => Promise<void>;
  onOpenSuperAdmin?: () => void;
}

const USER_COLORS = [
  '#0284c7', // Sky
  '#10b981', // Emerald
  '#8b5cf6', // Violet
  '#f59e0b', // Amber
  '#ec4899', // Pink
  '#06b6d4', // Cyan
  '#ef4444', // Red
  '#6366f1', // Indigo
];

export const AdminUserManager: React.FC<AdminUserManagerProps> = ({
  users,
  currentUser,
  activeLocal,
  appBrandName = 'TecniControl 360',
  transactions = [],
  serviceOrders = [],
  products = [],
  shifts = [],
  onSaveUser,
  onDeleteUser,
  onUpdateLocalName,
  onUpdateLocalSettings,
  onUpdateAppBrandName,
  onUpdateCustomOrderText,
  onRestoreBackup,
  onOpenSuperAdmin,
}) => {
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [showPins, setShowPins] = useState<Record<string, boolean>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Full Business Settings modal state
  const [isEditingLocalName, setIsEditingLocalName] = useState(false);
  const [localNameInput, setLocalNameInput] = useState(activeLocal.name);
  const [brandNameInput, setBrandNameInput] = useState(appBrandName);
  const [telefonoInput, setTelefonoInput] = useState(activeLocal.telefono || '');
  const [direccionInput, setDireccionInput] = useState(activeLocal.direccion || '');
  const [diasAbandonoInput, setDiasAbandonoInput] = useState(String(activeLocal.diasAbandono || 30));
  const [rubroInput, setRubroInput] = useState<RubroPresetId>(activeLocal.rubroPreset || 'computo');
  const [stockMinDefaultInput, setStockMinDefaultInput] = useState(
    String(activeLocal.stockUmbralDefault ?? 3)
  );
  const [allowMinorExpensesInput, setAllowMinorExpensesInput] = useState(
    Boolean(activeLocal.allowTechMinorExpenses)
  );
  const [customOrderTextInput, setCustomOrderTextInput] = useState(
    activeLocal.clausulaAbandono || activeLocal.customOrderText || MANDATORY_LEGAL_TEXT
  );

  // Backup / Restore state (Owner/Admin only)
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [restorePreview, setRestorePreview] = useState<BackupPayload | null>(null);
  const [restoreMode, setRestoreMode] = useState<'merge' | 'replace'>('merge');
  const [restoreBusy, setRestoreBusy] = useState(false);
  const [showVoiceGuide, setShowVoiceGuide] = useState(false);

  // Form states
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [showFormPin, setShowFormPin] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('tecnico');
  const [puedeRegistrarEgresos, setPuedeRegistrarEgresos] = useState(false);
  const [color, setColor] = useState(USER_COLORS[1]);
  const [active, setActive] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const openCreateModal = () => {
    triggerHaptic(30);
    setEditingUser(null);
    setIsCreating(true);
    setName('');
    setPin('');
    setShowFormPin(false);
    setEmail('');
    setRole('tecnico');
    setPuedeRegistrarEgresos(false);
    setColor(USER_COLORS[users.length % USER_COLORS.length]);
    setActive(true);
    setErrorMsg(null);
  };

  const openEditModal = (u: User) => {
    triggerHaptic(30);
    setIsCreating(false);
    setEditingUser(u);
    setName(u.name);
    setPin(u.pin);
    setShowFormPin(false);
    setEmail(u.email || '');
    setRole(u.role);
    setPuedeRegistrarEgresos(Boolean(u.puedeRegistrarEgresos));
    setColor(u.color || USER_COLORS[0]);
    setActive(u.active !== false);
    setErrorMsg(null);
  };

  const closeModal = () => {
    setEditingUser(null);
    setIsCreating(false);
    setErrorMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const cleanPin = pin.trim();
    const cleanEmail = email.trim().toLowerCase();

    if (!cleanName) {
      setErrorMsg('Ingresa el nombre del usuario o técnico');
      return;
    }
    if (cleanPin.length < 4 || cleanPin.length > 32) {
      setErrorMsg('La clave debe tener entre 4 y 32 caracteres (recomendado 6 o más)');
      return;
    }
    if (cleanEmail && (!cleanEmail.includes('@') || cleanEmail.length > 150)) {
      setErrorMsg('Ingresa un correo válido para recuperación');
      return;
    }

    const userObj: User = {
      id: editingUser
        ? editingUser.id
        : `user_${activeLocal.code}_${Date.now()}_${Math.random().toString(36).substring(2, 5)}`,
      localId: activeLocal.code,
      name: cleanName,
      username: cleanName.toLowerCase().replace(/\s+/g, '_'),
      pin: cleanPin,
      role,
      color,
      active,
      ...(role !== 'admin' ? { puedeRegistrarEgresos } : {}),
      ...(cleanEmail ? { email: cleanEmail } : {}),
    };

    triggerHaptic(50);
    await onSaveUser(userObj);
    closeModal();
    setStatusMsg(editingUser ? `¡Actualizado: ${cleanName}!` : `¡Agregado: ${cleanName}!`);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleConfirmDelete = async () => {
    if (!deletingUser) return;
    triggerHaptic(60);
    await onDeleteUser(deletingUser.id);
    const deletedName = deletingUser.name;
    setDeletingUser(null);
    setStatusMsg(`Usuario "${deletedName}" eliminado de este local.`);
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleSaveLocalName = async (e: React.FormEvent) => {
    e.preventDefault();
    const clean = localNameInput.trim();
    const cleanBrand = brandNameInput.trim() || 'TecniControl 360';
    const cleanOrderText = customOrderTextInput.trim().slice(0, 1100) || MANDATORY_LEGAL_TEXT;
    const dias = Math.max(1, Math.min(365, Math.round(Number(diasAbandonoInput) || 30)));
    const minStock = Math.max(0, Math.round(Number(stockMinDefaultInput) || 3));
    if (!clean) return;
    triggerHaptic(40);
    if (onUpdateLocalSettings) {
      await onUpdateLocalSettings({
        name: clean,
        telefono: telefonoInput.trim(),
        direccion: direccionInput.trim(),
        diasAbandono: dias,
        clausulaAbandono: cleanOrderText,
        customOrderText: cleanOrderText.slice(0, 1000),
        rubroPreset: rubroInput,
        stockUmbralDefault: minStock,
        allowTechMinorExpenses: allowMinorExpensesInput,
      });
    } else {
      if (onUpdateLocalName) await onUpdateLocalName(clean);
      if (onUpdateCustomOrderText) await onUpdateCustomOrderText(cleanOrderText.slice(0, 1000));
    }
    if (onUpdateAppBrandName) {
      onUpdateAppBrandName(cleanBrand);
    }
    setIsEditingLocalName(false);
    setStatusMsg('¡Configuración de negocio guardada!');
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleCreateManualBackup = async () => {
    triggerHaptic(40);
    const payload = buildBackupPayload({
      local: activeLocal,
      transactions,
      serviceOrders,
      products,
      shifts,
      users,
    });
    const res = await exportBackupJSON(payload);
    setStatusMsg(res === 'shared' ? '¡Copia lista para compartir!' : '¡Copia JSON descargada!');
    setTimeout(() => setStatusMsg(null), 3000);
  };

  const handleBackupFileSelected = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const check = validateBackupJSON(String(reader.result || ''));
      if (!check.ok || !check.payload) {
        setStatusMsg(check.error || 'Archivo de respaldo inválido.');
        setTimeout(() => setStatusMsg(null), 3500);
        return;
      }
      setRestorePreview(check.payload);
      setRestoreMode('merge');
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const autoBackups = currentUser.role === 'admin' ? getDailyAutoBackups(activeLocal.code) : [];
  const activePresetInfo = getRubroPreset(activeLocal.rubroPreset);
  const clausePreview = resolveLegalClause({
    ...activeLocal,
    name: localNameInput || activeLocal.name,
    diasAbandono: Number(diasAbandonoInput) || 30,
    clausulaAbandono: customOrderTextInput,
    rubroPreset: rubroInput,
  });

  const toggleShowPin = (id: string) => {
    setShowPins((prev) => ({ ...prev, [id]: !prev[id] }));
  };

  const adminsCount = users.filter((u) => u.role === 'admin' && u.active !== false).length;

  const inviteWhatsAppUrl = `https://wa.me/?text=${encodeURIComponent(
    `Hola, para ingresar al sistema *${appBrandName}* de *${activeLocal.name}* en tu celular:\n1. Abre la app y toca "Tengo una cuenta"\n2. Código de Tienda: *${activeLocal.code}*\n3. Escribe tu usuario e ingresa tu clave.`
  )}`;

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
      {/* Header */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/40 sticky top-0 z-10 backdrop-blur-md">
        <div className="flex items-center justify-between">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Personal del Local ({activeLocal.code})
            </h2>
            <p className="text-[11px] text-slate-400">
              Admins y técnicos exclusivos de {activeLocal.name}
            </p>
          </div>
          <button
            onClick={openCreateModal}
            className="flex items-center gap-1.5 px-3 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl shadow-lg shadow-sky-950/50 transition-colors cursor-pointer"
          >
            <UserPlus className="w-4 h-4" />
            <span>Nuevo</span>
          </button>
        </div>

        {statusMsg && (
          <div className="mt-2.5 py-1.5 px-3 rounded-xl bg-emerald-950/90 border border-emerald-800/80 text-emerald-300 text-xs font-medium flex items-center justify-between animate-in fade-in">
            <span>{statusMsg}</span>
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col gap-3 max-w-md mx-auto w-full">
        {/* Super-Admin Licenses Shortcut (Only visible to COMPUFAST Admin) */}
        {onOpenSuperAdmin && (
          <div className="bg-gradient-to-r from-amber-950/70 to-slate-900 border border-amber-600/60 rounded-2xl p-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <span className="text-[10px] font-black uppercase text-amber-400 block">
                Propietario del Sistema
              </span>
              <h3 className="text-xs font-bold text-white">
                Panel Super-Admin · Licencias
              </h3>
              <p className="text-[10px] text-slate-300">
                Aprueba tiendas nuevas y genera códigos de activación
              </p>
            </div>
            <button
              type="button"
              onClick={onOpenSuperAdmin}
              className="px-3 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl shrink-0 cursor-pointer shadow"
            >
              Abrir
            </button>
          </div>
        )}

        {/* Local Identity & Code Card */}
        <div className="bg-slate-900 border border-amber-800/60 rounded-2xl p-3.5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <div className="w-9 h-9 rounded-xl bg-amber-950 border border-amber-700/70 flex items-center justify-center text-amber-400">
                <Store className="w-5 h-5" />
              </div>
              <div>
                <span className="text-[10px] font-bold uppercase text-amber-400 block">
                  Tienda Activa · {appBrandName}
                </span>
                <h3 className="text-sm font-bold text-white">{activeLocal.name}</h3>
              </div>
            </div>
            {(onUpdateLocalName || onUpdateLocalSettings) && (
              <button
                type="button"
                onClick={() => {
                  setLocalNameInput(activeLocal.name);
                  setBrandNameInput(appBrandName);
                  setTelefonoInput(activeLocal.telefono || '');
                  setDireccionInput(activeLocal.direccion || '');
                  setDiasAbandonoInput(String(activeLocal.diasAbandono || 30));
                  setRubroInput(activeLocal.rubroPreset || 'computo');
                  setStockMinDefaultInput(String(activeLocal.stockUmbralDefault ?? 3));
                  setAllowMinorExpensesInput(Boolean(activeLocal.allowTechMinorExpenses));
                  setCustomOrderTextInput(
                    activeLocal.clausulaAbandono ||
                      activeLocal.customOrderText ||
                      getRubroPreset(activeLocal.rubroPreset).defaultClauseTemplate
                  );
                  setIsEditingLocalName(true);
                }}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-300 text-[11px] font-bold rounded-lg border border-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <Settings2 className="w-3 h-3" />
                <span>Configurar</span>
              </button>
            )}
          </div>

          <div className="flex items-center gap-1.5 flex-wrap text-[10px] text-slate-300">
            <span className="px-2 py-0.5 bg-sky-950/70 border border-sky-800/70 rounded text-sky-300 font-semibold">
              Rubro: {activePresetInfo.shortName}
            </span>
            <span className="px-2 py-0.5 bg-rose-950/60 border border-rose-800/60 rounded text-rose-300 font-semibold">
              Custodia: {activeLocal.diasAbandono || 30} días
            </span>
          </div>

          <div className="bg-slate-950 border border-slate-800 rounded-xl p-2.5 flex items-center justify-between">
            <div>
              <span className="text-[10px] text-slate-400 block">
                Código Privado para conectar celulares a este local:
              </span>
              <span className="font-mono font-black text-sm text-amber-300 tracking-wider">
                {activeLocal.code}
              </span>
            </div>
            <a
              href={inviteWhatsAppUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="px-2.5 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-xl flex items-center gap-1 cursor-pointer no-underline"
            >
              <MessageCircle className="w-3.5 h-3.5" />
              <span>Invitar</span>
            </a>
          </div>
        </div>

        {/* Voz Offline Helper Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2">
          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-2 min-w-0">
              <MicOff className="w-4 h-4 text-amber-400 shrink-0" />
              <div className="min-w-0">
                <h4 className="text-xs font-bold text-white truncate">
                  Voz offline / sin internet
                </h4>
                <p className="text-[10px] text-slate-400">
                  Fallback automático: es-US → es-PE → es-419
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                const opened = openDeviceVoiceSettings();
                if (!opened) setShowVoiceGuide((v) => !v);
              }}
              className="px-2.5 py-1.5 bg-amber-950/70 hover:bg-amber-900 border border-amber-700/70 text-amber-300 text-[10px] font-bold rounded-xl cursor-pointer shrink-0"
            >
              Configurar voz
            </button>
          </div>
          {showVoiceGuide && (
            <p className="text-[10px] text-slate-300 bg-slate-950 border border-slate-800 rounded-xl p-2 leading-relaxed">
              <strong>1 paso:</strong> En tu celular abre <em>Ajustes → Sistema → Idiomas y entrada → Voz de Google → Reconocimiento sin conexión</em> y descarga <strong>Español (EE. UU. o Perú)</strong>. Si no hay red, la app nunca se bloquea: usa el buscador de Productos o ingreso manual.
            </p>
          )}
        </div>

        {/* Owner-Only Backups & Restore Card */}
        {currentUser.role === 'admin' && (
          <div className="bg-slate-900 border border-emerald-800/50 rounded-2xl p-3.5 flex flex-col gap-2.5">
            <div>
              <h3 className="text-xs font-bold text-emerald-400 uppercase tracking-wide">
                Copias de Seguridad y Exportación
              </h3>
              <p className="text-[10px] text-slate-400">
                Respalda movimientos, egresos, productos, órdenes y turnos.
              </p>
            </div>
            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={handleCreateManualBackup}
                className="py-2 px-2 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>Crear copia</span>
              </button>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="py-2 px-2 bg-slate-800 hover:bg-slate-700 border border-slate-700 text-sky-300 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>Restaurar copia</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept=".json,application/json"
                onChange={handleBackupFileSelected}
                className="hidden"
              />
            </div>

            <button
              type="button"
              onClick={async () => {
                triggerHaptic(30);
                await exportEnhancedCSV(transactions, activeLocal.name, 'Completo');
                setStatusMsg('CSV separado (Ingresos / Egresos) listo.');
                setTimeout(() => setStatusMsg(null), 2600);
              }}
              className="w-full py-2 bg-slate-950 hover:bg-slate-800 border border-slate-800 text-slate-200 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5 text-sky-400" />
              <span>Exportar Excel/CSV (Ingresos y Egresos separados)</span>
            </button>

            {autoBackups.length > 0 && (
              <div className="bg-slate-950 border border-slate-800 rounded-xl p-2 flex flex-col gap-1">
                <span className="text-[10px] font-bold text-slate-400">
                  Respaldos automáticos locales ({autoBackups.length} días):
                </span>
                {autoBackups.slice(0, 3).map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between text-[10px] text-slate-300"
                  >
                    <span>
                      {b.date} · {b.counts.transactions} mov. · {b.counts.products} prod.
                    </span>
                    <button
                      type="button"
                      onClick={() => exportBackupJSON(b.payload)}
                      className="text-sky-400 hover:text-sky-300 font-bold cursor-pointer"
                    >
                      Descargar
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Users List */}
        <div className="flex flex-col gap-2.5">
          {users.map((u) => {
            const isSelf = u.id === currentUser.id;
            const isOnlyAdmin = u.role === 'admin' && adminsCount <= 1;
            const isPinVisible = !!showPins[u.id];

            return (
              <div
                key={u.id}
                className={`bg-slate-900/90 border rounded-2xl p-3.5 flex items-center justify-between gap-3 transition-colors ${
                  u.active === false
                    ? 'border-slate-800/50 opacity-60'
                    : u.role === 'admin'
                    ? 'border-sky-800/70'
                    : 'border-slate-800'
                }`}
              >
                <div className="flex items-center gap-3 min-w-0">
                  <div
                    className="w-10 h-10 rounded-xl flex items-center justify-center text-white font-black text-sm shadow-inner shrink-0"
                    style={{ backgroundColor: u.color || '#0284c7' }}
                  >
                    {u.name.charAt(0).toUpperCase()}
                  </div>

                  <div className="min-w-0">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-xs font-bold text-white truncate">{u.name}</h3>
                      {u.role === 'admin' ? (
                        <span className="text-[10px] font-bold text-sky-300 bg-sky-950/90 border border-sky-800 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                          <ShieldCheck className="w-3 h-3 text-sky-400" />
                          Admin
                        </span>
                      ) : u.role === 'caja' ? (
                        <span className="text-[10px] font-semibold text-amber-300 bg-amber-950/80 border border-amber-800/70 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                          <Wallet className="w-2.5 h-2.5 text-amber-400" />
                          Caja
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-emerald-300 bg-emerald-950/80 border border-emerald-800/70 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                          <Wrench className="w-2.5 h-2.5 text-emerald-400" />
                          Técnico
                        </span>
                      )}
                      {u.active === false && (
                        <span className="text-[10px] font-bold text-rose-400 bg-rose-950/80 px-1.5 py-0.5 rounded">
                          Inactivo
                        </span>
                      )}
                    </div>

                    {/* Clave / PIN Row */}
                    <div className="flex items-center gap-2 mt-1 text-xs">
                      <span className="text-[11px] text-slate-400 flex items-center gap-1">
                        <KeyRound className="w-3 h-3 text-amber-400" />
                        Clave:
                      </span>
                      <span className="font-mono font-bold text-amber-300 tracking-wider bg-slate-950 px-2 py-0.5 rounded border border-slate-800 max-w-[120px] truncate">
                        {isPinVisible ? u.pin : '••••••'}
                      </span>
                      <button
                        type="button"
                        onClick={() => toggleShowPin(u.id)}
                        className="text-slate-400 hover:text-white p-0.5 cursor-pointer"
                        title={isPinVisible ? 'Ocultar clave' : 'Ver clave'}
                      >
                        {isPinVisible ? (
                          <EyeOff className="w-3.5 h-3.5" />
                        ) : (
                          <Eye className="w-3.5 h-3.5" />
                        )}
                      </button>
                    </div>
                    {u.email && (
                      <p className="text-[10px] text-slate-400 truncate mt-0.5 flex items-center gap-1">
                        <Mail className="w-2.5 h-2.5 text-sky-400 shrink-0" />
                        <span className="truncate">{u.email}</span>
                      </p>
                    )}
                  </div>
                </div>

                {/* Action Buttons */}
                <div className="flex items-center gap-1 shrink-0">
                  <button
                    type="button"
                    onClick={() => openEditModal(u)}
                    className="px-2.5 py-1.5 bg-slate-800 hover:bg-slate-700 text-sky-300 text-xs font-bold rounded-xl border border-slate-700 flex items-center gap-1 transition-colors cursor-pointer"
                    title="Cambiar nombre, PIN o rol"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                    <span>Editar</span>
                  </button>

                  {!isOnlyAdmin && !isSelf && (
                    <button
                      type="button"
                      onClick={() => setDeletingUser(u)}
                      className="p-1.5 text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 rounded-xl transition-colors cursor-pointer"
                      title="Eliminar usuario"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      </div>

      {/* Business Settings Modal */}
      {isEditingLocalName && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-3 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 max-w-sm w-full shadow-2xl my-auto max-h-[92vh] overflow-y-auto">
            <h3 className="text-sm font-bold text-white mb-3">
              Configuración del Negocio ({activeLocal.code})
            </h3>
            <form onSubmit={handleSaveLocalName} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                  Nombre Comercial (Comprobantes / PDF / WhatsApp)
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={localNameInput}
                  onChange={(e) => setLocalNameInput(e.target.value)}
                  placeholder="Ej: Tecnisur"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Teléfono / WhatsApp
                  </label>
                  <input
                    type="text"
                    maxLength={40}
                    value={telefonoInput}
                    onChange={(e) => setTelefonoInput(e.target.value)}
                    placeholder="987654321"
                    className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-2 text-xs"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Stock mínimo alerta
                  </label>
                  <input
                    type="number"
                    min="0"
                    max="1000"
                    value={stockMinDefaultInput}
                    onChange={(e) => setStockMinDefaultInput(e.target.value)}
                    className="w-full bg-slate-950 text-amber-300 border border-slate-800 rounded-xl px-2.5 py-2 text-xs font-bold"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Dirección / Sucursal
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={direccionInput}
                  onChange={(e) => setDireccionInput(e.target.value)}
                  placeholder="Ej: Av. Principal 123 - Local Principal"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                  Rubro del Negocio (10 Presets)
                </label>
                <select
                  value={rubroInput}
                  onChange={(e) => {
                    const nextId = e.target.value as RubroPresetId;
                    setRubroInput(nextId);
                    const p = getRubroPreset(nextId);
                    setDiasAbandonoInput(String(p.defaultDiasAbandono));
                    setCustomOrderTextInput(p.defaultClauseTemplate);
                  }}
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold"
                >
                  {RUBRO_PRESETS.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold text-rose-400 uppercase">
                    Plazo de custodia / abandono (días)
                  </label>
                  <div className="flex gap-1">
                    {[15, 30, 60].map((d) => (
                      <button
                        key={d}
                        type="button"
                        onClick={() => setDiasAbandonoInput(String(d))}
                        className={`px-1.5 py-0.5 text-[10px] font-bold rounded cursor-pointer ${
                          Number(diasAbandonoInput) === d
                            ? 'bg-rose-600 text-white'
                            : 'bg-slate-800 text-slate-400'
                        }`}
                      >
                        {d}d
                      </button>
                    ))}
                  </div>
                </div>
                <input
                  type="number"
                  min="1"
                  max="365"
                  value={diasAbandonoInput}
                  onChange={(e) => setDiasAbandonoInput(e.target.value)}
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-1.5 text-xs font-bold"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold text-emerald-400 uppercase flex items-center gap-1">
                    <FileText className="w-3 h-3" />
                    Cláusula Legal (Orden / WhatsApp)
                  </label>
                  <button
                    type="button"
                    onClick={() =>
                      setCustomOrderTextInput(getRubroPreset(rubroInput).defaultClauseTemplate)
                    }
                    className="text-[10px] text-slate-400 hover:text-sky-300 flex items-center gap-0.5 cursor-pointer"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Plantilla</span>
                  </button>
                </div>
                <textarea
                  rows={3}
                  maxLength={1100}
                  value={customOrderTextInput}
                  onChange={(e) => setCustomOrderTextInput(e.target.value)}
                  className="w-full bg-slate-950 text-slate-200 border border-slate-800 rounded-xl px-3 py-2 text-[11px] leading-relaxed resize-none"
                />
                <span className="text-[9px] text-slate-500 block mt-0.5">
                  Variables: <code>{'{nombre_negocio}'}</code> · <code>{'{dias_abandono}'}</code> ·{' '}
                  <code>{'{clausula_abandono}'}</code>
                </span>
                <p className="text-[9px] text-rose-200/80 bg-rose-950/30 border border-rose-900/50 rounded-lg p-1.5 mt-1 leading-snug">
                  Vista previa: {clausePreview.text}
                </p>
              </div>

              <div>
                <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                  Título en Pantalla de Bienvenida
                </label>
                <input
                  type="text"
                  required
                  value={brandNameInput}
                  onChange={(e) => setBrandNameInput(e.target.value)}
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold"
                />
              </div>

              <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl px-3 py-2">
                <span className="text-[11px] text-slate-300">
                  Permitir egresos menores a Caja / Técnico
                </span>
                <button
                  type="button"
                  onClick={() => setAllowMinorExpensesInput(!allowMinorExpensesInput)}
                  className={`px-2.5 py-1 rounded-lg text-[10px] font-bold cursor-pointer ${
                    allowMinorExpensesInput ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                  }`}
                >
                  {allowMinorExpensesInput ? 'Sí' : 'No'}
                </button>
              </div>

              <div className="flex items-center justify-end gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setIsEditingLocalName(false)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Restore Backup Preview Modal */}
      {restorePreview && onRestoreBackup && (
        <div className="fixed inset-0 z-50 bg-black/85 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-emerald-700/60 rounded-2xl p-5 max-w-sm w-full shadow-2xl flex flex-col gap-3">
            <h3 className="text-sm font-bold text-white">Vista Previa de Restauración</h3>
            <div className="bg-slate-950 border border-slate-800 rounded-xl p-3 text-xs flex flex-col gap-1">
              <p className="text-sky-400 font-bold">
                {restorePreview.storeName} ({restorePreview.localCode})
              </p>
              <p className="text-slate-400 text-[11px]">
                Fecha: {new Date(restorePreview.createdAt).toLocaleString('es-PE')}
              </p>
              <p className="text-slate-200 mt-1">
                • {restorePreview.counts.transactions} movimientos ({restorePreview.counts.ingresos} ing. / {restorePreview.counts.egresos} egr.)
              </p>
              <p className="text-slate-200">• {restorePreview.counts.serviceOrders} órdenes de servicio</p>
              <p className="text-slate-200">• {restorePreview.counts.products} productos</p>
              <p className="text-slate-200">• {restorePreview.counts.shifts} cierres de turno</p>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={() => setRestoreMode('merge')}
                className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                  restoreMode === 'merge'
                    ? 'bg-emerald-600 text-white border-emerald-500'
                    : 'bg-slate-950 text-slate-400 border-slate-800'
                }`}
              >
                Combinar (Seguro)
              </button>
              <button
                type="button"
                onClick={() => setRestoreMode('replace')}
                className={`py-2 px-2 rounded-xl text-[11px] font-bold border cursor-pointer ${
                  restoreMode === 'replace'
                    ? 'bg-amber-600 text-white border-amber-500'
                    : 'bg-slate-950 text-slate-400 border-slate-800'
                }`}
              >
                Sobrescribir local
              </button>
            </div>
            <p className="text-[10px] text-slate-400">
              {restoreMode === 'merge'
                ? 'Agrega únicamente registros nuevos sin duplicar ni borrar datos existentes.'
                : 'Actualiza los registros locales en este negocio usando el respaldo seleccionado.'}
            </p>

            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                disabled={restoreBusy}
                onClick={() => setRestorePreview(null)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="button"
                disabled={restoreBusy}
                onClick={async () => {
                  setRestoreBusy(true);
                  await onRestoreBackup(restorePreview, restoreMode);
                  setRestoreBusy(false);
                  setRestorePreview(null);
                  setStatusMsg('¡Respaldo restaurado correctamente!');
                  setTimeout(() => setStatusMsg(null), 3500);
                }}
                className="px-4 py-2 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                {restoreBusy ? 'Restaurando...' : 'Confirmar'}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Create / Edit User Modal */}
      {(isCreating || editingUser) && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 max-w-sm w-full shadow-2xl my-auto">
            <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 mb-3">
              <h3 className="text-sm font-bold text-white">
                {editingUser
                  ? `Editar a ${editingUser.name}`
                  : `Nuevo Integrante (${activeLocal.code})`}
              </h3>
              <button
                onClick={closeModal}
                className="text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
                  Nombre Completo
                </label>
                <input
                  type="text"
                  required
                  maxLength={100}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej: Carlos Mendoza"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
                  Contraseña o PIN Seguro (Mín. 6 recomendado)
                </label>
                <div className="relative flex items-center">
                  <input
                    type={showFormPin ? 'text' : 'password'}
                    maxLength={32}
                    required
                    value={pin}
                    onChange={(e) => setPin(e.target.value)}
                    placeholder="Ej: Clave2026!"
                    className="w-full bg-slate-950 text-amber-300 font-mono font-bold tracking-wider text-sm border border-slate-800 rounded-xl pl-3 pr-9 py-2 focus:outline-none focus:border-sky-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowFormPin(!showFormPin)}
                    className="absolute right-2.5 text-slate-400 hover:text-white p-1 cursor-pointer"
                  >
                    {showFormPin ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                  </button>
                </div>
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
                  Correo (Para recuperar clave)
                </label>
                <input
                  type="email"
                  maxLength={150}
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="Ej: tecnico@gmail.com (opcional)"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-medium focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
                  Rol y Permisos
                </label>
                <div className="grid grid-cols-3 gap-1.5">
                  <button
                    type="button"
                    onClick={() => setRole('tecnico')}
                    className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      role === 'tecnico'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    <Wrench className="w-3 h-3" />
                    <span>Técnico</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('caja')}
                    className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      role === 'caja'
                        ? 'bg-amber-600 text-white border-amber-500 shadow'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    <Wallet className="w-3 h-3" />
                    <span>Caja</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('admin')}
                    className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border flex items-center justify-center gap-1 transition-all cursor-pointer ${
                      role === 'admin'
                        ? 'bg-sky-600 text-white border-sky-500 shadow'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    <ShieldCheck className="w-3 h-3" />
                    <span>Admin</span>
                  </button>
                </div>

                {role !== 'admin' && (
                  <div className="mt-2 flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl px-3 py-2">
                    <span className="text-[11px] text-slate-300">Puede registrar egresos</span>
                    <button
                      type="button"
                      onClick={() => setPuedeRegistrarEgresos(!puedeRegistrarEgresos)}
                      className={`px-2.5 py-0.5 rounded-lg text-[10px] font-bold cursor-pointer ${
                        puedeRegistrarEgresos ? 'bg-amber-600 text-white' : 'bg-slate-800 text-slate-400'
                      }`}
                    >
                      {puedeRegistrarEgresos ? 'Sí' : 'No'}
                    </button>
                  </div>
                )}
              </div>

              <div>
                <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
                  Color Identificador
                </label>
                <div className="flex items-center gap-2 flex-wrap">
                  {USER_COLORS.map((c) => (
                    <button
                      key={c}
                      type="button"
                      onClick={() => setColor(c)}
                      className={`w-7 h-7 rounded-lg transition-transform cursor-pointer ${
                        color === c ? 'scale-110 ring-2 ring-white' : 'opacity-70 hover:opacity-100'
                      }`}
                      style={{ backgroundColor: c }}
                    />
                  ))}
                </div>
              </div>

              {editingUser && (
                <div className="flex items-center justify-between pt-1">
                  <span className="text-xs text-slate-300 font-medium">
                    Usuario habilitado para ingresar
                  </span>
                  <button
                    type="button"
                    onClick={() => setActive(!active)}
                    className={`px-3 py-1 rounded-lg text-xs font-bold transition-colors cursor-pointer ${
                      active ? 'bg-emerald-600 text-white' : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {active ? 'Activo' : 'Desactivado'}
                  </button>
                </div>
              )}

              {errorMsg && (
                <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center">
                  {errorMsg}
                </div>
              )}

              <div className="flex items-center justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={closeModal}
                  className="px-3 py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl shadow-lg cursor-pointer"
                >
                  Guardar en Firebase
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation */}
      {deletingUser && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 max-w-xs w-full shadow-2xl">
            <h3 className="text-sm font-bold text-white mb-2">
              ¿Eliminar a {deletingUser.name}?
            </h3>
            <p className="text-xs text-slate-400 mb-4">
              Este usuario ya no aparecerá en el local {activeLocal.code}. Sus registros
              anteriores se conservarán en el historial.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setDeletingUser(null)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
