import React, { useEffect } from 'react';
import { Transaction } from '../types';
import { CheckCircle2, ArrowDownRight, ArrowUpRight, Zap, Check } from 'lucide-react';

interface SuccessReceiptModalProps {
  transaction: Transaction | null;
  currency: string;
  onClose: () => void;
  isTechnician: boolean;
}

export const SuccessReceiptModal: React.FC<SuccessReceiptModalProps> = ({
  transaction,
  currency,
  onClose,
  isTechnician,
}) => {
  useEffect(() => {
    if (!transaction) return;
    // Auto-dismiss after 3.2 seconds for agility
    const timer = setTimeout(() => {
      onClose();
    }, 3200);

    return () => clearTimeout(timer);
  }, [transaction, onClose]);

  if (!transaction) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/75 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-150">
      <div className="bg-slate-900 border border-slate-800 rounded-3xl p-6 max-w-xs w-full shadow-2xl flex flex-col items-center text-center animate-in zoom-in-95 duration-150">
        {/* Animated Check Icon */}
        <div className="w-16 h-16 rounded-2xl bg-emerald-950 border border-emerald-800/80 flex items-center justify-center text-emerald-400 mb-3 shadow-lg shadow-emerald-950/60">
          <CheckCircle2 className="w-10 h-10 animate-pulse" />
        </div>

        <h3 className="text-base font-bold text-white tracking-tight">¡Guardado con Éxito!</h3>
        <p className="text-[11px] text-slate-400 mt-0.5">Registro asignado correctamente</p>

        {/* Receipt Box */}
        <div className="w-full bg-slate-950/80 border border-slate-800/80 rounded-2xl p-3.5 my-3 flex flex-col gap-2 text-left">
          <div className="flex items-center justify-between text-[11px] text-slate-400 border-b border-slate-800 pb-1.5">
            <span className="font-mono font-bold text-sky-400">{transaction.code}</span>
            <span>{transaction.hora}</span>
          </div>

          <div>
            <span className="text-[10px] uppercase font-bold text-slate-400 tracking-wider">
              {transaction.tipo === 'ingreso' ? 'Concepto del Servicio/Venta' : 'Concepto del Gasto'}
            </span>
            <p className="text-xs font-bold text-slate-200 mt-0.5 line-clamp-2">{transaction.concepto}</p>
          </div>

          <div className="flex items-center justify-between pt-1 border-t border-slate-800 mt-1">
            <span className="text-[11px] text-slate-400">Total:</span>
            <span
              className={`text-base font-black ${
                transaction.tipo === 'ingreso' ? 'text-emerald-400' : 'text-rose-400'
              }`}
            >
              {transaction.tipo === 'ingreso' ? '+' : '-'} {currency} {transaction.monto.toFixed(2)}
            </span>
          </div>

          <div className="flex items-center justify-between text-[10px] text-slate-400 pt-0.5">
            <span>Técnico: {transaction.tecnicoNombre}</span>
            <span>{transaction.metodoPago}</span>
          </div>

          <div className="flex items-center justify-center gap-1.5 pt-1.5 border-t border-slate-800/60 text-[11px] text-emerald-400 font-semibold">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-pulse" />
            <span>Sincronizado con Google Sheet ✓</span>
          </div>
        </div>

        {/* Agility next action button */}
        <button
          onClick={onClose}
          className="w-full py-2.5 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-1.5 shadow-lg shadow-emerald-950/50 transition-colors cursor-pointer"
        >
          <Zap className="w-4 h-4" />
          <span>Registrar Siguiente</span>
        </button>
      </div>
    </div>
  );
};
