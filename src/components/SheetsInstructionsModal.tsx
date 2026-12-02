import React, { useState } from 'react';
import { getAppsScriptCode, testSheetWebhook } from '../utils/sheetSync';
import { triggerHaptic } from '../utils/audioFeedback';
import {
  FileSpreadsheet,
  Copy,
  Check,
  ExternalLink,
  ShieldCheck,
  X,
  Link2,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  HelpCircle,
  Send,
} from 'lucide-react';

interface SheetsInstructionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentWebhookUrl: string;
  onSaveWebhookUrl: (url: string) => Promise<boolean>;
  onSyncAll: () => Promise<string>;
  unsyncedCount: number;
  ownerEmail?: string;
  spreadsheetUrl?: string;
  onClearSheet?: () => Promise<boolean>;
}

export const SheetsInstructionsModal: React.FC<SheetsInstructionsModalProps> = ({
  isOpen,
  onClose,
  currentWebhookUrl,
  onSaveWebhookUrl,
  onSyncAll,
  unsyncedCount,
  ownerEmail = 'juliocporrasp1985@gmail.com',
  spreadsheetUrl,
  onClearSheet,
}) => {
  const [copiedScript, setCopiedScript] = useState(false);
  const [inputUrl, setInputUrl] = useState(
    currentWebhookUrl && !currentWebhookUrl.includes('CompufastServiceStoreAutoSync')
      ? currentWebhookUrl
      : ''
  );
  const [isTesting, setIsTesting] = useState(false);
  const [testStatus, setTestStatus] = useState<{ success: boolean; msg: string } | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncMsg, setSyncMsg] = useState<string | null>(null);
  const [isClearing, setIsClearing] = useState(false);
  const [clearMsg, setClearMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleClear = async () => {
    if (!onClearSheet) return;
    setIsClearing(true);
    setClearMsg(null);
    triggerHaptic(40);
    const ok = await onClearSheet();
    setIsClearing(false);
    if (ok) {
      setClearMsg('¡Hoja limpiada exitosamente! Se eliminaron las filas de prueba.');
    } else {
      setClearMsg('No se pudo limpiar automáticamente. Puedes borrar las filas 2 a 20 directamente en Google Sheets.');
    }
  };

  const handleCopyScript = () => {
    triggerHaptic(40);
    const code = getAppsScriptCode();
    navigator.clipboard.writeText(code);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

  const handleConnectAndTest = async () => {
    const cleanUrl = inputUrl.trim();
    if (!cleanUrl) {
      setTestStatus({ success: false, msg: 'Pega la URL de tu aplicación web (Apps Script).' });
      return;
    }

    if (!cleanUrl.startsWith('https://script.google.com/macros/s/')) {
      setTestStatus({
        success: false,
        msg: 'La URL debe empezar con "https://script.google.com/macros/s/" y terminar en "/exec". No uses la URL de edición.',
      });
      return;
    }

    setIsTesting(true);
    setTestStatus(null);
    triggerHaptic(30);

    // Save and test
    const ok = await onSaveWebhookUrl(cleanUrl);
    setIsTesting(false);

    if (ok) {
      setTestStatus({
        success: true,
        msg: '¡Conexión verificada! Se envió una fila de prueba exitosamente a tu Google Sheet.',
      });
      triggerHaptic(60);
    } else {
      setTestStatus({
        success: false,
        msg: 'No se pudo conectar. Verifica que en Google Apps Script pusiste "Quién tiene acceso: Cualquier persona" (no "Solo yo").',
      });
      triggerHaptic(80);
    }
  };

  const handleManualSync = async () => {
    setIsSyncing(true);
    setSyncMsg(null);
    triggerHaptic(30);

    const msg = await onSyncAll();
    setIsSyncing(false);
    setSyncMsg(msg);
  };

  const isConnected =
    currentWebhookUrl &&
    !currentWebhookUrl.includes('CompufastServiceStoreAutoSync') &&
    currentWebhookUrl.startsWith('https://script.google.com/macros/s/');

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-950 border border-emerald-800/80 flex items-center justify-center text-emerald-400">
              <FileSpreadsheet className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">Vincular con Google Sheets</h3>
              <p className="text-[11px] text-slate-400">Panel de conexión segura (Solo Administrador)</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status Pill */}
        <div className="my-3 flex items-center justify-between p-3 rounded-xl bg-slate-950 border border-slate-800">
          <span className="text-xs font-bold text-slate-300">Estado de Google Sheets:</span>
          {isConnected ? (
            <span className="text-xs font-bold text-emerald-400 bg-emerald-950/80 border border-emerald-800/80 px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
              <span>Conectado y Listo</span>
            </span>
          ) : (
            <span className="text-xs font-bold text-amber-400 bg-amber-950/80 border border-amber-800/80 px-2.5 py-1 rounded-full flex items-center gap-1.5">
              <span className="w-2 h-2 rounded-full bg-amber-400" />
              <span>Falta Vincular URL</span>
            </span>
          )}
        </div>

        {/* SECTION 1: URL Linker Input (THE KEY PIECE) */}
        <div className="mb-4 p-3.5 bg-gradient-to-tr from-sky-950/60 to-slate-900 border border-sky-800/60 rounded-2xl flex flex-col gap-2.5 shadow-sm">
          <div className="flex items-center gap-1.5 text-xs font-bold text-sky-300">
            <Link2 className="w-4 h-4 text-sky-400" />
            <span>Pega aquí la URL de tu Aplicación Web (Apps Script):</span>
          </div>

          <p className="text-[11px] text-slate-300 leading-relaxed">
            Es la URL que Google te da al hacer clic en <em>"Implementar"</em> (termina en <code>/exec</code>).
          </p>

          <input
            type="url"
            value={inputUrl}
            onChange={(e) => setInputUrl(e.target.value)}
            placeholder="https://script.google.com/macros/s/AKfycb.../exec"
            className="w-full bg-slate-950 text-slate-100 text-xs px-3 py-2 rounded-xl border border-slate-700 focus:outline-none focus:border-sky-500 font-mono"
          />

          {testStatus && (
            <div
              className={`p-2.5 rounded-xl text-xs flex items-start gap-2 ${
                testStatus.success
                  ? 'bg-emerald-950/80 border border-emerald-800 text-emerald-200'
                  : 'bg-rose-950/80 border border-rose-800 text-rose-200'
              }`}
            >
              {testStatus.success ? (
                <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-400 mt-0.5" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-rose-400 mt-0.5" />
              )}
              <span className="font-medium leading-relaxed">{testStatus.msg}</span>
            </div>
          )}

          <button
            type="button"
            onClick={handleConnectAndTest}
            disabled={isTesting}
            className="w-full py-2.5 bg-sky-600 hover:bg-sky-500 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isTesting ? 'animate-spin' : ''}`} />
            <span>{isTesting ? 'Probando conexión con tu hoja...' : 'Vincular y Probar Conexión Ahora'}</span>
          </button>

          {/* Live Open & Actions for connected sheet */}
          {isConnected && (
            <div className="pt-2 border-t border-slate-800/80 flex flex-col gap-2">
              {spreadsheetUrl && (
                <a
                  href={spreadsheetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer shadow-md"
                >
                  <FileSpreadsheet className="w-4 h-4" />
                  <span>Abrir mi Hoja de Google Sheets en Tiempo Real</span>
                  <ExternalLink className="w-3.5 h-3.5 opacity-80" />
                </a>
              )}

              <button
                type="button"
                onClick={handleManualSync}
                disabled={isSyncing}
                className="w-full py-2 bg-sky-700 hover:bg-sky-600 disabled:opacity-50 text-white rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition-colors cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {isSyncing
                    ? 'Sincronizando con Google Sheets...'
                    : `Sincronizar y Descargar Movimientos`}
                </span>
              </button>
              {syncMsg && (
                <p className="text-[11px] text-emerald-300 font-semibold text-center">{syncMsg}</p>
              )}

              {onClearSheet && (
                <div className="pt-1.5 flex flex-col gap-1">
                  <button
                    type="button"
                    onClick={handleClear}
                    disabled={isClearing}
                    className="w-full py-1.5 bg-rose-950/80 hover:bg-rose-900 border border-rose-800 text-rose-300 rounded-xl text-[11px] font-semibold flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                  >
                    <span>{isClearing ? 'Limpiando...' : 'Vaciar/Limpiar registros de prueba en Google Sheets'}</span>
                  </button>
                  {clearMsg && (
                    <p className="text-[10px] text-amber-300 font-medium text-center">{clearMsg}</p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* SECTION 2: Step-by-Step Instructions */}
        <div className="flex flex-col gap-3 text-xs text-slate-300">
          <h4 className="font-bold text-white uppercase text-[11px] tracking-wider flex items-center gap-1.5">
            <HelpCircle className="w-3.5 h-3.5 text-sky-400" />
            Pasos exactos en Google Sheets:
          </h4>

          <ol className="flex flex-col gap-2.5">
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                1
              </span>
              <div>
                <span>Crea tu hoja en </span>
                <a
                  href="https://sheets.new"
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-0.5 text-sky-400 hover:text-sky-300 font-bold underline"
                >
                  sheets.new <ExternalLink className="w-3 h-3" />
                </a>
                <span> con tu correo <strong>{ownerEmail}</strong>.</span>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                2
              </span>
              <div>
                <span>Ve a <strong>Extensiones &gt; Apps Script</strong>.</span>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                3
              </span>
              <div className="w-full">
                <span>Borra todo el texto y pega este script:</span>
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
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                4
              </span>
              <div>
                <span>Haz clic en <strong>"Implementar"</strong> &gt; <strong>"Nueva implementación"</strong> (tipo: Aplicación web).</span>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-rose-950 text-rose-300 border border-rose-800 font-bold flex items-center justify-center shrink-0 text-[10px]">
                5
              </span>
              <div className="bg-rose-950/30 border border-rose-900/60 p-2 rounded-xl">
                <strong className="text-rose-300 block mb-0.5">MUY IMPORTANTE (Revisa esto):</strong>
                <span>En "Quién tiene acceso" (Who has access), DEBE decir:</span>
                <p className="font-bold text-white bg-rose-900/60 px-1.5 py-0.5 rounded mt-1 inline-block">
                  "Cualquier persona" (Anyone)
                </p>
                <p className="text-[10px] text-slate-400 mt-1">
                  Si dejas "Solo yo", Google bloquea los envíos automáticos de los celulares.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                6
              </span>
              <div>
                <span>Haz clic en <strong>"Implementar"</strong>, copia la URL que te da Google y pégala en la casilla azul de arriba.</span>
              </div>
            </li>
          </ol>
        </div>

        <button
          onClick={onClose}
          className="mt-5 w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
        >
          Cerrar Ventana
        </button>
      </div>
    </div>
  );
};
