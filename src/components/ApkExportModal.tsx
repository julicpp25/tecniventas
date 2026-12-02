import React, { useState } from 'react';
import { Smartphone, CheckCircle2, Download, Github, HelpCircle, X, Terminal, ArrowRight, Share2, Copy, Check } from 'lucide-react';
import { triggerHaptic } from '../utils/audioFeedback';

interface ApkExportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const ApkExportModal: React.FC<ApkExportModalProps> = ({ isOpen, onClose }) => {
  const [copiedLink, setCopiedLink] = useState(false);
  const [activeTab, setActiveTab] = useState<'github' | 'directa' | 'studio'>('github');

  if (!isOpen) return null;

  const currentUrl = typeof window !== 'undefined' ? window.location.href : '';

  const handleCopyLink = () => {
    triggerHaptic(40);
    navigator.clipboard.writeText(currentUrl);
    setCopiedLink(true);
    setTimeout(() => setCopiedLink(false), 2000);
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl max-h-[92vh] overflow-y-auto">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div className="flex items-center gap-2">
            <div className="w-8 h-8 rounded-xl bg-emerald-950 border border-emerald-800/80 flex items-center justify-center text-emerald-400">
              <Smartphone className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-sm font-bold text-white leading-tight">Instalador APK para Celular</h3>
              <p className="text-[11px] text-slate-400">Proyecto nativo Android listo para compilar</p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Status badges */}
        <div className="grid grid-cols-2 gap-2 my-3">
          <div className="p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="leading-tight">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">Proyecto Android</span>
              <span className="text-xs font-bold text-slate-200">Capacitor 6 Listo</span>
            </div>
          </div>

          <div className="p-2.5 bg-slate-950/80 rounded-xl border border-slate-800 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
            <div className="leading-tight">
              <span className="text-[10px] text-slate-400 uppercase font-bold block">GitHub Actions</span>
              <span className="text-xs font-bold text-slate-200">Auto-Build Activo</span>
            </div>
          </div>
        </div>

        {/* Tab switch */}
        <div className="grid grid-cols-3 gap-1 p-1 bg-slate-950 rounded-xl border border-slate-800 mb-3 text-xs">
          <button
            onClick={() => setActiveTab('github')}
            className={`py-1.5 font-bold rounded-lg transition-all ${
              activeTab === 'github' ? 'bg-sky-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            1. En GitHub
          </button>
          <button
            onClick={() => setActiveTab('directa')}
            className={`py-1.5 font-bold rounded-lg transition-all ${
              activeTab === 'directa' ? 'bg-emerald-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            2. En el Celular
          </button>
          <button
            onClick={() => setActiveTab('studio')}
            className={`py-1.5 font-bold rounded-lg transition-all ${
              activeTab === 'studio' ? 'bg-indigo-600 text-white shadow-sm' : 'text-slate-400 hover:text-white'
            }`}
          >
            3. Local (PC)
          </button>
        </div>

        {/* Content Tab 1: GitHub automated APK */}
        {activeTab === 'github' && (
          <div className="flex flex-col gap-3 text-xs text-slate-300">
            <div className="p-3 bg-sky-950/40 border border-sky-800/60 rounded-xl">
              <span className="font-bold text-sky-300 block mb-1 flex items-center gap-1.5">
                <Github className="w-4 h-4 text-sky-400" />
                Compilación Automática en GitHub (Sin instalar nada)
              </span>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Ya dejamos configurado el archivo <code className="text-sky-300 bg-slate-950 px-1 py-0.5 rounded">.github/workflows/build-apk.yml</code>.
              </p>
            </div>

            <ol className="flex flex-col gap-2.5">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-800 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  1
                </span>
                <span>
                  Sube los archivos del proyecto a tu repositorio de <strong>GitHub</strong> (mediante <code className="text-slate-200">git push</code>).
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-800 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  2
                </span>
                <span>
                  En GitHub, haz clic en la pestaña <strong>"Actions"</strong>. Verás el proceso <em>"Compilar APK Android (Compufast)"</em> ejecutándose automáticamente.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-800 text-sky-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  3
                </span>
                <span>
                  Al terminar (1-2 minutos), en la sección <strong>Artifacts</strong> o <strong>Releases</strong> encontrarás el archivo <strong>Compufast.apk</strong> listo para descargar e instalar en cualquier celular Android.
                </span>
              </li>
            </ol>
          </div>
        )}

        {/* Content Tab 2: Direct Install (PWA to mobile) */}
        {activeTab === 'directa' && (
          <div className="flex flex-col gap-3 text-xs text-slate-300">
            <div className="p-3 bg-emerald-950/40 border border-emerald-800/60 rounded-xl">
              <span className="font-bold text-emerald-300 block mb-1">
                Instalación Inmediata en el Celular (Hoy Mismo)
              </span>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                No tienes que esperar a compilar el APK. Esta app tiene soporte nativo para instalarse como aplicación de celular con icono en pantalla e inicio a pantalla completa.
              </p>
            </div>

            <ol className="flex flex-col gap-2.5">
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  1
                </span>
                <span>
                  Abre el link de la app en <strong>Google Chrome</strong> en el celular de los trabajadores.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  2
                </span>
                <span>
                  Toca los <strong>3 puntos verticales</strong> (arriba a la derecha en Chrome) y selecciona <strong>"Instalar aplicación"</strong> o <strong>"Agregar a la pantalla principal"</strong>.
                </span>
              </li>
              <li className="flex items-start gap-2">
                <span className="w-5 h-5 rounded-full bg-slate-800 text-emerald-400 font-bold flex items-center justify-center shrink-0 text-[10px]">
                  3
                </span>
                <span>
                  Se añadirá el icono de <strong>Compufast</strong> en el celular y funcionará como cualquier app instalada con el micrófono activo.
                </span>
              </li>
            </ol>

            <button
              onClick={handleCopyLink}
              className="mt-1 w-full py-2 bg-slate-800 hover:bg-slate-700 text-slate-200 border border-slate-700 rounded-xl font-bold flex items-center justify-center gap-2 transition-colors"
            >
              {copiedLink ? <Check className="w-4 h-4 text-emerald-400" /> : <Copy className="w-4 h-4 text-emerald-400" />}
              <span>{copiedLink ? '¡Enlace copiado! Envíalo por WhatsApp' : 'Copiar enlace para abrir en el celular'}</span>
            </button>
          </div>
        )}

        {/* Content Tab 3: Local Android Studio */}
        {activeTab === 'studio' && (
          <div className="flex flex-col gap-3 text-xs text-slate-300">
            <div className="p-3 bg-indigo-950/40 border border-indigo-800/60 rounded-xl">
              <span className="font-bold text-indigo-300 block mb-1 flex items-center gap-1.5">
                <Terminal className="w-4 h-4 text-indigo-400" />
                Compilar con Android Studio en tu PC
              </span>
              <p className="text-[11px] text-slate-300 leading-relaxed">
                Si clonas el repositorio en tu computadora con Android Studio:
              </p>
            </div>

            <div className="bg-slate-950 p-3 rounded-xl border border-slate-800 font-mono text-[11px] text-slate-200 flex flex-col gap-1.5">
              <span className="text-slate-400"># 1. Compilar web y sincronizar</span>
              <span className="text-sky-300">npm run build</span>
              <span className="text-sky-300">npx cap sync android</span>
              <span className="text-slate-400 mt-1"># 2. Abrir en Android Studio</span>
              <span className="text-sky-300">npx cap open android</span>
              <span className="text-slate-400 mt-1"># 3. En Android Studio:</span>
              <span className="text-emerald-400">Build &gt; Build Bundle(s) / APK(s) &gt; Build APK(s)</span>
            </div>
          </div>
        )}

        {/* Close Button */}
        <button
          onClick={onClose}
          className="mt-4 w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold text-xs rounded-xl transition-colors cursor-pointer"
        >
          Entendido, cerrar
        </button>
      </div>
    </div>
  );
};
