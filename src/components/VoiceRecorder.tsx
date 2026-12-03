import React, { useState, useEffect, useRef } from 'react';
import { User, Transaction, TransactionCategory, PaymentMethod, TransactionType } from '../types';
import { parseVoiceTranscript, parseLocalVoiceInput } from '../utils/speechParser';
import { playMicStartSound, playMicStopSound, playSuccessSound, triggerHaptic } from '../utils/audioFeedback';
import {
  Mic,
  MicOff,
  Check,
  X,
  Volume2,
  Sparkles,
  ArrowDownRight,
  ArrowUpRight,
  Edit3,
  RotateCcw,
  Plus,
  Minus,
} from 'lucide-react';

interface VoiceRecorderProps {
  currentUser: User;
  currency: string;
  onSaveTransaction: (data: Omit<Transaction, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt' | 'sincronizadoSheet'>) => void;
  onOpenManualModal: () => void;
  onOpenServiceOrderModal: () => void;
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  currentUser,
  currency,
  onSaveTransaction,
  onOpenManualModal,
  onOpenServiceOrderModal,
}) => {
  const [isRecording, setIsRecording] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [transcript, setTranscript] = useState('');
  const [speechSupported, setSpeechSupported] = useState(true);
  const [micPermissionError, setMicPermissionError] = useState<string | null>(null);
  const [validationError, setValidationError] = useState<string | null>(null);

  // Review & Confirmation Form state
  const [detectedData, setDetectedData] = useState<{
    tipo: TransactionType;
    concepto: string;
    monto: number;
    categoria: TransactionCategory | string;
    metodoPago: PaymentMethod;
    cliente: string;
  } | null>(null);

  const recognitionRef = useRef<any>(null);

  // Initialize SpeechRecognition on mount
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

    if (!SpeechRecognition) {
      setSpeechSupported(false);
      return;
    }

    const recognition = new SpeechRecognition();
    recognition.lang = 'es-PE'; // Spanish (Peru / Latin America)
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    recognition.continuous = false;

    recognition.onstart = () => {
      setIsRecording(true);
      setMicPermissionError(null);
      setTranscript('');
      playMicStartSound();
      triggerHaptic(50);
    };

    recognition.onresult = (event: any) => {
      let current = '';
      for (let i = 0; i < event.results.length; i++) {
        current += event.results[i][0].transcript;
      }
      setTranscript(current);
    };

    recognition.onerror = (event: any) => {
      console.warn('Speech recognition error:', event.error);
      setIsRecording(false);
      playMicStopSound();

      if (event.error === 'not-allowed') {
        setMicPermissionError('Permiso de micrófono denegado. Habilítalo en tu navegador o usa ingreso manual.');
      } else if (event.error === 'no-speech') {
        setMicPermissionError('No se escuchó nada. Intenta hablar más cerca del celular.');
      } else {
        setMicPermissionError(`Error de voz: ${event.error}. Intenta de nuevo.`);
      }
    };

    recognition.onend = () => {
      setIsRecording(false);
      playMicStopSound();
    };

    recognitionRef.current = recognition;

    return () => {
      if (recognitionRef.current) {
        try {
          recognitionRef.current.abort();
        } catch {
          // ignore
        }
      }
    };
  }, []);

  // When speech ends and we have transcript, parse it
  useEffect(() => {
    if (!isRecording && transcript.trim().length > 2 && !detectedData) {
      handleProcessTranscript(transcript);
    }
  }, [isRecording, transcript]);

  const startListening = () => {
    setMicPermissionError(null);
    setDetectedData(null);
    setTranscript('');

    if (!recognitionRef.current) {
      setSpeechSupported(false);
      return;
    }

    try {
      recognitionRef.current.start();
    } catch (err: any) {
      console.warn('Start recognition failed:', err);
      try {
        recognitionRef.current.abort();
        setTimeout(() => recognitionRef.current.start(), 100);
      } catch (retryErr) {
        setMicPermissionError('No se pudo iniciar el micrófono. Usa el botón manual.');
      }
    }
  };

  const stopListening = () => {
    if (recognitionRef.current && isRecording) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
    }
  };

  const handleProcessTranscript = async (text: string) => {
    setIsProcessing(true);
    try {
      const parsed = await parseVoiceTranscript(text);
      setDetectedData({
        tipo: parsed.tipo,
        concepto: parsed.concepto,
        monto: parsed.monto || 0,
        categoria: parsed.categoria,
        metodoPago: parsed.metodoPago,
        cliente: parsed.cliente || '',
      });
      triggerHaptic(40);
    } catch {
      const fallback = parseLocalVoiceInput(text);
      setDetectedData({
        tipo: fallback.tipo,
        concepto: fallback.concepto,
        monto: fallback.monto || 0,
        categoria: fallback.categoria,
        metodoPago: fallback.metodoPago,
        cliente: fallback.cliente || '',
      });
    } finally {
      setIsProcessing(false);
    }
  };

  // Quick preset voice phrases for 1-tap testing or fast store work
  const handleQuickPhrase = (phrase: string) => {
    setTranscript(phrase);
    handleProcessTranscript(phrase);
  };

  const handleConfirmSave = () => {
    if (!detectedData) return;
    if (detectedData.monto <= 0) {
      setValidationError('Por favor ingresa un monto válido mayor a 0');
      triggerHaptic(60);
      return;
    }
    setValidationError(null);

    playSuccessSound();
    triggerHaptic(80);

    onSaveTransaction({
      tipo: detectedData.tipo,
      concepto: detectedData.concepto || (detectedData.tipo === 'ingreso' ? 'Servicio de Cómputo' : 'Gasto operativo'),
      monto: Number(detectedData.monto),
      categoria: detectedData.categoria,
      metodoPago: detectedData.metodoPago,
      cliente: detectedData.cliente || undefined,
      tecnicoId: currentUser.id,
      tecnicoNombre: currentUser.name,
    });

    // Reset state for next swift recording
    setDetectedData(null);
    setTranscript('');
  };

  const handleCancel = () => {
    setDetectedData(null);
    setTranscript('');
  };

  const adjustAmount = (delta: number) => {
    if (!detectedData) return;
    const newAmount = Math.max(0, Number((detectedData.monto + delta).toFixed(2)));
    setDetectedData({ ...detectedData, monto: newAmount });
    triggerHaptic(30);
  };

  const CATEGORIES: TransactionCategory[] = [
    'Servicio Técnico',
    'Venta Cómputo',
    'Mantenimiento',
    'Repuestos',
    'Gastos de Tienda',
    'Otros',
  ];

  const PAYMENT_METHODS: PaymentMethod[] = ['Efectivo', 'Yape / Plin', 'Transferencia', 'Tarjeta'];

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto">
      {/* Top Banner: Quick instructions */}
      <div className="px-4 pt-3 pb-2 text-center shrink-0">
        <span className="text-[11px] font-semibold tracking-wider uppercase text-sky-400/90 bg-sky-950/70 border border-sky-800/40 px-2.5 py-1 rounded-full inline-block">
          {currentUser.role === 'admin' ? 'Registro Rápido por Voz (Admin)' : `Registro por Voz - ${currentUser.name}`}
        </span>
      </div>

      {/* Main Interactive Stage */}
      <div className="flex-1 px-4 py-2 flex flex-col justify-center items-center max-w-md mx-auto w-full">
        {/* State A: Recording or Processing */}
        {isRecording || isProcessing ? (
          <div className="w-full flex flex-col items-center justify-center my-auto py-6">
            {/* Pulsing Voice Sphere */}
            <div className="relative flex items-center justify-center my-6">
              <div className="absolute w-36 h-36 rounded-full bg-rose-500/20 animate-ping" />
              <div className="absolute w-28 h-28 rounded-full bg-rose-500/30 animate-pulse" />
              <button
                onClick={stopListening}
                className="relative z-10 w-24 h-24 rounded-full bg-gradient-to-tr from-rose-600 to-red-500 text-white flex flex-col items-center justify-center shadow-xl shadow-rose-900/50 cursor-pointer active:scale-95 transition-transform"
                aria-label="Detener grabación"
              >
                <Mic className="w-10 h-10 animate-pulse" />
                <span className="text-[10px] font-bold mt-1 tracking-wider uppercase">Detener</span>
              </button>
            </div>

            <div className="text-center w-full px-4">
              <p className="text-sm font-semibold text-rose-400 animate-pulse">
                {isProcessing ? 'Analizando audio con IA...' : 'Escuchando... Habla con naturalidad'}
              </p>
              <div className="mt-3 p-3 bg-slate-900/90 border border-slate-800 rounded-xl min-h-[56px] flex items-center justify-center">
                <p className="text-sm text-slate-200 font-medium italic">
                  "{transcript || 'Di el servicio o gasto y el costo...'}"
                </p>
              </div>
            </div>

            <button
              onClick={stopListening}
              className="mt-6 px-6 py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-xl border border-slate-700 flex items-center gap-2 transition-colors cursor-pointer"
            >
              <Check className="w-4 h-4 text-emerald-400" />
              <span>Listo, procesar voz</span>
            </button>
          </div>
        ) : detectedData ? (
          /* State B: Review & Confirmation Card */
          <div className="w-full bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-2xl flex flex-col gap-3.5 my-auto animate-in fade-in zoom-in-95 duration-150">
            {/* Header: Type Toggle & Reset */}
            <div className="flex items-center justify-between gap-2 border-b border-slate-800/80 pb-3">
              <div className="flex items-center gap-1 bg-slate-950 p-1 rounded-xl border border-slate-800">
                <button
                  type="button"
                  onClick={() => setDetectedData({ ...detectedData, tipo: 'ingreso' })}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    detectedData.tipo === 'ingreso'
                      ? 'bg-emerald-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ArrowDownRight className="w-4 h-4" />
                  <span>INGRESO</span>
                </button>
                <button
                  type="button"
                  onClick={() => setDetectedData({ ...detectedData, tipo: 'egreso' })}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-bold transition-all ${
                    detectedData.tipo === 'egreso'
                      ? 'bg-rose-600 text-white shadow-sm'
                      : 'text-slate-400 hover:text-slate-200'
                  }`}
                >
                  <ArrowUpRight className="w-4 h-4" />
                  <span>EGRESO</span>
                </button>
              </div>

              <button
                onClick={handleCancel}
                className="p-2 text-slate-400 hover:text-rose-400 hover:bg-slate-800 rounded-lg transition-colors"
                title="Descartar y volver a grabar"
              >
                <RotateCcw className="w-4 h-4" />
              </button>
            </div>

            {/* Monto Prominente con Ajuste Rápido */}
            <div className="flex flex-col items-center justify-center py-1">
              <span className="text-[11px] font-medium text-slate-400 uppercase tracking-wider mb-1">
                Monto a Registrar
              </span>
              <div className="flex items-center gap-2">
                <span className="text-2xl font-bold text-slate-400">{currency}</span>
                <input
                  type="number"
                  step="any"
                  value={detectedData.monto || ''}
                  onChange={(e) =>
                    setDetectedData({
                      ...detectedData,
                      monto: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-36 text-center text-3xl font-black bg-slate-950 text-white border border-slate-700 rounded-xl px-2 py-1 focus:outline-none focus:border-sky-500 tracking-tight"
                  placeholder="0.00"
                />
              </div>

              {/* Quick +/- buttons */}
              <div className="flex items-center gap-1.5 mt-2.5">
                <button
                  type="button"
                  onClick={() => adjustAmount(-10)}
                  className="px-2 py-1 bg-slate-800 hover:bg-slate-700 text-slate-300 text-[11px] font-semibold rounded-lg border border-slate-700"
                >
                  -10
                </button>
                <button
                  type="button"
                  onClick={() => adjustAmount(10)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[11px] font-semibold rounded-lg border border-slate-700"
                >
                  +10
                </button>
                <button
                  type="button"
                  onClick={() => adjustAmount(20)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[11px] font-semibold rounded-lg border border-slate-700"
                >
                  +20
                </button>
                <button
                  type="button"
                  onClick={() => adjustAmount(50)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[11px] font-semibold rounded-lg border border-slate-700"
                >
                  +50
                </button>
                <button
                  type="button"
                  onClick={() => adjustAmount(100)}
                  className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 text-emerald-400 text-[11px] font-semibold rounded-lg border border-slate-700"
                >
                  +100
                </button>
              </div>
            </div>

            {/* Concepto / Detalle del servicio o venta */}
            <div>
              <label className="text-[11px] font-medium text-slate-400 block mb-1">
                Detalle del Servicio o Producto
              </label>
              <div className="relative">
                <input
                  type="text"
                  value={detectedData.concepto}
                  onChange={(e) => setDetectedData({ ...detectedData, concepto: e.target.value })}
                  placeholder="Ej. Mantenimiento laptop Asus y pasta térmica"
                  className="w-full bg-slate-950 text-slate-100 border border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-sky-500 pr-8 font-medium"
                />
                <Edit3 className="w-3.5 h-3.5 text-slate-500 absolute right-2.5 top-2.5 pointer-events-none" />
              </div>
            </div>

            {/* Categoría Selector */}
            <div>
              <label className="text-[11px] font-medium text-slate-400 block mb-1">Categoría</label>
              <div className="grid grid-cols-3 gap-1.5">
                {CATEGORIES.map((cat) => (
                  <button
                    key={cat}
                    type="button"
                    onClick={() => setDetectedData({ ...detectedData, categoria: cat })}
                    className={`px-2 py-1.5 text-[10px] font-semibold rounded-lg border text-center transition-all truncate ${
                      detectedData.categoria === cat
                        ? 'bg-sky-600 text-white border-sky-500 shadow-sm'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {cat}
                  </button>
                ))}
              </div>
            </div>

            {/* Método de Pago */}
            <div>
              <label className="text-[11px] font-medium text-slate-400 block mb-1">Método de Pago</label>
              <div className="grid grid-cols-4 gap-1.5">
                {PAYMENT_METHODS.map((pm) => (
                  <button
                    key={pm}
                    type="button"
                    onClick={() => setDetectedData({ ...detectedData, metodoPago: pm })}
                    className={`px-1.5 py-1.5 text-[10px] font-semibold rounded-lg border text-center transition-all truncate ${
                      detectedData.metodoPago === pm
                        ? 'bg-emerald-700 text-white border-emerald-600 shadow-sm'
                        : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
                    }`}
                  >
                    {pm}
                  </button>
                ))}
              </div>
            </div>

            {/* Big Action Button */}
            <div className="pt-2 flex flex-col gap-2">
              {validationError && (
                <div className="bg-rose-950/80 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center font-medium">
                  {validationError}
                </div>
              )}
              <button
                type="button"
                onClick={handleConfirmSave}
                className={`w-full py-3.5 rounded-xl font-bold text-sm tracking-wide text-white flex items-center justify-center gap-2 shadow-lg cursor-pointer transition-all active:scale-[0.98] ${
                  detectedData.tipo === 'ingreso'
                    ? 'bg-emerald-600 hover:bg-emerald-500 shadow-emerald-950/50'
                    : 'bg-rose-600 hover:bg-rose-500 shadow-rose-950/50'
                }`}
              >
                <Check className="w-5 h-5" />
                <span>
                  CONFIRMAR {detectedData.tipo.toUpperCase()} ({currency} {detectedData.monto.toFixed(2)})
                </span>
              </button>

              <button
                type="button"
                onClick={handleCancel}
                className="w-full py-2 text-xs font-semibold text-slate-400 hover:text-slate-200 text-center"
              >
                Cancelar y volver a grabar
              </button>
            </div>
          </div>
        ) : (
          /* State C: Ready to Record (Big Mic Button) */
          <div className="w-full flex flex-col items-center justify-center my-auto py-2">
            {/* Microphone Permission Warning if any */}
            {micPermissionError && (
              <div className="mb-4 p-3 bg-amber-950/60 border border-amber-800/80 rounded-xl text-amber-200 text-xs text-center w-full">
                <p className="font-medium">{micPermissionError}</p>
              </div>
            )}

            {!speechSupported && (
              <div className="mb-4 p-3 bg-rose-950/60 border border-rose-800/80 rounded-xl text-rose-200 text-xs text-center w-full">
                <p className="font-semibold">Reconocimiento de voz no soportado en este navegador.</p>
                <p className="mt-1 text-[11px] text-rose-300">
                  Usa Google Chrome o activa el ingreso manual con el botón de abajo.
                </p>
              </div>
            )}

            {/* Giant Thumb-Friendly Mic Button */}
            <div className="relative my-4 flex items-center justify-center">
              <div className="absolute w-36 h-36 rounded-full bg-sky-500/10 blur-xl pointer-events-none" />
              <button
                onClick={startListening}
                className="relative z-10 w-28 h-28 rounded-full bg-gradient-to-tr from-sky-600 via-sky-500 to-cyan-400 text-white flex flex-col items-center justify-center shadow-2xl shadow-sky-950/80 cursor-pointer active:scale-95 hover:shadow-sky-500/20 transition-all border-4 border-slate-900 ring-2 ring-sky-400/50"
                aria-label="Iniciar grabación de voz"
              >
                <Mic className="w-11 h-11 drop-shadow" />
                <span className="text-[11px] font-bold mt-1 tracking-wider uppercase drop-shadow">Tocar y hablar</span>
              </button>
            </div>

            {/* Spoken prompt & guide */}
            <div className="text-center px-4 mt-2">
              <h2 className="text-base font-bold text-white tracking-tight">Registro Ágil por Voz</h2>
              <p className="text-xs text-slate-400 mt-1 max-w-[280px] mx-auto leading-relaxed">
                Presiona el micrófono y di tu venta o servicio. Detectará el monto, categoría y fecha al instante.
              </p>
            </div>

            {/* Example speech suggestions */}
            <div className="w-full mt-6 bg-slate-900/80 border border-slate-800 rounded-xl p-3">
              <div className="flex items-center justify-between mb-2">
                <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-sky-400" />
                  Ejemplos rápidos (Toca para probar):
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleQuickPhrase('Cobré 80 soles mantenimiento y cambio de pasta térmica laptop HP')}
                  className="text-left text-[11px] bg-slate-800/90 hover:bg-slate-800 text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-slate-700/60 transition-colors"
                >
                  "Mantenimiento laptop 80 soles"
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPhrase('Venta de disco sólido SSD 480GB Kingston 150 soles con Yape')}
                  className="text-left text-[11px] bg-slate-800/90 hover:bg-slate-800 text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-slate-700/60 transition-colors"
                >
                  "Venta SSD 150 soles Yape"
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPhrase('Formateo e instalación de Windows 11 50 soles en efectivo')}
                  className="text-left text-[11px] bg-slate-800/90 hover:bg-slate-800 text-slate-300 hover:text-white px-2.5 py-1.5 rounded-lg border border-slate-700/60 transition-colors"
                >
                  "Formateo Windows 50 soles"
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPhrase('Gasto 25 soles almuerzo y refrigerio de técnicos')}
                  className="text-left text-[11px] bg-rose-950/50 hover:bg-rose-900/60 text-rose-300 px-2.5 py-1.5 rounded-lg border border-rose-800/40 transition-colors"
                >
                  "Gasto almuerzo 25 soles"
                </button>
              </div>
            </div>

            {/* Quick manual & Service Order buttons */}
            <div className="w-full mt-4 grid grid-cols-1 gap-2">
              <button
                type="button"
                onClick={onOpenServiceOrderModal}
                className="w-full py-3 px-4 bg-gradient-to-r from-amber-500/20 via-amber-500/15 to-slate-900 hover:from-amber-500/30 border border-amber-500/60 rounded-xl text-amber-300 font-bold text-xs flex items-center justify-between shadow-lg transition-all cursor-pointer group"
              >
                <div className="flex items-center gap-2.5 text-left">
                  <div className="w-8 h-8 rounded-lg bg-amber-500 text-slate-950 flex items-center justify-center font-black shadow">
                    <Mic className="w-4 h-4" />
                  </div>
                  <div>
                    <span className="block text-xs font-bold text-white group-hover:text-amber-200">
                      Nueva Orden de Ingreso (Dejó Equipo)
                    </span>
                    <span className="block text-[10px] text-amber-300/90 font-normal">
                      Laptop, Impresora o PC · Diagnóstico y Enviar PDF al Cliente
                    </span>
                  </div>
                </div>
                <Plus className="w-4 h-4 text-amber-400 shrink-0" />
              </button>

              <button
                type="button"
                onClick={onOpenManualModal}
                className="w-full text-xs font-semibold text-sky-400 hover:text-sky-300 flex items-center justify-center gap-1.5 py-2 px-3 rounded-xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800 transition-colors cursor-pointer"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Registro Manual Rápido (Teclado)</span>
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Bottom status note for workers */}
      <div className="px-4 py-2 border-t border-slate-900 text-center shrink-0">
        <p className="text-[11px] text-slate-400">
          Fecha y hora se asignan automáticamente al momento de registrar.
        </p>
      </div>
    </div>
  );
};
