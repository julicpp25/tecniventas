import React, { useState, useRef, useMemo } from 'react';
import {
  User,
  Transaction,
  ServiceOrder,
  DeviceType,
  StoreLocal,
} from '../types';
import {
  downloadServiceOrderPDF,
  shareServiceOrderPDF,
  buildServiceOrderWhatsAppUrl,
  MANDATORY_LEGAL_TEXT,
} from '../utils/orderPdfGenerator';
import { getRubroPreset, resolveLegalClause } from '../utils/rubroPresets';
import { startResilientSpeechRecognition, SpeechController } from '../utils/offlineVoice';
import {
  playMicStartSound,
  playMicStopSound,
  playSuccessSound,
  triggerHaptic,
} from '../utils/audioFeedback';
import {
  Mic,
  Square,
  Laptop,
  Printer,
  Cpu,
  Monitor,
  Smartphone,
  Tv,
  UserCheck,
  Phone,
  Wrench,
  FileText,
  Share2,
  MessageCircle,
  CheckCircle2,
  X,
  Plus,
  Sparkles,
  Edit2,
} from 'lucide-react';

interface ServiceOrderModalProps {
  isOpen: boolean;
  onClose: () => void;
  currentUser: User;
  currency: string;
  storeName?: string;
  activeLocal?: StoreLocal;
  customOrderText?: string;
  onUpdateCustomOrderText?: (newText: string) => Promise<void>;
  allTransactions: Transaction[];
  allOrders: ServiceOrder[];
  onSaveOrder: (
    data: Omit<ServiceOrder, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt'>
  ) => Promise<ServiceOrder>;
  onUpdateOrder?: (order: ServiceOrder) => Promise<void>;
}

const DEVICE_TYPES: { type: DeviceType; label: string; icon: React.ReactNode }[] = [
  { type: 'Laptop', label: 'Laptop', icon: <Laptop className="w-4 h-4" /> },
  { type: 'Impresora', label: 'Impresora', icon: <Printer className="w-4 h-4" /> },
  { type: 'PC / CPU', label: 'PC / CPU', icon: <Cpu className="w-4 h-4" /> },
  { type: 'Celular / Tablet', label: 'Celular', icon: <Smartphone className="w-4 h-4" /> },
  { type: 'TV / Electro', label: 'TV / Audio', icon: <Tv className="w-4 h-4" /> },
  { type: 'Monitor / Otro', label: 'Otro', icon: <Monitor className="w-4 h-4" /> },
];

const QUICK_ACCESSORIES = [
  'Con cargador',
  'Sin cargador',
  'Con cable poder',
  'Con bolso/funda',
  'Solo equipo',
];

export const ServiceOrderModal: React.FC<ServiceOrderModalProps> = ({
  isOpen,
  onClose,
  currentUser,
  currency,
  storeName = 'TecniControl 360',
  activeLocal,
  customOrderText,
  onUpdateCustomOrderText,
  allTransactions,
  allOrders,
  onSaveOrder,
  onUpdateOrder,
}) => {
  const preset = useMemo(() => getRubroPreset(activeLocal?.rubroPreset), [activeLocal?.rubroPreset]);
  const resolvedClauseInfo = useMemo(
    () =>
      resolveLegalClause({
        ...activeLocal,
        name: activeLocal?.name || storeName,
        customOrderText: customOrderText ?? activeLocal?.customOrderText,
      }),
    [activeLocal, storeName, customOrderText]
  );

  const [tipoEquipo, setTipoEquipo] = useState<DeviceType>(preset.deviceTypes[0] || 'Laptop');
  const [equipoModelo, setEquipoModelo] = useState('');
  const [accesorios, setAccesorios] = useState(preset.quickAccessories[0] || 'Con cargador');
  const [diagnostico, setDiagnostico] = useState('');
  const [cliente, setCliente] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [costoEstimado, setCostoEstimado] = useState('');
  const [adelanto, setAdelanto] = useState('');
  const [claveObservacion, setClaveObservacion] = useState('');
  const [camposDinamicos, setCamposDinamicos] = useState<Record<string, string>>({});
  const [transcripcionVozRaw, setTranscripcionVozRaw] = useState('');

  // Editable custom order legal/terms text state
  const activeOrderFooterText = resolvedClauseInfo.text || MANDATORY_LEGAL_TEXT;
  const [isEditingOrderText, setIsEditingOrderText] = useState(false);
  const [orderTextDraft, setOrderTextDraft] = useState(activeOrderFooterText);
  const [savingOrderText, setSavingOrderText] = useState(false);

  // Voice recording state for quick intake dictation (offline-resilient)
  const [isListening, setIsListening] = useState(false);
  const [voiceHint, setVoiceHint] = useState<string | null>(null);
  const speechCtrlRef = useRef<SpeechController | null>(null);

  // Saved order receipt view inside modal (or editing an already-created order)
  const [createdOrder, setCreatedOrder] = useState<ServiceOrder | null>(null);
  const [isEditingCreated, setIsEditingCreated] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Known customers from both transactions and previous service orders
  const knownCustomers = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; device: string }>();

    for (const o of allOrders) {
      const name = (o.cliente || '').trim();
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), {
          name,
          phone: o.clienteTelefono || '',
          device: o.equipoModelo || '',
        });
      }
    }
    for (const t of allTransactions) {
      const name = (t.cliente || '').trim();
      if (name && !map.has(name.toLowerCase())) {
        map.set(name.toLowerCase(), {
          name,
          phone: t.clienteTelefono || '',
          device: t.equipoDetalle || '',
        });
      }
    }
    return Array.from(map.values());
  }, [allTransactions, allOrders]);

  const matchingCustomers = useMemo(() => {
    const q = cliente.trim().toLowerCase();
    if (!q || q.length < 1) return knownCustomers.slice(0, 4);
    return knownCustomers
      .filter(
        (c) =>
          (c.name.toLowerCase().includes(q) || c.phone.includes(q)) &&
          c.name.toLowerCase() !== q
      )
      .slice(0, 4);
  }, [cliente, knownCustomers]);

  const [showCustomerDropdown, setShowCustomerDropdown] = useState(false);

  if (!isOpen) return null;

  // Smart voice parser for Service Order dictation
  const parseVoiceOrderText = (text: string) => {
    const lower = text.toLowerCase();

    if (
      lower.includes('impresora') ||
      lower.includes('epson') ||
      lower.includes('canon') ||
      lower.includes('brother')
    ) {
      setTipoEquipo('Impresora');
    } else if (
      lower.includes('celular') ||
      lower.includes('iphone') ||
      lower.includes('samsung') ||
      lower.includes('xiaomi') ||
      lower.includes('motorola') ||
      lower.includes('tablet')
    ) {
      setTipoEquipo('Celular / Tablet');
    } else if (
      lower.includes('televisor') ||
      lower.includes('tv') ||
      lower.includes('smart tv') ||
      lower.includes('lg') ||
      lower.includes('sony')
    ) {
      setTipoEquipo('TV / Electro');
    } else if (lower.includes('pc') || lower.includes('cpu') || lower.includes('computadora')) {
      setTipoEquipo('PC / CPU');
    } else if (lower.includes('monitor') || lower.includes('pantalla')) {
      setTipoEquipo('Monitor / Otro');
    } else if (
      lower.includes('laptop') ||
      lower.includes('portátil') ||
      lower.includes('notebook')
    ) {
      setTipoEquipo('Laptop');
    }

    if (lower.includes('sin cargador')) {
      setAccesorios('Sin cargador');
    } else if (lower.includes('con cargador') || lower.includes('cargador')) {
      setAccesorios('Con cargador');
    } else if (lower.includes('cable')) {
      setAccesorios('Con cable poder');
    }

    const phoneMatch = text.match(/\b(9\d{8}|\d{3}\s?\d{3}\s?\d{3})\b/);
    if (phoneMatch) {
      setClienteTelefono(phoneMatch[0].replace(/\s+/g, ''));
    }

    const clientMatch = text.match(/cliente\s+([a-záéíóúñ]+(?:\s+[a-záéíóúñ]+)?)/i);
    if (clientMatch && clientMatch[1]) {
      const detectedName = clientMatch[1].trim();
      setCliente(detectedName);
      const existing = knownCustomers.find(
        (c) => c.name.toLowerCase() === detectedName.toLowerCase()
      );
      if (existing && existing.phone && !phoneMatch) {
        setClienteTelefono(existing.phone);
      }
    }

    if (!equipoModelo) {
      const modelMatch = text.match(
        /(?:laptop|impresora|pc|cpu|equipo)\s+([a-z0-9\s\-]+?)(?:,|que|no|falla|para|con|sin|cliente|$)/i
      );
      if (modelMatch && modelMatch[1]) {
        setEquipoModelo(modelMatch[1].trim());
      }
    }

    setDiagnostico((prev) => (prev ? `${prev}. ${text}` : text));
  };

  const toggleVoiceDictation = () => {
    if (isListening) {
      speechCtrlRef.current?.stop();
      setIsListening(false);
      playMicStopSound();
      return;
    }

    speechCtrlRef.current = startResilientSpeechRecognition({
      onStart: (langUsed) => {
        setIsListening(true);
        setVoiceHint(`Escuchando (${langUsed})... Dicta ítem, falla, precio o celular`);
        playMicStartSound();
        triggerHaptic(50);
      },
      onResult: (transcript) => {
        setVoiceHint(`Dictado: "${transcript}"`);
        setTranscripcionVozRaw((prev) => (prev ? `${prev} | ${transcript}` : transcript));
        const priceMatch = transcript.match(/(?:costo|precio|presupuesto|aprox|son|soles|s\/\.?)\s*(\d+(?:[.,]\d{1,2})?)/i);
        if (priceMatch && priceMatch[1] && !costoEstimado) {
          setCostoEstimado(priceMatch[1].replace(',', '.'));
        }
        parseVoiceOrderText(transcript);
      },
      onError: (_code, msg) => {
        setIsListening(false);
        setVoiceHint(msg);
      },
      onEnd: () => {
        setIsListening(false);
      },
    });
  };

  const handleResetAndClose = () => {
    setCreatedOrder(null);
    setIsEditingCreated(false);
    setEquipoModelo('');
    setDiagnostico('');
    setCliente('');
    setClienteTelefono('');
    setCostoEstimado('');
    setAdelanto('');
    setClaveObservacion('');
    setCamposDinamicos({});
    setTranscripcionVozRaw('');
    setErrorMsg(null);
    setFeedbackMsg(null);
    setVoiceHint(null);
    onClose();
  };

  const handleStartEditCreatedOrder = () => {
    if (!createdOrder) return;
    setCliente(createdOrder.cliente);
    setClienteTelefono(createdOrder.clienteTelefono || '');
    setTipoEquipo(createdOrder.tipoEquipo);
    setEquipoModelo(createdOrder.equipoModelo);
    setAccesorios(createdOrder.accesorios);
    setDiagnostico(createdOrder.diagnostico);
    setCostoEstimado(createdOrder.costoEstimado ? String(createdOrder.costoEstimado) : '');
    setAdelanto(createdOrder.adelanto ? String(createdOrder.adelanto) : '');
    setClaveObservacion(createdOrder.claveObservacion || '');
    setCamposDinamicos(createdOrder.camposDinamicos || {});
    setTranscripcionVozRaw(createdOrder.transcripcionVozRaw || '');
    setIsEditingCreated(true);
    setFeedbackMsg(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cliente.trim()) {
      setErrorMsg('Ingresa o selecciona el nombre del cliente');
      triggerHaptic(60);
      return;
    }
    if (!diagnostico.trim() && !equipoModelo.trim()) {
      setErrorMsg('Indica el modelo del equipo o la falla/diagnóstico');
      triggerHaptic(60);
      return;
    }

    setErrorMsg(null);
    playSuccessSound();
    triggerHaptic(70);

    // Clean non-empty dynamic fields
    const cleanDynamic: Record<string, string> = {};
    Object.entries(camposDinamicos).forEach(([k, v]) => {
      if (v && v.trim()) cleanDynamic[k] = v.trim();
    });

    // If editing the just-created order (e.g., customer corrected their phone number or name)
    if (createdOrder && isEditingCreated) {
      const updatedOrder: ServiceOrder = {
        ...createdOrder,
        cliente: cliente.trim(),
        clienteTelefono: clienteTelefono.trim(),
        tipoEquipo,
        equipoModelo: equipoModelo.trim() || tipoEquipo,
        accesorios: accesorios.trim() || 'Sin accesorios',
        diagnostico: diagnostico.trim() || 'Revisión y diagnóstico en taller',
        costoEstimado: parseFloat(costoEstimado) || 0,
        adelanto: parseFloat(adelanto) || 0,
        rubroPreset: createdOrder.rubroPreset || preset.id,
        ...(Object.keys(cleanDynamic).length > 0 ? { camposDinamicos: cleanDynamic } : {}),
        ...(claveObservacion.trim() ? { claveObservacion: claveObservacion.trim() } : {}),
        ...(transcripcionVozRaw.trim() ? { transcripcionVozRaw: transcripcionVozRaw.trim() } : {}),
      };
      if (onUpdateOrder) {
        await onUpdateOrder(updatedOrder);
      }
      setCreatedOrder(updatedOrder);
      setIsEditingCreated(false);
      setFeedbackMsg('¡Datos corregidos y actualizados en el PDF!');
      return;
    }

    const saved = await onSaveOrder({
      cliente: cliente.trim(),
      clienteTelefono: clienteTelefono.trim(),
      tipoEquipo,
      equipoModelo: equipoModelo.trim() || tipoEquipo,
      accesorios: accesorios.trim() || 'Sin accesorios',
      diagnostico: diagnostico.trim() || 'Revisión y diagnóstico en taller',
      costoEstimado: parseFloat(costoEstimado) || 0,
      adelanto: parseFloat(adelanto) || 0,
      estado: 'recibido',
      tecnicoId: currentUser.id,
      tecnicoNombre: currentUser.name,
      rubroPreset: preset.id,
      ...(Object.keys(cleanDynamic).length > 0 ? { camposDinamicos: cleanDynamic } : {}),
      ...(claveObservacion.trim() ? { claveObservacion: claveObservacion.trim() } : {}),
      ...(transcripcionVozRaw.trim() ? { transcripcionVozRaw: transcripcionVozRaw.trim().slice(0, 1400) } : {}),
      diasAbandonoSnapshot: resolvedClauseInfo.diasAbandono,
      clausulaAbandonoSnapshot: resolvedClauseInfo.text.slice(0, 1150),
    });

    setCreatedOrder(saved);
  };

  // STEP 2: Success screen with PDF download/share, direct WhatsApp link, and Edit button
  if (createdOrder && !isEditingCreated) {
    const waUrl = buildServiceOrderWhatsAppUrl(
      createdOrder,
      currency,
      storeName,
      activeOrderFooterText,
      activeLocal
    );

    return (
      <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto animate-in fade-in duration-150">
        <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 max-w-sm w-full shadow-2xl my-auto flex flex-col gap-3">
          <div className="flex items-center justify-between border-b border-slate-800 pb-3">
            <div className="flex items-center gap-2.5">
              <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-emerald-700/80 flex items-center justify-center text-emerald-400">
                <CheckCircle2 className="w-6 h-6" />
              </div>
              <div>
                <h3 className="text-sm font-bold text-white">
                  ¡Orden {createdOrder.code} Lista!
                </h3>
                <p className="text-[11px] text-emerald-400 font-semibold">
                  Guardada en {storeName}
                </p>
              </div>
            </div>
            <button
              onClick={handleResetAndClose}
              className="p-1 text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-5 h-5" />
            </button>
          </div>

          {feedbackMsg && (
            <div className="bg-emerald-950/90 border border-emerald-700 text-emerald-300 text-xs py-2 px-3 rounded-xl text-center font-bold">
              {feedbackMsg}
            </div>
          )}

          {/* Order Summary Card with inline Edit button */}
          <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3.5 text-xs flex flex-col gap-1.5">
            <div className="flex items-center justify-between text-[11px] text-slate-400">
              <span className="font-mono font-bold text-sky-400">{createdOrder.code}</span>
              <button
                type="button"
                onClick={handleStartEditCreatedOrder}
                className="flex items-center gap-1 px-2 py-0.5 bg-amber-500/20 hover:bg-amber-500/30 text-amber-300 border border-amber-500/40 rounded-lg font-bold text-[11px] transition-colors cursor-pointer"
              >
                <Edit2 className="w-3 h-3" />
                <span>Editar Datos / Celular</span>
              </button>
            </div>
            <p className="text-slate-200 font-bold">
              👤 Cliente: <span className="text-white">{createdOrder.cliente}</span>
              {createdOrder.clienteTelefono ? (
                <span className="text-emerald-400"> ({createdOrder.clienteTelefono})</span>
              ) : (
                <span className="text-rose-400 text-[11px]"> (Sin celular)</span>
              )}
            </p>
            <p className="text-sky-300 font-semibold">
              💻 Equipo: {createdOrder.tipoEquipo} - {createdOrder.equipoModelo}
            </p>
            <p className="text-slate-400 text-[11px]">
              🔌 Accesorios: {createdOrder.accesorios}
            </p>
            <p className="text-slate-200 bg-slate-900/90 p-2 rounded-xl border border-slate-800 mt-1">
              🔍 <strong>Diagnóstico / Falla:</strong> {createdOrder.diagnostico}
            </p>
            {(createdOrder.costoEstimado > 0 || createdOrder.adelanto > 0) && (
              <div className="flex items-center justify-between pt-1.5 border-t border-slate-800 text-[11px]">
                <span>
                  Presupuesto: <strong>{currency} {createdOrder.costoEstimado.toFixed(2)}</strong>
                </span>
                <span>
                  Adelanto: <strong>{currency} {createdOrder.adelanto.toFixed(2)}</strong>
                </span>
              </div>
            )}
          </div>

          {/* Preview of Customizable Legal/Footer Text included in PDF */}
          <div className="bg-rose-950/30 border border-rose-800/60 rounded-xl p-2.5 text-[10px] text-rose-200/90 leading-snug">
            <div className="flex items-center justify-between mb-1">
              <strong className="text-rose-300">Texto de la orden (PDF / WhatsApp):</strong>
              {onUpdateCustomOrderText && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderTextDraft(activeOrderFooterText);
                    setIsEditingOrderText(!isEditingOrderText);
                  }}
                  className="text-sky-400 hover:text-sky-300 font-bold flex items-center gap-0.5 cursor-pointer"
                >
                  <Edit2 className="w-2.5 h-2.5" />
                  <span>Personalizar</span>
                </button>
              )}
            </div>
            {isEditingOrderText && onUpdateCustomOrderText ? (
              <div className="flex flex-col gap-1.5 mt-1">
                <textarea
                  rows={3}
                  maxLength={950}
                  value={orderTextDraft}
                  onChange={(e) => setOrderTextDraft(e.target.value)}
                  className="w-full bg-slate-950 text-white text-[11px] p-2 rounded-lg border border-slate-700 focus:outline-none focus:border-sky-500"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderTextDraft(MANDATORY_LEGAL_TEXT)}
                    className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Restaurar original
                  </button>
                  <button
                    type="button"
                    disabled={savingOrderText}
                    onClick={async () => {
                      setSavingOrderText(true);
                      await onUpdateCustomOrderText(
                        orderTextDraft.trim() || MANDATORY_LEGAL_TEXT
                      );
                      setSavingOrderText(false);
                      setIsEditingOrderText(false);
                      setFeedbackMsg('¡Texto personalizado guardado para tus órdenes!');
                    }}
                    className="px-2.5 py-1 bg-sky-600 hover:bg-sky-500 text-white font-bold rounded-lg text-[10px] cursor-pointer"
                  >
                    {savingOrderText ? 'Guardando...' : 'Guardar Texto'}
                  </button>
                </div>
              </div>
            ) : (
              <span>{activeOrderFooterText}</span>
            )}
          </div>

          {/* Primary Actions: Unblocked Direct WhatsApp + Automatic PDF Download */}
          <div className="flex flex-col gap-2 mt-1">
            <a
              href={waUrl}
              target="_blank"
              rel="noopener noreferrer"
              onClick={() => {
                triggerHaptic(50);
                downloadServiceOrderPDF(
                  createdOrder,
                  currency,
                  storeName,
                  activeOrderFooterText,
                  activeLocal
                );
                setFeedbackMsg(
                  '¡PDF generado y WhatsApp abierto! Adjunta el PDF en el chat.'
                );
              }}
              className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg shadow-emerald-950/60 transition-colors cursor-pointer no-underline"
            >
              <MessageCircle className="w-4 h-4" />
              <span>Enviar por WhatsApp + Descargar PDF</span>
            </a>

            <div className="grid grid-cols-2 gap-2">
              <button
                type="button"
                onClick={async () => {
                  triggerHaptic(40);
                  const res = await shareServiceOrderPDF(
                    createdOrder,
                    currency,
                    storeName,
                    activeOrderFooterText,
                    activeLocal
                  );
                  if (res === 'downloaded_and_whatsapp') {
                    setFeedbackMsg('PDF descargado y WhatsApp abierto.');
                  }
                }}
                className="py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
              >
                <Share2 className="w-3.5 h-3.5" />
                <span>Compartir PDF</span>
              </button>

              <button
                type="button"
                onClick={() => {
                  triggerHaptic(40);
                  downloadServiceOrderPDF(
                    createdOrder,
                    currency,
                    storeName,
                    activeOrderFooterText,
                    activeLocal
                  );
                  setFeedbackMsg('¡Archivo PDF generado en tu dispositivo!');
                }}
                className="py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 border border-slate-700 transition-colors cursor-pointer"
              >
                <FileText className="w-3.5 h-3.5 text-sky-400" />
                <span>Solo Bajar PDF</span>
              </button>
            </div>

            <button
              type="button"
              onClick={handleResetAndClose}
              className="w-full py-2 text-xs text-slate-400 hover:text-white font-semibold mt-1 cursor-pointer"
            >
              Cerrar y Volver
            </button>
          </div>
        </div>
      </div>
    );
  }

  // STEP 1: Creation or Edit Form (Voice + Quick Select)
  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-3">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-4 sm:p-5 shadow-2xl max-h-[93vh] overflow-y-auto animate-in slide-in-from-bottom duration-200">
        {/* Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <div>
            <h3 className="text-base font-bold text-white flex items-center gap-1.5">
              <Wrench className="w-4 h-4 text-amber-400" />
              <span>
                {isEditingCreated && createdOrder
                  ? `Editar Orden ${createdOrder.code}`
                  : 'Nueva Orden de Ingreso (Taller)'}
              </span>
            </h3>
            <p className="text-[11px] text-slate-400">
              {isEditingCreated
                ? 'Corrige el celular, nombre del cliente o detalles del equipo'
                : 'Recepción de Laptop, Impresora o PC con orden PDF'}
            </p>
          </div>
          <button
            onClick={() => {
              if (isEditingCreated) {
                setIsEditingCreated(false);
              } else {
                handleResetAndClose();
              }
            }}
            className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Voice Dictation Bar */}
        <div className="mt-3 bg-slate-950 border border-slate-800 rounded-2xl p-3 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <span className="text-xs font-bold text-amber-300 flex items-center gap-1">
              <Sparkles className="w-3.5 h-3.5" />
              <span>Dictar Orden por Voz</span>
            </span>
            <p className="text-[11px] text-slate-400 truncate mt-0.5">
              {voiceHint || 'Ej: "Dejó laptop HP no enciende con cargador cliente Juan"'}
            </p>
          </div>
          <button
            type="button"
            onClick={toggleVoiceDictation}
            className={`px-3.5 py-2.5 rounded-xl font-bold text-xs flex items-center gap-1.5 shrink-0 shadow-md transition-all cursor-pointer ${
              isListening
                ? 'bg-rose-600 text-white animate-pulse'
                : 'bg-amber-500 hover:bg-amber-400 text-slate-950'
            }`}
          >
            {isListening ? (
              <>
                <Square className="w-3.5 h-3.5 fill-current" />
                <span>Parar</span>
              </>
            ) : (
              <>
                <Mic className="w-4 h-4" />
                <span>Dictar</span>
              </>
            )}
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-3.5 flex flex-col gap-3">
          {/* 1. Customer Selection or New Customer */}
          <div className="bg-slate-950/70 border border-slate-800/90 rounded-2xl p-3 flex flex-col gap-2">
            <label className="text-[11px] font-bold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
              <UserCheck className="w-3.5 h-3.5" />
              <span>1. Seleccionar o Agregar Cliente</span>
            </label>

            <div className="relative">
              <input
                type="text"
                required
                value={cliente}
                onFocus={() => setShowCustomerDropdown(true)}
                onBlur={() => setTimeout(() => setShowCustomerDropdown(false), 180)}
                onChange={(e) => {
                  setCliente(e.target.value);
                  setShowCustomerDropdown(true);
                }}
                placeholder="Nombre del cliente (escribe o selecciona)"
                className="w-full bg-slate-900 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
              />

              {showCustomerDropdown && matchingCustomers.length > 0 && (
                <div className="absolute left-0 right-0 top-full mt-1 z-20 bg-slate-900 border border-slate-700 rounded-xl overflow-hidden shadow-2xl">
                  <div className="px-2.5 py-1 bg-slate-950 text-[10px] font-bold text-slate-400 uppercase">
                    Clientes Registrados (Toca para autocompletar)
                  </div>
                  {matchingCustomers.map((c) => (
                    <button
                      key={c.name}
                      type="button"
                      onMouseDown={() => {
                        setCliente(c.name);
                        if (c.phone) setClienteTelefono(c.phone);
                        if (c.device && !equipoModelo) setEquipoModelo(c.device);
                        setShowCustomerDropdown(false);
                      }}
                      className="w-full text-left px-3 py-2 text-xs text-slate-200 hover:bg-sky-950/90 flex items-center justify-between border-b border-slate-800 last:border-0 cursor-pointer"
                    >
                      <span className="font-bold text-sky-300">{c.name}</span>
                      <span className="text-[10px] text-emerald-400">{c.phone || c.device}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="tel"
                value={clienteTelefono}
                onChange={(e) => setClienteTelefono(e.target.value)}
                placeholder="Celular / WhatsApp del cliente (ej: 987654321)"
                className="w-full bg-slate-900 text-white text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
              />
            </div>
          </div>

          {/* 2. Equipment Type & Model */}
          <div className="bg-slate-950/70 border border-slate-800/90 rounded-2xl p-3 flex flex-col gap-2.5">
            <label className="text-[11px] font-bold text-amber-400 uppercase tracking-wider block">
              2. Equipo que Deja en Taller
            </label>

            <div className="grid grid-cols-3 gap-1.5">
              {(preset.id === 'computo' ? DEVICE_TYPES : preset.deviceTypes.map((dt) => ({ type: dt, label: dt.split(' / ')[0], icon: <Wrench className="w-3.5 h-3.5" /> }))).map((dt) => (
                <button
                  key={dt.type}
                  type="button"
                  onClick={() => {
                    setTipoEquipo(dt.type);
                    triggerHaptic(20);
                  }}
                  className={`py-2 px-1.5 rounded-xl text-[11px] font-bold border flex flex-col items-center justify-center gap-1 transition-all cursor-pointer ${
                    tipoEquipo === dt.type
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                      : 'bg-slate-900 text-slate-400 border-slate-800 hover:text-slate-200'
                  }`}
                >
                  {dt.icon}
                  <span className="truncate max-w-full">{dt.label}</span>
                </button>
              ))}
            </div>

            <input
              type="text"
              value={equipoModelo}
              onChange={(e) => setEquipoModelo(e.target.value)}
              placeholder={`${preset.itemLabel} — marca, modelo o referencia`}
              className="w-full bg-slate-900 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
            />

            {/* Dynamic Fields per Industry Preset */}
            {preset.dynamicFields.length > 0 && (
              <div className="grid grid-cols-2 gap-1.5 pt-0.5">
                {preset.dynamicFields.map((field) => (
                  <div key={field.key}>
                    <label className="text-[9px] font-bold text-slate-400 uppercase block mb-0.5 truncate">
                      {field.label}
                    </label>
                    <input
                      type="text"
                      value={camposDinamicos[field.key] || ''}
                      onChange={(e) =>
                        setCamposDinamicos((prev) => ({
                          ...prev,
                          [field.key]: e.target.value,
                        }))
                      }
                      placeholder={field.placeholder}
                      className="w-full bg-slate-900 text-slate-200 text-[11px] px-2.5 py-1.5 rounded-lg border border-slate-800 focus:outline-none focus:border-sky-500"
                    />
                  </div>
                ))}
              </div>
            )}

            {/* Quick Accessories Chips */}
            <div>
              <span className="text-[10px] font-bold text-slate-400 block mb-1">
                Accesorios que deja:
              </span>
              <div className="flex flex-wrap gap-1.5 mb-1.5">
                {(preset.id === 'computo' ? QUICK_ACCESSORIES : preset.quickAccessories).map((acc) => (
                  <button
                    key={acc}
                    type="button"
                    onClick={() => setAccesorios(acc)}
                    className={`text-[10px] px-2 py-1 rounded-lg border font-semibold transition-colors cursor-pointer ${
                      accesorios === acc
                        ? 'bg-sky-600 text-white border-sky-500'
                        : 'bg-slate-900 text-slate-400 border-slate-800'
                    }`}
                  >
                    {acc}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={accesorios}
                onChange={(e) => setAccesorios(e.target.value)}
                placeholder="Detalle de accesorios"
                className="w-full bg-slate-900 text-slate-200 text-xs px-3 py-1.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
              />
            </div>
          </div>

          {/* 3. Diagnosis & Estimated Cost */}
          <div className="bg-slate-950/70 border border-slate-800/90 rounded-2xl p-3 flex flex-col gap-2">
            <label className="text-[11px] font-bold text-emerald-400 uppercase tracking-wider block">
              3. Diagnóstico / Primera Revisión
            </label>

            <textarea
              rows={2}
              required
              value={diagnostico}
              onChange={(e) => setDiagnostico(e.target.value)}
              placeholder="Dicta o escribe la falla reportada y estado inicial..."
              className="w-full bg-slate-900 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium resize-none"
            />

            <input
              type="text"
              maxLength={300}
              value={claveObservacion}
              onChange={(e) => setClaveObservacion(e.target.value)}
              placeholder="Clave / PIN / Patrón u observación crítica (opcional)"
              className="w-full bg-slate-900 text-amber-200 text-[11px] px-3 py-1.5 rounded-xl border border-amber-900/60 focus:outline-none focus:border-amber-500"
            />

            <div className="grid grid-cols-2 gap-2 pt-1">
              <div>
                <label className="text-[10px] font-semibold text-slate-400 block mb-1">
                  Presupuesto Estimado ({currency})
                </label>
                <input
                  type="number"
                  step="any"
                  value={costoEstimado}
                  onChange={(e) => setCostoEstimado(e.target.value)}
                  placeholder="0.00 (Opcional)"
                  className="w-full bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-semibold text-slate-400 block mb-1">
                  Adelanto dejado ({currency})
                </label>
                <input
                  type="number"
                  step="any"
                  value={adelanto}
                  onChange={(e) => setAdelanto(e.target.value)}
                  placeholder="0.00 (Opcional)"
                  className="w-full bg-slate-900 text-white text-xs font-bold px-3 py-1.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>
          </div>

          {/* 4. Customizable Footer Text on Order PDF */}
          <div className="bg-slate-950/70 border border-slate-800/90 rounded-2xl p-3 flex flex-col gap-1.5">
            <div className="flex items-center justify-between">
              <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">
                Texto al pie de la Orden PDF
              </span>
              {onUpdateCustomOrderText && (
                <button
                  type="button"
                  onClick={() => {
                    setOrderTextDraft(activeOrderFooterText);
                    setIsEditingOrderText(!isEditingOrderText);
                  }}
                  className="text-[10px] font-bold text-sky-400 hover:text-sky-300 flex items-center gap-1 cursor-pointer"
                >
                  <Edit2 className="w-3 h-3" />
                  <span>{isEditingOrderText ? 'Cerrar' : 'Personalizar'}</span>
                </button>
              )}
            </div>
            {isEditingOrderText && onUpdateCustomOrderText ? (
              <div className="flex flex-col gap-1.5">
                <textarea
                  rows={3}
                  maxLength={950}
                  value={orderTextDraft}
                  onChange={(e) => setOrderTextDraft(e.target.value)}
                  placeholder="Escribe tus condiciones o mensaje para la orden de ingreso..."
                  className="w-full bg-slate-900 text-white text-[11px] p-2 rounded-xl border border-slate-700 focus:outline-none focus:border-sky-500"
                />
                <div className="flex items-center justify-between gap-2">
                  <button
                    type="button"
                    onClick={() => setOrderTextDraft(MANDATORY_LEGAL_TEXT)}
                    className="text-[10px] text-slate-400 hover:text-white cursor-pointer"
                  >
                    Restaurar texto por defecto
                  </button>
                  <button
                    type="button"
                    disabled={savingOrderText}
                    onClick={async () => {
                      setSavingOrderText(true);
                      await onUpdateCustomOrderText(
                        orderTextDraft.trim() || MANDATORY_LEGAL_TEXT
                      );
                      setSavingOrderText(false);
                      setIsEditingOrderText(false);
                      triggerHaptic(30);
                    }}
                    className="px-3 py-1 bg-sky-600 hover:bg-sky-500 text-white text-[10px] font-bold rounded-lg cursor-pointer"
                  >
                    {savingOrderText ? 'Guardando...' : 'Guardar Texto'}
                  </button>
                </div>
              </div>
            ) : (
              <p className="text-[10px] text-slate-400 line-clamp-2 leading-snug">
                {activeOrderFooterText}
              </p>
            )}
          </div>

          {errorMsg && (
            <div className="bg-rose-950/90 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center font-medium">
              {errorMsg}
            </div>
          )}

          {/* Save & Generate PDF Button */}
          <button
            type="submit"
            className="w-full py-3.5 bg-gradient-to-r from-amber-500 to-amber-400 hover:from-amber-400 hover:to-amber-300 text-slate-950 font-black text-xs uppercase tracking-wider rounded-xl flex items-center justify-center gap-2 shadow-xl cursor-pointer"
          >
            <Plus className="w-4 h-4 stroke-[3]" />
            <span>
              {isEditingCreated
                ? 'Guardar Cambios y Actualizar PDF'
                : 'Guardar y Generar Orden PDF'}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
