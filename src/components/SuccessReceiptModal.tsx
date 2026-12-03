import React, { useState, useEffect, useMemo } from 'react';
import { Transaction } from '../types';
import { CheckCircle2, Zap, UserPlus, Phone, Laptop, Check, MessageCircle } from 'lucide-react';

interface SuccessReceiptModalProps {
  transaction: Transaction | null;
  allTransactions: Transaction[];
  currency: string;
  onClose: () => void;
  onUpdateCustomer: (tx: Transaction) => void;
  isTechnician: boolean;
}

export const SuccessReceiptModal: React.FC<SuccessReceiptModalProps> = ({
  transaction,
  allTransactions,
  currency,
  onClose,
  onUpdateCustomer,
}) => {
  const [cliente, setCliente] = useState('');
  const [clienteTelefono, setClienteTelefono] = useState('');
  const [equipoDetalle, setEquipoDetalle] = useState('');
  const [savedCustomer, setSavedCustomer] = useState(false);

  useEffect(() => {
    if (transaction) {
      setCliente(transaction.cliente || '');
      setClienteTelefono(transaction.clienteTelefono || '');
      setEquipoDetalle(transaction.equipoDetalle || '');
      setSavedCustomer(false);
    }
  }, [transaction]);

  // Known customers list for quick autocomplete
  const knownCustomers = useMemo(() => {
    const map = new Map<string, { name: string; phone: string; device: string }>();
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
  }, [allTransactions]);

  const matchingSuggestions = useMemo(() => {
    const q = cliente.trim().toLowerCase();
    if (!q || q.length < 2) return [];
    return knownCustomers
      .filter((c) => c.name.toLowerCase().includes(q) && c.name.toLowerCase() !== q)
      .slice(0, 3);
  }, [cliente, knownCustomers]);

  if (!transaction) return null;

  const handleSaveWithCustomer = () => {
    const cleanName = cliente.trim();
    const cleanPhone = clienteTelefono.trim();
    const cleanDevice = equipoDetalle.trim();

    if (
      cleanName !== (transaction.cliente || '') ||
      cleanPhone !== (transaction.clienteTelefono || '') ||
      cleanDevice !== (transaction.equipoDetalle || '')
    ) {
      onUpdateCustomer({
        ...transaction,
        cliente: cleanName,
        clienteTelefono: cleanPhone,
        equipoDetalle: cleanDevice,
      });
    }
    setSavedCustomer(true);
    setTimeout(() => {
      onClose();
    }, 350);
  };

  const handleSendWhatsApp = () => {
    const cleanName = cliente.trim() || 'Cliente';
    const cleanPhone = clienteTelefono.replace(/\D/g, '');
    const cleanDevice = equipoDetalle.trim();

    // Save customer info first
    onUpdateCustomer({
      ...transaction,
      cliente: cliente.trim(),
      clienteTelefono: clienteTelefono.trim(),
      equipoDetalle: cleanDevice,
    });

    const phoneWithCountry =
      cleanPhone.length === 9 ? `51${cleanPhone}` : cleanPhone;

    const text = `Hola *${cleanName}*, gracias por confiar en *Compufast*.\n\n` +
      `✅ *Constancia de Registro:* ${transaction.code}\n` +
      `🛠️ *Detalle:* ${transaction.concepto}\n` +
      (cleanDevice ? `💻 *Equipo:* ${cleanDevice}\n` : '') +
      `💰 *Monto:* ${currency} ${transaction.monto.toFixed(2)} (${transaction.metodoPago})\n` +
      `📅 *Fecha:* ${transaction.fecha} ${transaction.hora}`;

    const waUrl = phoneWithCountry
      ? `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 animate-in fade-in duration-150 overflow-y-auto">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-5 max-w-sm w-full shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-150 my-auto">
        {/* Top Header */}
        <div className="flex items-center gap-2.5 mb-2">
          <div className="w-10 h-10 rounded-xl bg-emerald-950 border border-emerald-800/80 flex items-center justify-center text-emerald-400 shadow-md">
            <CheckCircle2 className="w-6 h-6" />
          </div>
          <div className="text-left">
            <h3 className="text-sm font-bold text-white tracking-tight leading-tight">
              ¡Guardado en Firebase!
            </h3>
            <p className="text-[11px] text-emerald-400 font-mono font-bold">
              {transaction.code} · {currency} {transaction.monto.toFixed(2)}
            </p>
          </div>
        </div>

        {/* Summary Pill */}
        <div className="w-full bg-slate-950/90 border border-slate-800/80 rounded-xl px-3 py-2 mb-3 text-left">
          <p className="text-xs font-bold text-slate-200 line-clamp-1">{transaction.concepto}</p>
          <div className="flex items-center justify-between text-[10px] text-slate-400 mt-0.5">
            <span>Por: {transaction.tecnicoNombre}</span>
            <span>{transaction.metodoPago}</span>
          </div>
        </div>

        {/* Customer & Equipment Optional Form */}
        <div className="w-full bg-slate-950/70 border border-sky-900/50 rounded-2xl p-3.5 mb-3 text-left">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[11px] font-bold text-sky-400 flex items-center gap-1.5">
              <UserPlus className="w-3.5 h-3.5" />
              <span>Datos del Cliente para Historial (Opcional)</span>
            </span>
          </div>

          <div className="flex flex-col gap-2">
            {/* Customer Name + Autocomplete */}
            <div className="relative">
              <input
                type="text"
                value={cliente}
                onChange={(e) => setCliente(e.target.value)}
                placeholder="Nombre del cliente (ej: Juan Pérez)"
                className="w-full bg-slate-900 text-white text-xs px-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
              />
              {matchingSuggestions.length > 0 && (
                <div className="mt-1 bg-slate-900 border border-slate-700 rounded-xl overflow-hidden shadow-lg">
                  {matchingSuggestions.map((sug) => (
                    <button
                      key={sug.name}
                      type="button"
                      onClick={() => {
                        setCliente(sug.name);
                        if (sug.phone && !clienteTelefono) setClienteTelefono(sug.phone);
                        if (sug.device && !equipoDetalle) setEquipoDetalle(sug.device);
                      }}
                      className="w-full text-left px-3 py-1.5 text-xs text-slate-200 hover:bg-sky-950/80 flex items-center justify-between border-b border-slate-800 last:border-0 cursor-pointer"
                    >
                      <span className="font-bold text-sky-300">{sug.name}</span>
                      <span className="text-[10px] text-slate-400">{sug.phone || sug.device || 'Cliente frecuente'}</span>
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Customer Phone */}
            <div className="relative">
              <Phone className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="tel"
                value={clienteTelefono}
                onChange={(e) => setClienteTelefono(e.target.value)}
                placeholder="Celular / WhatsApp (ej: 987654321)"
                className="w-full bg-slate-900 text-white text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
              />
            </div>

            {/* Equipment / Product Detail */}
            <div className="relative">
              <Laptop className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
              <input
                type="text"
                value={equipoDetalle}
                onChange={(e) => setEquipoDetalle(e.target.value)}
                placeholder="Equipo o serie (ej: Laptop HP Victus / Impresora L3250)"
                className="w-full bg-slate-900 text-white text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
              />
            </div>
          </div>

          {/* Optional WhatsApp Receipt Button */}
          {(cliente.trim() || clienteTelefono.trim()) && (
            <button
              type="button"
              onClick={handleSendWhatsApp}
              className="w-full mt-2.5 py-1.5 px-3 bg-emerald-950/80 hover:bg-emerald-900 border border-emerald-800/80 text-emerald-300 text-[11px] font-bold rounded-xl flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
            >
              <MessageCircle className="w-3.5 h-3.5 text-emerald-400" />
              <span>Enviar Constancia por WhatsApp</span>
            </button>
          )}
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-2 gap-2 w-full">
          <button
            type="button"
            onClick={onClose}
            className="py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-300 font-bold text-xs rounded-xl transition-colors cursor-pointer"
          >
            Omitir / Siguiente
          </button>

          <button
            type="button"
            onClick={handleSaveWithCustomer}
            className="py-2.5 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-sky-950/50 transition-colors cursor-pointer"
          >
            {savedCustomer ? (
              <>
                <Check className="w-4 h-4" />
                <span>¡Guardado!</span>
              </>
            ) : (
              <>
                <Zap className="w-4 h-4" />
                <span>Guardar Cliente</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
