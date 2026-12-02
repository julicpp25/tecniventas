import React, { useState } from 'react';
import { getAppsScriptCode } from '../utils/sheetSync';
import { triggerHaptic } from '../utils/audioFeedback';
import { FileSpreadsheet, Copy, Check, ExternalLink, ShieldCheck, X, Sparkles } from 'lucide-react';

interface SheetsInstructionsModalProps {
  isOpen: boolean;
  onClose: () => void;
  ownerEmail?: string;
}

export const SheetsInstructionsModal: React.FC<SheetsInstructionsModalProps> = ({
  isOpen,
  onClose,
  ownerEmail = 'juliocporrasp1985@gmail.com',
}) => {
  const [copiedScript, setCopiedScript] = useState(false);

  if (!isOpen) return null;

  const handleCopyScript = () => {
    triggerHaptic(40);
    const code = getAppsScriptCode();
    navigator.clipboard.writeText(code);
    setCopiedScript(true);
    setTimeout(() => setCopiedScript(false), 2500);
  };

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
              <h3 className="text-sm font-bold text-white leading-tight">Configuración Google Sheets & Apps Script</h3>
              <p className="text-[11px] text-slate-400">Almacenamiento seguro e inalterable</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Security badge */}
        <div className="my-3 p-3 bg-sky-950/40 border border-sky-800/60 rounded-xl flex items-start gap-2.5">
          <ShieldCheck className="w-5 h-5 text-sky-400 shrink-0 mt-0.5" />
          <div className="text-xs text-slate-300">
            <span className="font-bold text-sky-300 block mb-0.5">Almacenamiento Protegido</span>
            <p className="text-[11px] text-slate-300 leading-relaxed">
              Los técnicos no tienen acceso a modificar ni ver la URL de guardado. Cada registro que hagan por voz o teclado se guardará automáticamente en tu hoja de Google Sheets.
            </p>
          </div>
        </div>

        {/* Step-by-step */}
        <div className="flex flex-col gap-3 text-xs text-slate-300">
          <h4 className="font-bold text-white uppercase text-[11px] tracking-wider">
            Pasos para tu cuenta ({ownerEmail}):
          </h4>

          <ol className="flex flex-col gap-2.5">
            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                1
              </span>
              <div>
                <span>Abre tu Google Drive con <strong>{ownerEmail}</strong> y crea una hoja de cálculo nueva:</span>
                <a
                  href="https://sheets.new"
                  target="_blank"
                  rel="noreferrer"
                  className="mt-1 inline-flex items-center gap-1 text-sky-400 hover:text-sky-300 font-bold underline"
                >
                  <span>Abrir sheets.new</span>
                  <ExternalLink className="w-3 h-3" />
                </a>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                2
              </span>
              <div>
                <span>En el menú superior de la hoja, haz clic en:</span>
                <p className="font-semibold text-slate-200 mt-0.5">Extensiones &gt; Apps Script</p>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                3
              </span>
              <div className="w-full">
                <span>Borra cualquier código existente y pega este script:</span>
                <button
                  type="button"
                  onClick={handleCopyScript}
                  className="mt-1.5 w-full py-2 px-3 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800/80 text-emerald-300 rounded-xl font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
                >
                  {copiedScript ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4" />}
                  <span>{copiedScript ? '¡Código Copiado al Portapapeles!' : 'Copiar Código de Apps Script'}</span>
                </button>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                4
              </span>
              <div>
                <span>Haz clic en el botón azul <strong>"Implementar"</strong> (arriba a la derecha) &gt; <strong>"Nueva implementación"</strong>.</span>
                <p className="text-[11px] text-slate-400 mt-1">
                  En tipo selecciona: <strong className="text-slate-200">Aplicación web</strong>.
                </p>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                5
              </span>
              <div>
                <span>En <strong>"Quién tiene acceso"</strong> selecciona:</span>
                <p className="font-bold text-emerald-300 mt-0.5">"Cualquier persona" (Anyone)</p>
                <p className="text-[11px] text-slate-400 mt-1 leading-relaxed">
                  (Esto permite que la app en los celulares de los técnicos envíe los datos a la hoja sin que ellos necesiten tu contraseña de correo).
                </p>
              </div>
            </li>

            <li className="flex items-start gap-2">
              <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                6
              </span>
              <div>
                <span>Haz clic en <strong>"Implementar"</strong>. ¡Y listo!</span>
                <p className="text-[11px] text-slate-400 mt-0.5">
                  La hoja creará automáticamente las columnas: Código, Fecha, Hora, Tipo, Detalle, Categoría, Monto, Método de Pago y Técnico.
                </p>
              </div>
            </li>
          </ol>
        </div>

        <button
          onClick={onClose}
          className="mt-5 w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
        >
          Entendido, cerrar
        </button>
      </div>
    </div>
  );
};
