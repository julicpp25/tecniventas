import React, { useState, useEffect, useRef, useMemo } from 'react';
import {
  User,
  Transaction,
  TransactionCategory,
  PaymentMethod,
  TransactionType,
  Product,
  FundSource,
} from '../types';
import { parseVoiceTranscript, parseLocalVoiceInput } from '../utils/speechParser';
import {
  startResilientSpeechRecognition,
  openDeviceVoiceSettings,
  SpeechController,
} from '../utils/offlineVoice';
import { playMicStartSound, playMicStopSound, playSuccessSound, triggerHaptic } from '../utils/audioFeedback';
import {
  Mic,
  MicOff,
  Check,
  Volume2,
  Sparkles,
  ArrowDownRight,
  ArrowUpRight,
  Edit3,
  RotateCcw,
  Plus,
  Minus,
  Package,
  Search,
  AlertTriangle,
  WifiOff,
} from 'lucide-react';

interface VoiceRecorderProps {
  currentUser: User;
  currency: string;
  products?: Product[];
  canRegisterExpense?: boolean;
  isOnline?: boolean;
  pendingQuickProduct?: Product | null;
  onClearPendingQuickProduct?: () => void;
  onSaveTransaction: (data: Omit<Transaction, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt' | 'sincronizadoSheet'>) => void;
  onOpenManualModal: (defaultType?: TransactionType) => void;
  onOpenServiceOrderModal: () => void;
}

export const VoiceRecorder: React.FC<VoiceRecorderProps> = ({
  currentUser,
  currency,
  products = [],
  canRegisterExpense = true,
  isOnline = true,
  pendingQuickProduct = null,
  onClearPendingQuickProduct,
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
  const [activeVoiceLang, setActiveVoiceLang] = useState<string | null>(null);
  const [showVoiceGuide, setShowVoiceGuide] = useState(false);
  const [isProductPickerOpen, setIsProductPickerOpen] = useState(false);
  const [productSearch, setProductSearch] = useState('');

  // Review & Confirmation Form state
  const [detectedData, setDetectedData] = useState<{
    tipo: TransactionType;
    concepto: string;
    monto: number;
    categoria: TransactionCategory | string;
    metodoPago: PaymentMethod;
    cliente: string;
    productId?: string;
    cantidad?: number;
    unitPrice?: number;
    rawTranscript?: string;
    origenFondos?: FundSource | string;
  } | null>(null);

  const speechCtrlRef = useRef<SpeechController | null>(null);
  const productSearchInputRef = useRef<HTMLInputElement | null>(null);

  // Check SpeechRecognition support once on mount
  useEffect(() => {
    const SpeechRecognition =
      (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;
    setSpeechSupported(Boolean(SpeechRecognition));

    return () => {
      speechCtrlRef.current?.stop();
    };
  }, []);

  // Preload quick product when tapped from ProductsManager
  useEffect(() => {
    if (pendingQuickProduct) {
      selectProductForSale(pendingQuickProduct);
      onClearPendingQuickProduct?.();
    }
  }, [pendingQuickProduct]);

  const filteredProducts = useMemo(() => {
    const q = productSearch.trim().toLowerCase();
    return products
      .filter((p) => p.active !== false)
      .filter(
        (p) =>
          !q ||
          p.name.toLowerCase().includes(q) ||
          (p.code || '').toLowerCase().includes(q) ||
          (p.note || '').toLowerCase().includes(q)
      )
      .slice(0, 20);
  }, [products, productSearch]);

  const selectProductForSale = (p: Product) => {
    triggerHaptic(30);
    setIsProductPickerOpen(false);
    setProductSearch('');
    setMicPermissionError(null);
    setDetectedData({
      tipo: 'ingreso',
      concepto: p.name,
      monto: Number(p.price) || 0,
      categoria: p.category || 'Venta Cómputo',
      metodoPago: 'Efectivo',
      cliente: '',
      productId: p.id,
      cantidad: 1,
      unitPrice: Number(p.price) || 0,
    });
  };

  const startListening = () => {
    setMicPermissionError(null);
    setDetectedData(null);
    setTranscript('');
    setIsProductPickerOpen(false);

    if (!speechSupported) {
      setMicPermissionError('Tu navegador no soporta voz directa. Usa Productos o ingreso manual.');
      setIsProductPickerOpen(true);
      setTimeout(() => productSearchInputRef.current?.focus(), 120);
      return;
    }

    let lastText = '';
    setIsRecording(true);
    playMicStartSound();
    triggerHaptic(50);

    speechCtrlRef.current = startResilientSpeechRecognition({
      continuous: false,
      interimResults: true,
      onStart: (langUsed) => {
        setActiveVoiceLang(langUsed);
        setIsRecording(true);
      },
      onResult: (text) => {
        lastText = text;
        setTranscript(text);
      },
      onError: (_errCode, userMsg, fallbackToManual) => {
        setIsRecording(false);
        playMicStopSound();
        setMicPermissionError(userMsg);
        if (fallbackToManual && products.length > 0) {
          setIsProductPickerOpen(true);
          setTimeout(() => productSearchInputRef.current?.focus(), 150);
        }
      },
      onEnd: () => {
        setIsRecording(false);
        playMicStopSound();
        if (lastText.trim().length > 1) {
          handleProcessTranscript(lastText);
        }
      },
    });
  };

  const stopListening = () => {
    speechCtrlRef.current?.stop();
    setIsRecording(false);
    playMicStopSound();
    if (transcript.trim().length > 1 && !detectedData) {
      handleProcessTranscript(transcript);
    }
  };

  const handleProcessTranscript = async (text: string) => {
    setIsProcessing(true);
    try {
      const parsed = await parseVoiceTranscript(text);
      const tipo: TransactionType =
        parsed.tipo === 'egreso' && !canRegisterExpense ? 'ingreso' : parsed.tipo;
      setDetectedData({
        tipo,
        concepto: parsed.concepto,
        monto: parsed.monto || 0,
        categoria: parsed.categoria,
        metodoPago: parsed.metodoPago,
        cliente: parsed.cliente || '',
        rawTranscript: text,
        cantidad: 1,
      });
      triggerHaptic(40);
    } catch {
      const fallback = parseLocalVoiceInput(text);
      const tipo: TransactionType =
        fallback.tipo === 'egreso' && !canRegisterExpense ? 'ingreso' : fallback.tipo;
      setDetectedData({
        tipo,
        concepto: fallback.concepto,
        monto: fallback.monto || 0,
        categoria: fallback.categoria,
        metodoPago: fallback.metodoPago,
        cliente: fallback.cliente || '',
        rawTranscript: text,
        cantidad: 1,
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
      ...(detectedData.productId ? { productId: detectedData.productId } : {}),
      ...(detectedData.cantidad && detectedData.cantidad > 1 ? { cantidad: detectedData.cantidad } : { cantidad: 1 }),
      ...(detectedData.rawTranscript ? { transcripcionVozRaw: detectedData.rawTranscript.slice(0, 950) } : {}),
      ...(detectedData.origenFondos ? { origenFondos: detectedData.origenFondos } : {}),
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

            {/* Cantidad (when selling a product or qty > 1) */}
            {detectedData.productId && (
              <div className="flex items-center justify-between bg-slate-950 border border-slate-800 rounded-xl px-3 py-2">
                <span className="text-[11px] font-bold text-sky-400">Cantidad</span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const nextQty = Math.max(1, (detectedData.cantidad || 1) - 1);
                      const unit = detectedData.unitPrice ?? detectedData.monto / (detectedData.cantidad || 1);
                      setDetectedData({
                        ...detectedData,
                        cantidad: nextQty,
                        monto: Math.round(unit * nextQty * 100) / 100,
                      });
                    }}
                    className="w-7 h-7 rounded-lg bg-slate-800 text-white flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <span className="text-sm font-black text-white w-6 text-center">
                    {detectedData.cantidad || 1}
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      const nextQty = (detectedData.cantidad || 1) + 1;
                      const unit = detectedData.unitPrice ?? detectedData.monto / (detectedData.cantidad || 1);
                      setDetectedData({
                        ...detectedData,
                        cantidad: nextQty,
                        monto: Math.round(unit * nextQty * 100) / 100,
                      });
                    }}
                    className="w-7 h-7 rounded-lg bg-slate-800 text-emerald-400 flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            )}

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
            {/* Offline voice banner + 1-tap voice settings */}
            {(!isOnline || micPermissionError || !speechSupported) && (
              <div className="mb-3 p-3 bg-amber-950/60 border border-amber-700/70 rounded-xl text-amber-200 text-xs w-full flex flex-col gap-2">
                <div className="flex items-start gap-2">
                  <WifiOff className="w-4 h-4 text-amber-400 shrink-0 mt-0.5" />
                  <div className="min-w-0">
                    <p className="font-bold leading-snug">
                      {micPermissionError ||
                        (!speechSupported
                          ? 'Dictado de voz no disponible en este navegador.'
                          : `Sin internet · Voz offline activa (${activeVoiceLang || 'es-US → es-PE'})`)}
                    </p>
                    {showVoiceGuide && (
                      <p className="text-[10px] text-amber-100/90 mt-1">
                        1 paso: Ajustes → Voz de Google → Reconocimiento sin conexión → descarga Español (EE. UU. o Perú).
                      </p>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => {
                      const opened = openDeviceVoiceSettings();
                      if (!opened) setShowVoiceGuide((v) => !v);
                    }}
                    className="px-2.5 py-1 bg-amber-500/20 hover:bg-amber-500/30 border border-amber-500/60 rounded-lg text-[10px] font-bold text-amber-200 cursor-pointer"
                  >
                    Configurar voz sin internet
                  </button>
                  <button
                    type="button"
                    onClick={() => onOpenManualModal('ingreso')}
                    className="px-2.5 py-1 bg-slate-800 hover:bg-slate-700 rounded-lg text-[10px] font-bold text-white cursor-pointer"
                  >
                    Ingreso manual
                  </button>
                </div>
              </div>
            )}

            {/* Giant Thumb-Friendly Mic Button + Quick Product Picker beside it */}
            <div className="flex items-center justify-center gap-4 my-3 w-full">
              <div className="relative flex items-center justify-center">
                <div className="absolute w-32 h-32 rounded-full bg-sky-500/10 blur-xl pointer-events-none" />
                <button
                  onClick={startListening}
                  className="relative z-10 w-24 h-24 rounded-full bg-gradient-to-tr from-sky-600 via-sky-500 to-cyan-400 text-white flex flex-col items-center justify-center shadow-2xl shadow-sky-950/80 cursor-pointer active:scale-95 transition-all border-4 border-slate-900 ring-2 ring-sky-400/50"
                  aria-label="Iniciar grabación de voz"
                >
                  <Mic className="w-9 h-9 drop-shadow" />
                  <span className="text-[10px] font-bold mt-0.5 tracking-wider uppercase drop-shadow">
                    Hablar
                  </span>
                </button>
              </div>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(25);
                  setIsProductPickerOpen((v) => !v);
                  setTimeout(() => productSearchInputRef.current?.focus(), 100);
                }}
                className={`w-20 h-20 rounded-2xl border flex flex-col items-center justify-center gap-1 font-bold text-[10px] transition-all cursor-pointer ${
                  isProductPickerOpen
                    ? 'bg-emerald-600 text-white border-emerald-400 shadow-lg'
                    : 'bg-slate-900 hover:bg-slate-800 text-sky-300 border-slate-700'
                }`}
              >
                <Package className="w-6 h-6" />
                <span>Productos</span>
              </button>
            </div>

            {/* Flujo 2: Inline Quick Product Picker / Search */}
            {isProductPickerOpen && (
              <div className="w-full mb-3 bg-slate-900 border border-emerald-700/60 rounded-2xl p-3 flex flex-col gap-2">
                <div className="relative">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-2.5" />
                  <input
                    ref={productSearchInputRef}
                    type="text"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder="Buscar producto o código/QR..."
                    className="w-full bg-slate-950 text-white text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div className="max-h-40 overflow-y-auto flex flex-col gap-1">
                  {filteredProducts.length === 0 ? (
                    <p className="text-[11px] text-slate-500 text-center py-2">
                      No hay productos aún. Créalos en la pestaña Productos.
                    </p>
                  ) : (
                    filteredProducts.map((p) => {
                      const isLow = p.controlarStock && p.stock <= p.stockMinimo;
                      return (
                        <button
                          key={p.id}
                          type="button"
                          onClick={() => selectProductForSale(p)}
                          className="w-full text-left bg-slate-950 hover:bg-emerald-950/50 border border-slate-800 rounded-xl px-2.5 py-2 flex items-center justify-between gap-2 cursor-pointer"
                        >
                          <div className="min-w-0">
                            <span className="text-xs font-bold text-white truncate block">
                              {p.name}
                            </span>
                            {p.controlarStock && (
                              <span
                                className={`text-[10px] flex items-center gap-0.5 ${
                                  isLow ? 'text-amber-400 font-bold' : 'text-slate-400'
                                }`}
                              >
                                {isLow && <AlertTriangle className="w-2.5 h-2.5" />}
                                Stock: {p.stock}
                              </span>
                            )}
                          </div>
                          <span className="text-xs font-black text-emerald-400 shrink-0">
                            {currency} {p.price.toFixed(2)}
                          </span>
                        </button>
                      );
                    })
                  )}
                </div>
              </div>
            )}

            {/* Spoken prompt & guide */}
            <div className="text-center px-3">
              <h2 className="text-base font-bold text-white tracking-tight">
                Caja Rápida por Voz o Productos
              </h2>
              <p className="text-[11px] text-slate-400 mt-0.5 max-w-[290px] mx-auto">
                Habla para cobrar al instante o elige un producto con precio editable.
              </p>
            </div>

            {/* Primary Actions: Order, Expense (Red/Orange), Manual */}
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
                      Nueva Orden de Ingreso (Voz Express)
                    </span>
                    <span className="block text-[10px] text-amber-300/90 font-normal">
                      Diagnóstico rápido · WhatsApp y PDF al cliente
                    </span>
                  </div>
                </div>
                <Plus className="w-4 h-4 text-amber-400 shrink-0" />
              </button>

              <div className="grid grid-cols-2 gap-2">
                {canRegisterExpense && (
                  <button
                    type="button"
                    onClick={() => onOpenManualModal('egreso')}
                    className="py-2.5 px-3 bg-gradient-to-r from-rose-950/90 to-orange-950/70 hover:from-rose-900 border border-rose-600/70 rounded-xl text-rose-200 font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <ArrowUpRight className="w-4 h-4 text-orange-400" />
                    <span>Registrar egreso</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={() => onOpenManualModal('ingreso')}
                  className={`${
                    canRegisterExpense ? '' : 'col-span-2'
                  } text-xs font-semibold text-sky-400 hover:text-sky-300 flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-slate-900/70 hover:bg-slate-900 border border-slate-800 transition-colors cursor-pointer`}
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Manual rápido</span>
                </button>
              </div>
            </div>

            {/* Example speech suggestions */}
            <div className="w-full mt-3 bg-slate-900/70 border border-slate-800 rounded-xl p-2.5">
              <div className="flex items-center justify-between mb-1.5">
                <span className="text-[10px] font-bold text-slate-400 tracking-wider uppercase flex items-center gap-1">
                  <Sparkles className="w-3 h-3 text-sky-400" />
                  Ejemplos rápidos:
                </span>
              </div>
              <div className="flex flex-wrap gap-1.5">
                <button
                  type="button"
                  onClick={() => handleQuickPhrase('Cobré 80 soles mantenimiento y cambio de pasta térmica laptop HP')}
                  className="text-left text-[10px] bg-slate-800/90 hover:bg-slate-800 text-slate-300 px-2 py-1 rounded-lg border border-slate-700/60 cursor-pointer"
                >
                  "Mantenimiento 80 soles"
                </button>
                <button
                  type="button"
                  onClick={() => handleQuickPhrase('Venta de SSD 480GB 150 soles con Yape')}
                  className="text-left text-[10px] bg-slate-800/90 hover:bg-slate-800 text-slate-300 px-2 py-1 rounded-lg border border-slate-700/60 cursor-pointer"
                >
                  "Venta SSD 150 Yape"
                </button>
                {canRegisterExpense && (
                  <button
                    type="button"
                    onClick={() => handleQuickPhrase('Compra de repuestos 200 soles')}
                    className="text-left text-[10px] bg-rose-950/60 hover:bg-rose-900/70 text-rose-300 px-2 py-1 rounded-lg border border-rose-800/50 cursor-pointer"
                  >
                    "Compra 200 soles"
                  </button>
                )}
              </div>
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
