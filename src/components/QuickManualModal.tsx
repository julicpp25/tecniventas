import React, { useState } from 'react';
import { User, Transaction, TransactionCategory, PaymentMethod, TransactionType } from '../types';
import { playSuccessSound, triggerHaptic } from '../utils/audioFeedback';
import { X, Check, ArrowDownRight, ArrowUpRight } from 'lucide-react';

interface QuickManualModalProps {
  currentUser: User;
  currency: string;
  isOpen: boolean;
  onClose: () => void;
  onSave: (data: Omit<Transaction, 'id' | 'code' | 'fecha' | 'hora' | 'createdAt' | 'sincronizadoSheet'>) => void;
}

export const QuickManualModal: React.FC<QuickManualModalProps> = ({
  currentUser,
  currency,
  isOpen,
  onClose,
  onSave,
}) => {
  const [tipo, setTipo] = useState<TransactionType>('ingreso');
  const [monto, setMonto] = useState<string>('');
  const [concepto, setConcepto] = useState<string>('');
  const [categoria, setCategoria] = useState<TransactionCategory>('Servicio Técnico');
  const [metodoPago, setMetodoPago] = useState<PaymentMethod>('Efectivo');
  const [cliente, setCliente] = useState<string>('');
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const val = parseFloat(monto);
    if (isNaN(val) || val <= 0) {
      setErrorMsg('Ingresa un monto válido mayor a 0');
      triggerHaptic(60);
      return;
    }
    setErrorMsg(null);

    playSuccessSound();
    triggerHaptic(80);

    onSave({
      tipo,
      concepto: concepto.trim() || (tipo === 'ingreso' ? 'Servicio de Cómputo' : 'Gasto operativo'),
      monto: val,
      categoria,
      metodoPago,
      cliente: cliente.trim() || undefined,
      tecnicoId: currentUser.id,
      tecnicoNombre: currentUser.name,
    });

    // Reset and close
    setMonto('');
    setConcepto('');
    setCliente('');
    onClose();
  };

  const addMonto = (delta: number) => {
    const cur = parseFloat(monto) || 0;
    setMonto((cur + delta).toString());
    triggerHaptic(30);
  };

  const QUICK_CONCEPTS = [
    { label: 'Formateo + Windows', cat: 'Servicio Técnico' as TransactionCategory },
    { label: 'Mantenimiento Preventivo', cat: 'Mantenimiento' as TransactionCategory },
    { label: 'Cambio Pasta Térmica', cat: 'Mantenimiento' as TransactionCategory },
    { label: 'Venta SSD 480GB', cat: 'Venta Cómputo' as TransactionCategory },
    { label: 'Venta Mouse/Teclado', cat: 'Venta Cómputo' as TransactionCategory },
    { label: 'Cambio de Pantalla', cat: 'Servicio Técnico' as TransactionCategory },
    { label: 'Almuerzo / Pasajes', cat: 'Gastos de Tienda' as TransactionCategory, isEgreso: true },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
      <div className="bg-slate-900 border border-slate-800 w-full max-w-md rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto animate-in slide-in-from-bottom duration-200">
        {/* Top Header */}
        <div className="flex items-center justify-between pb-3 border-b border-slate-800">
          <h3 className="text-base font-bold text-white">Registro Manual Rápido</h3>
          <button
            onClick={onClose}
            className="p-1.5 text-slate-400 hover:text-white bg-slate-800 rounded-lg transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="mt-4 flex flex-col gap-4">
          {/* Tipo Toggle */}
          <div className="grid grid-cols-2 gap-2 p-1 bg-slate-950 rounded-xl border border-slate-800">
            <button
              type="button"
              onClick={() => {
                setTipo('ingreso');
                triggerHaptic(30);
              }}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                tipo === 'ingreso' ? 'bg-emerald-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowDownRight className="w-4 h-4" />
              <span>INGRESO (Venta / Servicio)</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setTipo('egreso');
                triggerHaptic(30);
              }}
              className={`py-2 rounded-lg text-xs font-bold flex items-center justify-center gap-1.5 transition-all ${
                tipo === 'egreso' ? 'bg-rose-600 text-white shadow-md' : 'text-slate-400 hover:text-white'
              }`}
            >
              <ArrowUpRight className="w-4 h-4" />
              <span>EGRESO (Gasto / Compra)</span>
            </button>
          </div>

          {/* Monto Input & Fast Addition */}
          <div>
            <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
              Monto ({currency})
            </label>
            <div className="flex items-center gap-2">
              <span className="text-2xl font-bold text-slate-400">{currency}</span>
              <input
                type="number"
                step="any"
                required
                value={monto}
                onChange={(e) => setMonto(e.target.value)}
                placeholder="0.00"
                className="w-full text-2xl font-black bg-slate-950 text-white border border-slate-700 rounded-xl px-3 py-2 focus:outline-none focus:border-sky-500"
                autoFocus
              />
            </div>
            <div className="flex items-center gap-1.5 mt-2">
              <button
                type="button"
                onClick={() => addMonto(10)}
                className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700"
              >
                +10
              </button>
              <button
                type="button"
                onClick={() => addMonto(20)}
                className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700"
              >
                +20
              </button>
              <button
                type="button"
                onClick={() => addMonto(50)}
                className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700"
              >
                +50
              </button>
              <button
                type="button"
                onClick={() => addMonto(100)}
                className="flex-1 py-1 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700"
              >
                +100
              </button>
            </div>
          </div>

          {/* Quick Concept Chips */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Atajos Frecuentes
            </label>
            <div className="flex flex-wrap gap-1.5">
              {QUICK_CONCEPTS.map((q) => (
                <button
                  key={q.label}
                  type="button"
                  onClick={() => {
                    setConcepto(q.label);
                    setCategoria(q.cat);
                    if (q.isEgreso) setTipo('egreso');
                    triggerHaptic(20);
                  }}
                  className="text-[11px] bg-slate-800 hover:bg-slate-700 text-slate-300 hover:text-white px-2.5 py-1 rounded-lg border border-slate-700"
                >
                  {q.label}
                </button>
              ))}
            </div>
          </div>

          {/* Concepto Input */}
          <div>
            <label className="text-[11px] font-bold text-slate-300 uppercase tracking-wider block mb-1">
              Detalle del Servicio / Producto
            </label>
            <input
              type="text"
              required
              value={concepto}
              onChange={(e) => setConcepto(e.target.value)}
              placeholder="Ej. Cambio de pantalla laptop Lenovo"
              className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-sky-500 font-medium"
            />
          </div>

          {/* Método de Pago */}
          <div>
            <label className="text-[11px] font-bold text-slate-400 uppercase tracking-wider block mb-1">
              Método de Pago
            </label>
            <div className="grid grid-cols-4 gap-1.5">
              {(['Efectivo', 'Yape / Plin', 'Transferencia', 'Tarjeta'] as PaymentMethod[]).map((pm) => (
                <button
                  key={pm}
                  type="button"
                  onClick={() => setMetodoPago(pm)}
                  className={`py-1.5 text-[10px] font-semibold rounded-lg border truncate transition-all ${
                    metodoPago === pm
                      ? 'bg-sky-600 text-white border-sky-500 shadow'
                      : 'bg-slate-950 text-slate-400 border-slate-800'
                  }`}
                >
                  {pm}
                </button>
              ))}
            </div>
          </div>

          {/* Mensaje de error */}
          {errorMsg && (
            <div className="bg-rose-950/80 border border-rose-800 text-rose-300 text-xs py-2 px-3 rounded-xl text-center font-medium">
              {errorMsg}
            </div>
          )}

          {/* Botón Guardar */}
          <button
            type="submit"
            className={`w-full py-3.5 rounded-xl text-white font-bold text-sm tracking-wide flex items-center justify-center gap-2 shadow-xl cursor-pointer mt-2 ${
              tipo === 'ingreso' ? 'bg-emerald-600 hover:bg-emerald-500' : 'bg-rose-600 hover:bg-rose-500'
            }`}
          >
            <Check className="w-5 h-5" />
            <span>
              GUARDAR {tipo.toUpperCase()} {monto ? `(${currency} ${parseFloat(monto || '0').toFixed(2)})` : ''}
            </span>
          </button>
        </form>
      </div>
    </div>
  );
};
