import React, { useState } from 'react';
import { User, Role, StoreLocal } from '../types';
import { triggerHaptic } from '../utils/audioFeedback';
import { MANDATORY_LEGAL_TEXT } from '../utils/orderPdfGenerator';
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
} from 'lucide-react';

interface AdminUserManagerProps {
  users: User[];
  currentUser: User;
  activeLocal: StoreLocal;
  appBrandName?: string;
  onSaveUser: (user: User) => Promise<void>;
  onDeleteUser: (userId: string) => Promise<void>;
  onUpdateLocalName?: (newName: string) => Promise<void>;
  onUpdateAppBrandName?: (newBrand: string) => void;
  onUpdateCustomOrderText?: (newText: string) => Promise<void>;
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
  onSaveUser,
  onDeleteUser,
  onUpdateLocalName,
  onUpdateAppBrandName,
  onUpdateCustomOrderText,
  onOpenSuperAdmin,
}) => {
  const [editingUser, setEditingUser] = useState<User | null>(null);
  const [isCreating, setIsCreating] = useState(false);
  const [deletingUser, setDeletingUser] = useState<User | null>(null);
  const [showPins, setShowPins] = useState<Record<string, boolean>>({});
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // Editing Local Name, Welcome Brand Name & Custom Order Text modal state
  const [isEditingLocalName, setIsEditingLocalName] = useState(false);
  const [localNameInput, setLocalNameInput] = useState(activeLocal.name);
  const [brandNameInput, setBrandNameInput] = useState(appBrandName);
  const [customOrderTextInput, setCustomOrderTextInput] = useState(
    activeLocal.customOrderText || MANDATORY_LEGAL_TEXT
  );

  // Form states
  const [name, setName] = useState('');
  const [pin, setPin] = useState('');
  const [showFormPin, setShowFormPin] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState<Role>('tecnico');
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
    const cleanOrderText = customOrderTextInput.trim().slice(0, 1000) || MANDATORY_LEGAL_TEXT;
    if (!clean || !onUpdateLocalName) return;
    triggerHaptic(40);
    await onUpdateLocalName(clean);
    if (onUpdateAppBrandName) {
      onUpdateAppBrandName(cleanBrand);
    }
    if (onUpdateCustomOrderText) {
      await onUpdateCustomOrderText(cleanOrderText);
    }
    setIsEditingLocalName(false);
    setStatusMsg('¡Configuración de tienda y orden actualizada!');
    setTimeout(() => setStatusMsg(null), 3000);
  };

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
            {onUpdateLocalName && (
              <button
                type="button"
                onClick={() => {
                  setLocalNameInput(activeLocal.name);
                  setBrandNameInput(appBrandName);
                  setCustomOrderTextInput(activeLocal.customOrderText || MANDATORY_LEGAL_TEXT);
                  setIsEditingLocalName(true);
                }}
                className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-sky-300 text-[11px] font-bold rounded-lg border border-slate-700 flex items-center gap-1 cursor-pointer"
              >
                <Edit2 className="w-3 h-3" />
                <span>Personalizar</span>
              </button>
            )}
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
              <span>Invitar Técnico</span>
            </a>
          </div>
        </div>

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

      {/* Edit Local Name, Welcome Screen Title & Order Footer Text Modal */}
      {isEditingLocalName && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 max-w-sm w-full shadow-2xl my-auto">
            <h3 className="text-sm font-bold text-white mb-3">
              Personalizar Tienda y Orden ({activeLocal.code})
            </h3>
            <form onSubmit={handleSaveLocalName} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                  Nombre Comercial de tu Tienda (PDFs)
                </label>
                <input
                  type="text"
                  required
                  maxLength={120}
                  value={localNameInput}
                  onChange={(e) => setLocalNameInput(e.target.value)}
                  placeholder="Ej: Compufast Principal"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                  Título en Primera Pantalla de Bienvenida
                </label>
                <input
                  type="text"
                  required
                  value={brandNameInput}
                  onChange={(e) => setBrandNameInput(e.target.value)}
                  placeholder="Ej: TecniControl 360"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <div className="flex items-center justify-between mb-1">
                  <label className="text-[10px] font-bold text-emerald-400 uppercase flex items-center gap-1">
                    <FileText className="w-3 h-3" />
                    Texto en Orden de Ingreso (PDF / WhatsApp)
                  </label>
                  <button
                    type="button"
                    onClick={() => setCustomOrderTextInput(MANDATORY_LEGAL_TEXT)}
                    className="text-[10px] text-slate-400 hover:text-sky-300 flex items-center gap-0.5 cursor-pointer"
                    title="Restaurar texto por defecto"
                  >
                    <RotateCcw className="w-2.5 h-2.5" />
                    <span>Por defecto</span>
                  </button>
                </div>
                <textarea
                  rows={4}
                  maxLength={1000}
                  value={customOrderTextInput}
                  onChange={(e) => setCustomOrderTextInput(e.target.value)}
                  placeholder="Condiciones de garantía, horario, dirección o aviso legal..."
                  className="w-full bg-slate-950 text-slate-200 border border-slate-800 rounded-xl px-3 py-2 text-[11px] leading-relaxed focus:outline-none focus:border-emerald-500 resize-none"
                />
                <span className="text-[9px] text-slate-500 block text-right mt-0.5">
                  {customOrderTextInput.length}/1000 caracteres
                </span>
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
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setRole('tecnico')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      role === 'tecnico'
                        ? 'bg-emerald-600 text-white border-emerald-500 shadow'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    <Wrench className="w-3.5 h-3.5" />
                    <span>Técnico</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRole('admin')}
                    className={`py-2 px-2 rounded-xl text-xs font-bold border flex items-center justify-center gap-1.5 transition-all cursor-pointer ${
                      role === 'admin'
                        ? 'bg-sky-600 text-white border-sky-500 shadow'
                        : 'bg-slate-950 text-slate-400 border-slate-800'
                    }`}
                  >
                    <ShieldCheck className="w-3.5 h-3.5" />
                    <span>Administrador</span>
                  </button>
                </div>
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
