import React, { useState, useMemo } from 'react';
import { Transaction } from '../types';
import {
  Search,
  UserCheck,
  Phone,
  Laptop,
  Calendar,
  ChevronRight,
  ArrowLeft,
  MessageCircle,
  X,
  Wrench,
  Sparkles,
} from 'lucide-react';

interface CustomerHistoryProps {
  transactions: Transaction[];
  currency: string;
  initialCustomer?: string | null;
  onClearInitialCustomer?: () => void;
}

interface CustomerProfile {
  key: string;
  name: string;
  phone: string;
  devices: string[];
  totalSpent: number;
  visitCount: number;
  lastVisit: string;
  records: Transaction[];
}

export const CustomerHistory: React.FC<CustomerHistoryProps> = ({
  transactions,
  currency,
  initialCustomer,
  onClearInitialCustomer,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(
    initialCustomer ? initialCustomer.trim().toLowerCase() : null
  );

  // Build grouped customer profiles from all transactions
  const customerProfiles = useMemo(() => {
    const map = new Map<string, CustomerProfile>();

    for (const tx of transactions) {
      const rawName = (tx.cliente || '').trim();
      const rawPhone = (tx.clienteTelefono || '').trim();
      const rawDevice = (tx.equipoDetalle || '').trim();

      if (!rawName && !rawPhone) continue;

      const key = (rawName || rawPhone).toLowerCase();
      const existing = map.get(key);

      if (!existing) {
        map.set(key, {
          key,
          name: rawName || `Cliente (${rawPhone})`,
          phone: rawPhone,
          devices: rawDevice ? [rawDevice] : [],
          totalSpent: tx.tipo === 'ingreso' ? tx.monto : 0,
          visitCount: 1,
          lastVisit: tx.fecha,
          records: [tx],
        });
      } else {
        if (!existing.phone && rawPhone) existing.phone = rawPhone;
        if (rawDevice && !existing.devices.includes(rawDevice)) {
          existing.devices.push(rawDevice);
        }
        if (tx.tipo === 'ingreso') {
          existing.totalSpent += tx.monto;
        }
        existing.visitCount += 1;
        if (tx.fecha > existing.lastVisit) {
          existing.lastVisit = tx.fecha;
        }
        existing.records.push(tx);
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.lastVisit.localeCompare(a.lastVisit)
    );
  }, [transactions]);

  const filteredCustomers = useMemo(() => {
    if (!searchTerm.trim()) return customerProfiles;
    const q = searchTerm.toLowerCase();
    return customerProfiles.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.devices.some((d) => d.toLowerCase().includes(q)) ||
        c.records.some((r) => r.concepto.toLowerCase().includes(q) || r.code.toLowerCase().includes(q))
    );
  }, [customerProfiles, searchTerm]);

  const activeCustomer = useMemo(() => {
    if (!selectedKey) return null;
    return (
      customerProfiles.find(
        (c) =>
          c.key === selectedKey ||
          c.name.toLowerCase() === selectedKey
      ) || null
    );
  }, [customerProfiles, selectedKey]);

  const handleOpenWhatsApp = (cust: CustomerProfile, tx?: Transaction) => {
    const cleanPhone = cust.phone.replace(/\D/g, '');
    const phoneWithCountry = cleanPhone.length === 9 ? `51${cleanPhone}` : cleanPhone;

    const text = tx
      ? `Hola *${cust.name}*, te escribimos de *Compufast* respecto a tu servicio *${tx.code}* (${tx.concepto}) del ${tx.fecha}.`
      : `Hola *${cust.name}*, te saludamos de *Compufast* Servicio y Venta de Cómputo.`;

    const waUrl = phoneWithCountry
      ? `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;

    window.open(waUrl, '_blank', 'noopener,noreferrer');
  };

  // Detailed Customer Expediente View
  if (activeCustomer) {
    return (
      <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
        {/* Top Bar */}
        <div className="p-4 border-b border-slate-900 bg-slate-900/60 sticky top-0 z-10 backdrop-blur-md">
          <button
            onClick={() => {
              setSelectedKey(null);
              if (onClearInitialCustomer) onClearInitialCustomer();
            }}
            className="flex items-center gap-1.5 text-xs font-bold text-sky-400 hover:text-sky-300 mb-2 cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Volver a Todos los Clientes</span>
          </button>

          <div className="flex items-start justify-between gap-2">
            <div>
              <h2 className="text-base font-bold text-white leading-tight">
                {activeCustomer.name}
              </h2>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                {activeCustomer.phone && (
                  <span className="flex items-center gap-1 text-emerald-400 font-medium">
                    <Phone className="w-3 h-3" />
                    {activeCustomer.phone}
                  </span>
                )}
                <span>· {activeCustomer.visitCount} servicio(s)</span>
              </div>
            </div>

            {activeCustomer.phone && (
              <button
                onClick={() => handleOpenWhatsApp(activeCustomer)}
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors cursor-pointer shrink-0"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </button>
            )}
          </div>
        </div>

        <div className="p-4 flex flex-col gap-3 max-w-md mx-auto w-full">
          {/* Customer Summary Cards */}
          <div className="grid grid-cols-2 gap-2.5">
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Total Invertido
              </span>
              <p className="text-lg font-black text-emerald-400 mt-0.5">
                {currency} {activeCustomer.totalSpent.toFixed(2)}
              </p>
            </div>
            <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3">
              <span className="text-[10px] font-bold uppercase text-slate-400 block">
                Última Visita
              </span>
              <p className="text-sm font-bold text-slate-200 mt-1 flex items-center gap-1.5">
                <Calendar className="w-3.5 h-3.5 text-sky-400" />
                <span>{activeCustomer.lastVisit}</span>
              </p>
            </div>
          </div>

          {/* Registered Devices */}
          {activeCustomer.devices.length > 0 && (
            <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3">
              <span className="text-[10px] font-bold uppercase text-slate-400 flex items-center gap-1.5 mb-1.5">
                <Laptop className="w-3.5 h-3.5 text-sky-400" />
                <span>Equipos Registrados del Cliente</span>
              </span>
              <div className="flex flex-wrap gap-1.5">
                {activeCustomer.devices.map((dev) => (
                  <span
                    key={dev}
                    className="text-xs font-semibold text-sky-300 bg-sky-950/70 border border-sky-800/70 px-2.5 py-1 rounded-lg"
                  >
                    {dev}
                  </span>
                ))}
              </div>
            </div>
          )}

          {/* Timeline of Services & Purchases */}
          <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mt-1 flex items-center gap-1.5">
            <Wrench className="w-3.5 h-3.5 text-sky-400" />
            <span>Historial de Servicios y Compras ({activeCustomer.records.length})</span>
          </h3>

          <div className="flex flex-col gap-2.5">
            {activeCustomer.records.map((tx) => (
              <div
                key={tx.id || tx.code}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between text-[11px] text-slate-400">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-sky-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                      {tx.code}
                    </span>
                    <span>
                      {tx.fecha} · {tx.hora}
                    </span>
                  </div>
                  <span className="text-xs font-black text-emerald-400">
                    {currency} {tx.monto.toFixed(2)}
                  </span>
                </div>

                <div>
                  <h4 className="text-xs font-bold text-white">{tx.concepto}</h4>
                  {tx.equipoDetalle && (
                    <p className="text-[11px] text-amber-300 font-medium mt-0.5 flex items-center gap-1">
                      <Laptop className="w-3 h-3" />
                      <span>Equipo: {tx.equipoDetalle}</span>
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/70 text-[11px] text-slate-400">
                  <span>
                    Atendido por: <strong className="text-slate-200">{tx.tecnicoNombre}</strong> ({tx.metodoPago})
                  </span>
                  <button
                    onClick={() => handleOpenWhatsApp(activeCustomer, tx)}
                    className="text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer"
                  >
                    <MessageCircle className="w-3 h-3" />
                    <span>Enviar detalle</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // Main Directory View
  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
      {/* Header & Search */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/40 sticky top-0 z-10 backdrop-blur-md">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Expediente de Clientes
            </h2>
            <p className="text-[11px] text-slate-400">
              {customerProfiles.length} cliente(s) con historial de servicios o compras
            </p>
          </div>
        </div>

        <div className="relative">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar cliente por nombre, celular, laptop o servicio..."
            className="w-full bg-slate-950 text-slate-100 text-xs pl-8 pr-3 py-2.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
          />
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-3" />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-2.5 text-slate-500 hover:text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Customer Cards List */}
      <div className="p-4 flex flex-col gap-2.5 max-w-md mx-auto w-full">
        {filteredCustomers.length === 0 ? (
          <div className="text-center py-12 px-4 bg-slate-900/40 border border-slate-800/80 rounded-2xl">
            <UserCheck className="w-9 h-9 mx-auto mb-2 text-sky-400 opacity-80" />
            <p className="text-xs font-bold text-slate-200">
              {searchTerm
                ? 'No se encontró ningún cliente con esa búsqueda'
                : 'Aún no hay clientes registrados con nombre'}
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Al finalizar cualquier registro (o editando uno en Historial), agrega el nombre, celular o equipo del cliente para armar su expediente automático.
            </p>
          </div>
        ) : (
          filteredCustomers.map((cust) => (
            <button
              key={cust.key}
              onClick={() => setSelectedKey(cust.key)}
              className="w-full text-left bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-sky-700/70 rounded-2xl p-3.5 transition-all flex items-center justify-between gap-3 group cursor-pointer"
            >
              <div className="flex items-start gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-950 border border-sky-800/70 text-sky-400 flex items-center justify-center font-black text-sm shrink-0">
                  {cust.name.charAt(0).toUpperCase()}
                </div>
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <h3 className="text-xs font-bold text-white truncate group-hover:text-sky-300 transition-colors">
                      {cust.name}
                    </h3>
                    {cust.visitCount > 1 && (
                      <span className="text-[10px] font-bold text-amber-300 bg-amber-950/80 border border-amber-800/60 px-1.5 py-0.5 rounded flex items-center gap-0.5 shrink-0">
                        <Sparkles className="w-2.5 h-2.5" />
                        {cust.visitCount} visitas
                      </span>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 mt-1 text-[11px] text-slate-400">
                    {cust.phone && (
                      <span className="text-emerald-400 font-medium">{cust.phone}</span>
                    )}
                    {cust.devices.length > 0 && (
                      <span className="text-slate-300 truncate max-w-[180px]">
                        · {cust.devices[0]}
                      </span>
                    )}
                  </div>

                  <p className="text-[10px] text-slate-500 mt-1 truncate">
                    Último ({cust.lastVisit}): {cust.records[0]?.concepto}
                  </p>
                </div>
              </div>

              <div className="text-right shrink-0 flex items-center gap-1.5">
                <div>
                  <span className="text-xs font-black text-emerald-400 block">
                    {currency} {cust.totalSpent.toFixed(2)}
                  </span>
                  <span className="text-[10px] text-slate-400 block">
                    {cust.visitCount} serv.
                  </span>
                </div>
                <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all" />
              </div>
            </button>
          ))
        )}
      </div>
    </div>
  );
};
