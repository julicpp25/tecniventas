import React, { useState } from 'react';
import { SheetConfig, Transaction, User } from '../types';
import {
  syncTransactionsToSheet,
  testSheetWebhook,
  getAppsScriptCode,
  copyTransactionsForGoogleSheets,
  exportTransactionsToCSV,
} from '../utils/sheetSync';
import { triggerHaptic } from '../utils/audioFeedback';
import {
  FileSpreadsheet,
  Link2,
  RefreshCw,
  Copy,
  Check,
  CheckCircle2,
  AlertCircle,
  HelpCircle,
  Users,
  Plus,
  Trash2,
  Edit2,
  Download,
  Code,
  ExternalLink,
  Smartphone,
} from 'lucide-react';

interface AdminSheetSettingsProps {
  sheetConfig: SheetConfig;
  onUpdateSheetConfig: (config: SheetConfig) => void;
  transactions: Transaction[];
  users: User[];
  onUpdateUsers: (users: User[]) => void;
  currency: string;
  onChangeCurrency: (symbol: string) => void;
  onOpenApkModal: () => void;
}

export const AdminSheetSettings: React.FC<AdminSheetSettingsProps> = ({
  sheetConfig,
  onUpdateSheetConfig,
  transactions,
  users,
  onUpdateUsers,
  currency,
  onChangeCurrency,
  onOpenApkModal,
}) => {
  const [webhookUrl, setWebhookUrl] = useState(sheetConfig.webhookUrl);
  const [autoSync, setAutoSync] = useState(sheetConfig.autoSync);
  const [isTesting, setIsTesting] = useState(false);
  const [testResult, setTestResult] = useState<{ success: boolean; msg: string } | null>(null);

  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  const [copiedScript, setCopiedScript] = useState(false);
  const [copiedClipboard, setCopiedClipboard] = useState(false);

  // New worker modal state
  const [isAddingUser, setIsAddingUser] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserUsername, setNewUserUsername] = useState('');
  const [newUserPin, setNewUserPin] = useState('');
  const [newUserRole, setNewUserRole] = useState<'admin' | 'tecnico'>('tecnico');

  const unsyncedCount = transactions.filter((t) => !t.sincronizadoSheet).length;

  const handleSaveConfig = () => {
    triggerHaptic(40);
    const updated = {
      ...sheetConfig,
      webhookUrl: webhookUrl.trim(),
      autoSync,
    };
    onUpdateSheetConfig(updated);
    setSyncStatusMsg('Configuración guardada exitosamente.');
    setTimeout(() => setSyncStatusMsg(null), 3000);
  };

  const handleTestConnection = async () => {
    if (!webhookUrl.trim()) {
      setTestResult({ success: false, msg: 'Pega primero la URL de Webhook de Google Apps Script' });
      return;
    }

    setIsTesting(true);
    setTestResult(null);
    triggerHaptic(30);

    const ok = await testSheetWebhook(webhookUrl.trim());
    setIsTesting(false);

    if (ok) {
      setTestResult({ success: true, msg: '¡Conexión exitosa con Google Sheets!' });
      onUpdateSheetConfig({ ...sheetConfig, webhookUrl: webhookUrl.trim(), connected: true });
    } else {
      setTestResult({
        success: false,
        msg: 'No se pudo verificar el Webhook. Revisa la URL o la implementación como Aplicación Web (Acceso: Cualquier persona).',
      });
    }
  };

  const handleManualSyncAll = async () => {
    if (!webhookUrl.trim()) {
      alert('Configura primero la URL de Google Sheets Webhook.');
      return;
    }

    setIsSyncing(true);
    setSyncStatusMsg(null);
    triggerHaptic(40);

    const result = await syncTransactionsToSheet(webhookUrl.trim());
    setIsSyncing(false);
    setSyncStatusMsg(result.message);
    if (result.success) {
      onUpdateSheetConfig({
        ...sheetConfig,
        lastSyncTime: new Date().toLocaleTimeString('es-PE'),
        connected: true,
      });
    }
  };

  const handleCopyScript = () => {
    triggerHaptic(40);
    const code = getAppsScriptCode();
    navigator.clipboard.writeText(code);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

  const handleCopyForSheet = async () => {
    triggerHaptic(40);
    const ok = await copyTransactionsForGoogleSheets(transactions);
    if (ok) {
      setCopiedClipboard(true);
      setTimeout(() => setCopiedClipboard(false), 2500);
    }
  };

  const handleAddUser = (e: React.FormEvent) => {
    e.preventDefault();
    if (!newUserName.trim() || !newUserPin.trim()) return;

    const colors = ['#10b981', '#8b5cf6', '#f59e0b', '#ec4899', '#06b6d4', '#6366f1'];
    const randomColor = colors[users.length % colors.length];

    const newUser: User = {
      id: `user_${Date.now()}`,
      name: newUserName.trim(),
      username: newUserUsername.trim() || newUserName.toLowerCase().replace(/\s+/g, ''),
      pin: newUserPin.trim(),
      role: newUserRole,
      color: randomColor,
      active: true,
    };

    onUpdateUsers([...users, newUser]);
    setIsAddingUser(false);
    setNewUserName('');
    setNewUserUsername('');
    setNewUserPin('');
    triggerHaptic(50);
  };

  const handleDeleteUser = (id: string) => {
    if (users.length <= 1) {
      alert('Debe haber al menos un usuario.');
      return;
    }
    if (confirm('¿Eliminar a este usuario del sistema?')) {
      onUpdateUsers(users.filter((u) => u.id !== id));
      triggerHaptic(50);
    }
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
      {/* Top Header */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/40">
        <h2 className="text-base font-bold text-white tracking-tight flex items-center gap-2">
          <FileSpreadsheet className="w-5 h-5 text-emerald-400" />
          <span>Sincronización con Google Sheets</span>
        </h2>
        <p className="text-[11px] text-slate-400 mt-0.5">
          Guarda cada ingreso y egreso en tu hoja de cálculo en la nube
        </p>
      </div>

      <div className="p-4 flex flex-col gap-5 max-w-md mx-auto w-full">
        {/* Section 1: Webhook Config Card */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Link2 className="w-4 h-4 text-sky-400" />
              URL de Webhook (Apps Script)
            </span>
            {sheetConfig.connected ? (
              <span className="text-[10px] font-bold text-emerald-400 bg-emerald-950/70 border border-emerald-800/60 px-2 py-0.5 rounded-full flex items-center gap-1">
                <CheckCircle2 className="w-3 h-3" />
                Conectado
              </span>
            ) : (
              <span className="text-[10px] font-bold text-slate-400 bg-slate-800 px-2 py-0.5 rounded-full">
                No configurado
              </span>
            )}
          </div>

          <div className="flex flex-col gap-2.5">
            <div>
              <input
                type="url"
                value={webhookUrl}
                onChange={(e) => setWebhookUrl(e.target.value)}
                placeholder="https://script.google.com/macros/s/.../exec"
                className="w-full bg-slate-950 text-slate-100 text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-mono"
              />
            </div>

            {/* Auto sync switch */}
            <div className="flex items-center justify-between py-1">
              <div>
                <span className="text-xs font-semibold text-slate-200 block">Sincronizar al Registrar</span>
                <span className="text-[10px] text-slate-400">Envía cada venta o gasto a Google Sheets al instante</span>
              </div>
              <label className="relative inline-flex items-center cursor-pointer">
                <input
                  type="checkbox"
                  checked={autoSync}
                  onChange={(e) => setAutoSync(e.target.checked)}
                  className="sr-only peer"
                />
                <div className="w-9 h-5 bg-slate-800 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-slate-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-emerald-600"></div>
              </label>
            </div>

            {/* Test result banner */}
            {testResult && (
              <div
                className={`p-2.5 rounded-xl text-xs flex items-center gap-2 ${
                  testResult.success
                    ? 'bg-emerald-950/60 border border-emerald-800 text-emerald-200'
                    : 'bg-rose-950/60 border border-rose-800 text-rose-200'
                }`}
              >
                {testResult.success ? (
                  <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400" />
                ) : (
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-400" />
                )}
                <span className="font-medium">{testResult.msg}</span>
              </div>
            )}

            {syncStatusMsg && (
              <div className="p-2.5 rounded-xl text-xs bg-sky-950/60 border border-sky-800 text-sky-200 flex items-center gap-2">
                <Check className="w-4 h-4 text-sky-400" />
                <span>{syncStatusMsg}</span>
              </div>
            )}

            {/* Action buttons */}
            <div className="grid grid-cols-2 gap-2 mt-1">
              <button
                type="button"
                onClick={handleTestConnection}
                disabled={isTesting}
                className="py-2 px-3 bg-slate-800 hover:bg-slate-700 disabled:opacity-50 text-slate-200 rounded-xl text-xs font-bold border border-slate-700 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
                <span>{isTesting ? 'Probando...' : 'Probar Conexión'}</span>
              </button>

              <button
                type="button"
                onClick={handleSaveConfig}
                className="py-2 px-3 bg-sky-600 hover:bg-sky-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-1.5 transition-colors cursor-pointer shadow-md"
              >
                <Check className="w-3.5 h-3.5" />
                <span>Guardar URL</span>
              </button>
            </div>

            {/* Manual Sync All Button */}
            <button
              type="button"
              onClick={handleManualSyncAll}
              disabled={isSyncing}
              className="mt-1 w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-50 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-md transition-colors cursor-pointer"
            >
              <RefreshCw className={`w-4 h-4 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>
                {isSyncing
                  ? 'Sincronizando con Google Sheets...'
                  : `Sincronizar Todos (${unsyncedCount} pendientes local)`}
              </span>
            </button>
          </div>
        </div>

        {/* Section 2: Step-by-Step Google Apps Script Guide */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-sky-400" />
              ¿Cómo conectar Google Sheets en 1 minuto?
            </h3>
          </div>

          <ol className="flex flex-col gap-2.5 text-xs text-slate-300">
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                1
              </span>
              <span>
                Abre una hoja en blanco en{' '}
                <a
                  href="https://sheets.new"
                  target="_blank"
                  rel="noreferrer"
                  className="text-sky-400 underline inline-flex items-center gap-0.5 font-semibold"
                >
                  sheets.new <ExternalLink className="w-3 h-3" />
                </a>
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                2
              </span>
              <span>
                En el menú de Google Sheets, ve a <strong>Extensiones &gt; Apps Script</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                3
              </span>
              <div className="flex-1">
                <span>Borra el código que aparezca y pega este script:</span>
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="mt-1.5 w-full py-1.5 px-3 bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 rounded-lg font-bold text-[11px] flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedScript ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                  <span>{copiedScript ? '¡Código Copiado al Portapapeles!' : 'Copiar Código de Apps Script'}</span>
                </button>
              </div>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                4
              </span>
              <span>
                Haz clic en el botón azul <strong>"Implementar"</strong> &gt;{' '}
                <strong>"Nueva implementación"</strong>. Elige tipo <strong>"Aplicación web"</strong>.
              </span>
            </li>
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                5
              </span>
              <span>
                En "Quién tiene acceso", selecciona <strong>"Cualquier persona" (Anyone)</strong>. Clic en
                Implementar y copia la URL generada en la casilla de arriba.
              </span>
            </li>
          </ol>
        </div>

        {/* Section 3: Instant 1-Click Clipboard & CSV Backup */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <h3 className="text-xs font-bold text-white uppercase tracking-wider mb-2 flex items-center gap-1.5">
            <Download className="w-4 h-4 text-sky-400" />
            Descarga Directa / Pegar Rápido
          </h3>
          <p className="text-[11px] text-slate-400 mb-3">
            Opciones sin necesidad de webhook para abrir en Google Sheets o Excel inmediatamente:
          </p>

          <div className="flex flex-col gap-2">
            <button
              onClick={handleCopyForSheet}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              {copiedClipboard ? (
                <Check className="w-4 h-4 text-emerald-400" />
              ) : (
                <Copy className="w-4 h-4 text-sky-400" />
              )}
              <span>
                {copiedClipboard ? '¡Datos listos! Ahora ve a Sheets y presiona Ctrl+V' : 'Copiar Todo para Pegar (Ctrl+V) en Sheets'}
              </span>
            </button>

            <button
              onClick={() => exportTransactionsToCSV(transactions)}
              className="w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl text-xs font-semibold flex items-center justify-center gap-2 transition-colors cursor-pointer"
            >
              <Download className="w-4 h-4 text-emerald-400" />
              <span>Descargar Archivo CSV ({transactions.length} registros)</span>
            </button>
          </div>
        </div>

        {/* Section 4: Worker / Technician Accounts Management */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
              <Users className="w-4 h-4 text-sky-400" />
              Trabajadores y Permisos ({users.length})
            </h3>
            <button
              type="button"
              onClick={() => setIsAddingUser(!isAddingUser)}
              className="px-2 py-1 bg-sky-950 border border-sky-800/80 text-sky-300 rounded-lg text-xs font-semibold flex items-center gap-1"
            >
              <Plus className="w-3.5 h-3.5" />
              <span>Agregar</span>
            </button>
          </div>

          {/* Add worker form */}
          {isAddingUser && (
            <form onSubmit={handleAddUser} className="mb-3 p-3 bg-slate-950 rounded-xl border border-slate-800 flex flex-col gap-2">
              <span className="text-[11px] font-bold text-sky-300">Nuevo Trabajador</span>
              <input
                type="text"
                required
                placeholder="Nombre completo (ej. Luis García)"
                value={newUserName}
                onChange={(e) => setNewUserName(e.target.value)}
                className="bg-slate-900 text-white text-xs px-2.5 py-1.5 rounded-lg border border-slate-700 focus:outline-none"
              />
              <div className="grid grid-cols-2 gap-2">
                <input
                  type="text"
                  placeholder="Usuario (ej. luis)"
                  value={newUserUsername}
                  onChange={(e) => setNewUserUsername(e.target.value)}
                  className="bg-slate-900 text-white text-xs px-2.5 py-1.5 rounded-lg border border-slate-700 focus:outline-none"
                />
                <input
                  type="text"
                  required
                  placeholder="PIN (ej. 5555)"
                  value={newUserPin}
                  onChange={(e) => setNewUserPin(e.target.value)}
                  className="bg-slate-900 text-white text-xs px-2.5 py-1.5 rounded-lg border border-slate-700 focus:outline-none font-mono"
                />
              </div>
              <div className="flex items-center justify-between gap-2 mt-1">
                <select
                  value={newUserRole}
                  onChange={(e) => setNewUserRole(e.target.value as any)}
                  className="bg-slate-900 text-slate-300 text-xs px-2 py-1.5 rounded-lg border border-slate-700"
                >
                  <option value="tecnico">Rol: Técnico (Solo registra)</option>
                  <option value="admin">Rol: Admin (Acceso total)</option>
                </select>
                <button
                  type="submit"
                  className="px-3 py-1.5 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-lg"
                >
                  Guardar
                </button>
              </div>
            </form>
          )}

          {/* Worker Cards */}
          <div className="flex flex-col gap-2">
            {users.map((u) => (
              <div
                key={u.id}
                className="flex items-center justify-between p-2.5 bg-slate-950/70 rounded-xl border border-slate-800/80"
              >
                <div className="flex items-center gap-2.5">
                  <div
                    className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-white shadow-sm"
                    style={{ backgroundColor: u.color }}
                  >
                    {u.name.charAt(0)}
                  </div>
                  <div>
                    <span className="text-xs font-bold text-slate-200 block leading-tight">{u.name}</span>
                    <span className="text-[10px] text-slate-400">
                      @{u.username} · PIN: <strong className="font-mono text-slate-300">{u.pin}</strong> ·{' '}
                      <span className={u.role === 'admin' ? 'text-sky-400 font-semibold' : 'text-emerald-400'}>
                        {u.role === 'admin' ? 'Admin' : 'Técnico'}
                      </span>
                    </span>
                  </div>
                </div>

                {users.length > 1 && (
                  <button
                    onClick={() => handleDeleteUser(u.id)}
                    className="p-1 text-slate-500 hover:text-rose-400 rounded transition-colors"
                    title="Eliminar usuario"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* Section: Android APK */}
        <div className="bg-gradient-to-r from-emerald-950/60 to-slate-900 border border-emerald-800/60 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-2">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-lg bg-emerald-900 flex items-center justify-center text-emerald-300">
                <Smartphone className="w-4 h-4" />
              </div>
              <div>
                <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                  APK para Celular Android
                </h3>
                <span className="text-[10px] text-emerald-400 font-semibold">
                  Proyecto nativo Android + GitHub Actions
                </span>
              </div>
            </div>
            <button
              onClick={onOpenApkModal}
              className="px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold transition-colors cursor-pointer shadow-md"
            >
              Ver / Descargar APK
            </button>
          </div>
          <p className="text-[11px] text-slate-300">
            El proyecto ya tiene la carpeta nativa <code>android/</code> y el workflow automático de GitHub. También puedes instalarla de inmediato en el celular desde Chrome.
          </p>
        </div>

        {/* Section 5: Currency Configuration */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm flex items-center justify-between">
          <div>
            <span className="text-xs font-bold text-white block">Símbolo de Moneda</span>
            <span className="text-[10px] text-slate-400">Por defecto Soles (S/) o Dólares ($)</span>
          </div>
          <div className="flex items-center gap-1">
            {['S/', '$', 'Bs', '€'].map((sym) => (
              <button
                key={sym}
                onClick={() => {
                  onChangeCurrency(sym);
                  triggerHaptic(20);
                }}
                className={`w-9 h-8 rounded-lg text-xs font-bold border transition-colors ${
                  currency === sym
                    ? 'bg-sky-600 text-white border-sky-500'
                    : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-white'
                }`}
              >
                {sym}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
