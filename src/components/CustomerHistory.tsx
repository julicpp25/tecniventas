import React, { useState, useMemo } from 'react';
import { Transaction, ServiceOrder } from '../types';
import {
  downloadServiceOrderPDF,
  shareServiceOrderPDF,
  openServiceOrderWhatsApp,
} from '../utils/orderPdfGenerator';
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
  FileText,
  Share2,
  ClipboardList,
  Trash2,
  CheckCircle2,
  Clock,
} from 'lucide-react';

interface CustomerHistoryProps {
  transactions: Transaction[];
  serviceOrders: ServiceOrder[];
  currency: string;
  initialCustomer?: string | null;
  onClearInitialCustomer?: () => void;
  onUpdateOrder?: (order: ServiceOrder) => Promise<void>;
  onDeleteOrder?: (orderId: string) => Promise<void>;
  onOpenNewOrderModal?: () => void;
}

interface CustomerProfile {
  key: string;
  name: string;
  phone: string;
  devices: string[];
  totalSpent: number;
  visitCount: number;
  orderCount: number;
  lastVisit: string;
  records: Transaction[];
  orders: ServiceOrder[];
}

export const CustomerHistory: React.FC<CustomerHistoryProps> = ({
  transactions,
  serviceOrders,
  currency,
  initialCustomer,
  onClearInitialCustomer,
  onUpdateOrder,
  onDeleteOrder,
  onOpenNewOrderModal,
}) => {
  const [subTab, setSubTab] = useState<'clientes' | 'ordenes'>('clientes');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(
    initialCustomer ? initialCustomer.trim().toLowerCase() : null
  );

  // Build grouped customer profiles from both transactions and service orders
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
          orderCount: 0,
          lastVisit: tx.fecha,
          records: [tx],
          orders: [],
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

    for (const ord of serviceOrders) {
      const rawName = (ord.cliente || '').trim();
      const rawPhone = (ord.clienteTelefono || '').trim();
      const rawDevice = `${ord.tipoEquipo} ${ord.equipoModelo || ''}`.trim();

      if (!rawName && !rawPhone) continue;

      const key = (rawName || rawPhone).toLowerCase();
      const existing = map.get(key);

      if (!existing) {
        map.set(key, {
          key,
          name: rawName || `Cliente (${rawPhone})`,
          phone: rawPhone,
          devices: rawDevice ? [rawDevice] : [],
          totalSpent: 0,
          visitCount: 1,
          orderCount: 1,
          lastVisit: ord.fecha,
          records: [],
          orders: [ord],
        });
      } else {
        if (!existing.phone && rawPhone) existing.phone = rawPhone;
        if (rawDevice && !existing.devices.includes(rawDevice)) {
          existing.devices.push(rawDevice);
        }
        existing.visitCount += 1;
        existing.orderCount += 1;
        if (ord.fecha > existing.lastVisit) {
          existing.lastVisit = ord.fecha;
        }
        existing.orders.push(ord);
      }
    }

    return Array.from(map.values()).sort((a, b) =>
      b.lastVisit.localeCompare(a.lastVisit)
    );
  }, [transactions, serviceOrders]);

  const filteredCustomers = useMemo(() => {
    if (!searchTerm.trim()) return customerProfiles;
    const q = searchTerm.toLowerCase();
    return customerProfiles.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q) ||
        c.devices.some((d) => d.toLowerCase().includes(q)) ||
        c.records.some((r) => r.concepto.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)) ||
        c.orders.some((o) => o.diagnostico.toLowerCase().includes(q) || o.code.toLowerCase().includes(q))
    );
  }, [customerProfiles, searchTerm]);

  const filteredOrders = useMemo(() => {
    if (!searchTerm.trim()) return serviceOrders;
    const q = searchTerm.toLowerCase();
    return serviceOrders.filter(
      (o) =>
        o.code.toLowerCase().includes(q) ||
        o.cliente.toLowerCase().includes(q) ||
        o.clienteTelefono.toLowerCase().includes(q) ||
        o.equipoModelo.toLowerCase().includes(q) ||
        o.diagnostico.toLowerCase().includes(q)
    );
  }, [serviceOrders, searchTerm]);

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

  const cycleOrderStatus = async (order: ServiceOrder) => {
    if (!onUpdateOrder) return;
    const nextStatus =
      order.estado === 'recibido'
        ? 'listo'
        : order.estado === 'listo'
        ? 'entregado'
        : 'recibido';
    await onUpdateOrder({ ...order, estado: nextStatus });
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
            <span>Volver al Directorio</span>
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
                <span>· {activeCustomer.visitCount} registro(s)</span>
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
                Total Pagado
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
                <span>Equipos del Cliente</span>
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

          {/* Customer's Service Orders (PDFs) */}
          {activeCustomer.orders.length > 0 && (
            <>
              <h3 className="text-xs font-bold uppercase tracking-wider text-amber-400 mt-1 flex items-center gap-1.5">
                <ClipboardList className="w-3.5 h-3.5" />
                <span>Órdenes de Ingreso en Taller ({activeCustomer.orders.length})</span>
              </h3>

              <div className="flex flex-col gap-2.5">
                {activeCustomer.orders.map((ord) => (
                  <div
                    key={ord.id || ord.code}
                    className="bg-slate-900 border border-amber-800/60 rounded-2xl p-3.5 flex flex-col gap-2"
                  >
                    <div className="flex items-center justify-between text-[11px]">
                      <div className="flex items-center gap-2">
                        <span className="font-mono font-bold text-amber-300 bg-amber-950/80 px-2 py-0.5 rounded border border-amber-800">
                          {ord.code}
                        </span>
                        <span className="text-slate-400">
                          {ord.fecha} · {ord.hora}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => cycleOrderStatus(ord)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border cursor-pointer ${
                          ord.estado === 'entregado'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : ord.estado === 'listo'
                            ? 'bg-sky-950 text-sky-300 border-sky-700'
                            : 'bg-amber-950 text-amber-300 border-amber-700'
                        }`}
                      >
                        {ord.estado.toUpperCase()}
                      </button>
                    </div>

                    <div>
                      <h4 className="text-xs font-bold text-white">
                        {ord.tipoEquipo}: {ord.equipoModelo}
                      </h4>
                      <p className="text-[11px] text-slate-400">
                        Accesorios: {ord.accesorios}
                      </p>
                      <p className="text-xs text-slate-200 mt-1 bg-slate-950 p-2 rounded-xl border border-slate-800">
                        Diagnóstico: {ord.diagnostico}
                      </p>
                    </div>

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/80 gap-2">
                      <button
                        type="button"
                        onClick={() => shareServiceOrderPDF(ord, currency)}
                        className="flex-1 py-1.5 px-2.5 bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Enviar PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadServiceOrderPDF(ord, currency)}
                        className="py-1.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3 h-3 text-sky-400" />
                        <span>PDF</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => openServiceOrderWhatsApp(ord, currency)}
                        className="py-1.5 px-2.5 bg-emerald-700 hover:bg-emerald-600 text-white text-[11px] font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WA</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}

          {/* Timeline of Paid Services & Purchases */}
          {activeCustomer.records.length > 0 && (
            <>
              <h3 className="text-xs font-bold uppercase tracking-wider text-slate-400 mt-1 flex items-center gap-1.5">
                <Wrench className="w-3.5 h-3.5 text-sky-400" />
                <span>Servicios Cobrados y Compras ({activeCustomer.records.length})</span>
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
                        Por: <strong className="text-slate-200">{tx.tecnicoNombre}</strong> ({tx.metodoPago})
                      </span>
                      <button
                        onClick={() => handleOpenWhatsApp(activeCustomer, tx)}
                        className="text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>
      </div>
    );
  }

  // Main Directory View (Toggle between Expediente de Clientes & Órdenes de Ingreso PDF)
  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
      {/* Header & Sub-tab Switcher */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/40 sticky top-0 z-10 backdrop-blur-md">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">
              Clientes y Órdenes de Ingreso
            </h2>
            <p className="text-[11px] text-slate-400">
              {customerProfiles.length} clientes · {serviceOrders.length} órdenes de taller
            </p>
          </div>
          {onOpenNewOrderModal && (
            <button
              onClick={onOpenNewOrderModal}
              className="px-3 py-1.5 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl shadow-md transition-colors cursor-pointer"
            >
              + Orden PDF
            </button>
          )}
        </div>

        {/* Sub-Tabs: Clientes vs Órdenes de Taller */}
        <div className="grid grid-cols-2 gap-1.5 p-1 bg-slate-900 rounded-xl border border-slate-800 mb-2.5">
          <button
            type="button"
            onClick={() => setSubTab('clientes')}
            className={`py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              subTab === 'clientes'
                ? 'bg-sky-600 text-white shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Expediente Clientes ({customerProfiles.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('ordenes')}
            className={`py-1.5 text-xs font-bold rounded-lg transition-all cursor-pointer ${
              subTab === 'ordenes'
                ? 'bg-amber-500 text-slate-950 shadow'
                : 'text-slate-400 hover:text-slate-200'
            }`}
          >
            Órdenes PDF ({serviceOrders.length})
          </button>
        </div>

        <div className="relative">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por cliente, celular, orden ORD-201, laptop..."
            className="w-full bg-slate-950 text-slate-100 text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
          />
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300"
            >
              <X className="w-4 h-4" />
            </button>
          )}
        </div>
      </div>

      {/* Content Body */}
      <div className="p-4 flex flex-col gap-2.5 max-w-md mx-auto w-full">
        {subTab === 'clientes' ? (
          filteredCustomers.length === 0 ? (
            <div className="text-center py-12 px-4 bg-slate-900/40 border border-slate-800/80 rounded-2xl">
              <UserCheck className="w-9 h-9 mx-auto mb-2 text-sky-400 opacity-80" />
              <p className="text-xs font-bold text-slate-200">
                No hay clientes registrados todavía
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Al crear una Orden de Ingreso o al finalizar una venta, agrega el nombre del cliente para ver aquí todo su historial.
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
                    <div className="flex items-center gap-1.5 flex-wrap">
                      <h3 className="text-xs font-bold text-white truncate group-hover:text-sky-300 transition-colors">
                        {cust.name}
                      </h3>
                      {cust.orderCount > 0 && (
                        <span className="text-[10px] font-bold text-amber-300 bg-amber-950/80 border border-amber-800/60 px-1.5 py-0.5 rounded">
                          {cust.orderCount} orden(es)
                        </span>
                      )}
                      {cust.visitCount > 1 && (
                        <span className="text-[10px] font-bold text-sky-300 bg-sky-950/80 border border-sky-800/60 px-1.5 py-0.5 rounded flex items-center gap-0.5">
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
                  </div>
                </div>

                <div className="text-right shrink-0 flex items-center gap-1.5">
                  <div>
                    <span className="text-xs font-black text-emerald-400 block">
                      {currency} {cust.totalSpent.toFixed(2)}
                    </span>
                    <span className="text-[10px] text-slate-400 block">
                      {cust.lastVisit}
                    </span>
                  </div>
                  <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400 group-hover:translate-x-0.5 transition-all" />
                </div>
              </button>
            ))
          )
        ) : (
          /* ÓRDENES DE INGRESO PDF LIST */
          filteredOrders.length === 0 ? (
            <div className="text-center py-12 px-4 bg-slate-900/40 border border-slate-800/80 rounded-2xl">
              <ClipboardList className="w-9 h-9 mx-auto mb-2 text-amber-400 opacity-80" />
              <p className="text-xs font-bold text-slate-200">
                No hay órdenes de ingreso registradas
              </p>
              <p className="text-[11px] text-slate-400 mt-1">
                Usa el botón "+ Orden PDF" o desde la pantalla Registrar para recepcionar laptops, impresoras o PCs.
              </p>
            </div>
          ) : (
            filteredOrders.map((ord) => (
              <div
                key={ord.id || ord.code}
                className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 flex flex-col gap-2"
              >
                <div className="flex items-center justify-between text-[11px]">
                  <div className="flex items-center gap-2">
                    <span className="font-mono font-bold text-amber-300 bg-slate-950 px-2 py-0.5 rounded border border-amber-800/80">
                      {ord.code}
                    </span>
                    <span className="text-slate-400">
                      {ord.fecha} · {ord.hora}
                    </span>
                  </div>

                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => cycleOrderStatus(ord)}
                      className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 cursor-pointer ${
                        ord.estado === 'entregado'
                          ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                          : ord.estado === 'listo'
                          ? 'bg-sky-950 text-sky-300 border-sky-700'
                          : 'bg-amber-950 text-amber-300 border-amber-700'
                      }`}
                      title="Toca para cambiar estado (Recibido -> Listo -> Entregado)"
                    >
                      {ord.estado === 'entregado' ? (
                        <CheckCircle2 className="w-3 h-3" />
                      ) : (
                        <Clock className="w-3 h-3" />
                      )}
                      <span>{ord.estado.toUpperCase()}</span>
                    </button>

                    {onDeleteOrder && (
                      <button
                        type="button"
                        onClick={() => onDeleteOrder(ord.id || ord.code)}
                        className="p-1 text-slate-500 hover:text-rose-400 cursor-pointer"
                        title="Eliminar orden"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>
                </div>

                <div>
                  <div className="flex items-center justify-between">
                    <h4 className="text-xs font-bold text-white">
                      👤 {ord.cliente} {ord.clienteTelefono ? `(${ord.clienteTelefono})` : ''}
                    </h4>
                    {ord.costoEstimado > 0 && (
                      <span className="text-xs font-black text-emerald-400">
                        {currency} {ord.costoEstimado.toFixed(2)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs font-semibold text-sky-300 mt-0.5">
                    💻 {ord.tipoEquipo}: {ord.equipoModelo} ({ord.accesorios})
                  </p>
                  <p className="text-[11px] text-slate-300 bg-slate-950/90 p-2 rounded-xl border border-slate-800 mt-1">
                    🔍 <strong>Diagnóstico:</strong> {ord.diagnostico}
                  </p>
                </div>

                <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/80 gap-1.5">
                  <button
                    type="button"
                    onClick={() => shareServiceOrderPDF(ord, currency)}
                    className="flex-1 py-1.5 px-2.5 bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer"
                  >
                    <Share2 className="w-3.5 h-3.5" />
                    <span>Enviar PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => downloadServiceOrderPDF(ord, currency)}
                    className="py-1.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold rounded-xl flex items-center gap-1 border border-slate-700 cursor-pointer"
                  >
                    <FileText className="w-3.5 h-3.5 text-sky-400" />
                    <span>Descargar PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => openServiceOrderWhatsApp(ord, currency)}
                    className="py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                  >
                    <MessageCircle className="w-3.5 h-3.5" />
                    <span>WhatsApp</span>
                  </button>
                </div>
              </div>
            ))
          )
        )}
      </div>
    </div>
  );
};
