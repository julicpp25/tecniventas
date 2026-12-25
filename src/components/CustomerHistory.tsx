import React, { useState, useMemo } from 'react';
import { Transaction, ServiceOrder, DeviceType, StoreLocal } from '../types';
import {
  downloadServiceOrderPDF,
  shareServiceOrderPDF,
  buildServiceOrderWhatsAppUrl,
} from '../utils/orderPdfGenerator';
import { triggerHaptic } from '../utils/audioFeedback';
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
  Edit2,
  Check,
  Eye,
} from 'lucide-react';

interface CustomerHistoryProps {
  transactions: Transaction[];
  serviceOrders: ServiceOrder[];
  currency: string;
  storeName?: string;
  activeLocal?: StoreLocal;
  customOrderText?: string;
  readOnly?: boolean;
  initialCustomer?: string | null;
  onClearInitialCustomer?: () => void;
  onUpdateOrder?: (order: ServiceOrder) => Promise<void>;
  onDeleteOrder?: (orderId: string) => Promise<void>;
  onUpdateTransaction?: (tx: Transaction) => Promise<void>;
  onDeleteTransaction?: (txId: string) => Promise<void>;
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

const DEVICE_TYPES: DeviceType[] = [
  'Laptop',
  'Impresora',
  'PC / CPU',
  'Celular / Tablet',
  'TV / Electro',
  'Monitor / Otro',
];

/**
 * Priority sorting for Service Orders:
 * 1. 'recibido' always on top (priority 0)
 * 2. 'listo' stored below 'recibido' (priority 1)
 * 3. 'entregado' stored at the very bottom (priority 2)
 * Within the same status, newest orders appear first.
 */
function sortOrdersByPriority(orders: ServiceOrder[]): ServiceOrder[] {
  const rank: Record<ServiceOrder['estado'], number> = {
    recibido: 0,
    listo: 1,
    entregado: 2,
  };
  return [...orders].sort((a, b) => {
    const rankA = rank[a.estado] ?? 0;
    const rankB = rank[b.estado] ?? 0;
    if (rankA !== rankB) {
      return rankA - rankB;
    }
    return String(b.createdAt || '').localeCompare(String(a.createdAt || ''));
  });
}

export const CustomerHistory: React.FC<CustomerHistoryProps> = ({
  transactions,
  serviceOrders,
  currency,
  storeName = 'TecniControl 360',
  activeLocal,
  customOrderText,
  readOnly = false,
  initialCustomer,
  onClearInitialCustomer,
  onUpdateOrder,
  onDeleteOrder,
  onUpdateTransaction,
  onDeleteTransaction,
  onOpenNewOrderModal,
}) => {
  const [subTab, setSubTab] = useState<'clientes' | 'ordenes'>('clientes');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedKey, setSelectedKey] = useState<string | null>(
    initialCustomer ? initialCustomer.trim().toLowerCase() : null
  );

  // Modal state for editing a Service Order (Admin only)
  const [editingOrder, setEditingOrder] = useState<ServiceOrder | null>(null);

  // Modal state for editing a Customer Profile (Admin only)
  const [editingCustomerProfile, setEditingCustomerProfile] = useState<{
    originalProfile: CustomerProfile;
    newName: string;
    newPhone: string;
  } | null>(null);

  // Modal state for deleting a Customer Profile (Admin only)
  const [deletingCustomer, setDeletingCustomer] = useState<CustomerProfile | null>(null);

  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const showTempNotice = (msg: string) => {
    setStatusNotice(msg);
    setTimeout(() => setStatusNotice(null), 3500);
  };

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

    // Sort orders inside each customer profile so 'recibido' is always on top
    for (const profile of map.values()) {
      profile.orders = sortOrdersByPriority(profile.orders);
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
        c.records.some(
          (r) => r.concepto.toLowerCase().includes(q) || r.code.toLowerCase().includes(q)
        ) ||
        c.orders.some(
          (o) => o.diagnostico.toLowerCase().includes(q) || o.code.toLowerCase().includes(q)
        )
    );
  }, [customerProfiles, searchTerm]);

  // Priority-sorted Service Orders ('recibido' always first, 'listo'/'entregado' stored below)
  const filteredOrders = useMemo(() => {
    const base = !searchTerm.trim()
      ? serviceOrders
      : serviceOrders.filter((o) => {
          const q = searchTerm.toLowerCase();
          return (
            o.code.toLowerCase().includes(q) ||
            o.cliente.toLowerCase().includes(q) ||
            o.clienteTelefono.toLowerCase().includes(q) ||
            o.equipoModelo.toLowerCase().includes(q) ||
            o.diagnostico.toLowerCase().includes(q)
          );
        });
    return sortOrdersByPriority(base);
  }, [serviceOrders, searchTerm]);

  const activeCustomer = useMemo(() => {
    if (!selectedKey) return null;
    return (
      customerProfiles.find(
        (c) => c.key === selectedKey || c.name.toLowerCase() === selectedKey
      ) || null
    );
  }, [customerProfiles, selectedKey]);

  const buildCustomerWhatsAppUrl = (cust: CustomerProfile, tx?: Transaction) => {
    const cleanPhone = (cust.phone || '').replace(/\D/g, '');
    const phoneWithCountry = cleanPhone.length === 9 ? `51${cleanPhone}` : cleanPhone;

    const text = tx
      ? `Hola *${cust.name}*, te escribimos de *${storeName}* respecto a tu servicio *${tx.code}* (${tx.concepto}) del ${tx.fecha}.`
      : `Hola *${cust.name}*, te saludamos de *${storeName}* Servicio Técnico y Ventas.`;

    return phoneWithCountry
      ? `https://wa.me/${phoneWithCountry}?text=${encodeURIComponent(text)}`
      : `https://wa.me/?text=${encodeURIComponent(text)}`;
  };

  const cycleOrderStatus = async (order: ServiceOrder) => {
    if (readOnly || !onUpdateOrder) return;
    triggerHaptic(30);
    const nextStatus =
      order.estado === 'recibido'
        ? 'listo'
        : order.estado === 'listo'
        ? 'entregado'
        : 'recibido';
    await onUpdateOrder({ ...order, estado: nextStatus });
    if (nextStatus === 'listo') {
      showTempNotice(`Orden ${order.code} marcada como LISTO y enviada abajo.`);
    }
  };

  const handleSaveOrderEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !editingOrder || !onUpdateOrder) return;
    triggerHaptic(50);
    await onUpdateOrder({
      ...editingOrder,
      cliente: editingOrder.cliente.trim() || 'Cliente',
      clienteTelefono: (editingOrder.clienteTelefono || '').trim(),
      equipoModelo: editingOrder.equipoModelo.trim() || editingOrder.tipoEquipo,
      accesorios: editingOrder.accesorios.trim() || 'Sin accesorios',
      diagnostico: editingOrder.diagnostico.trim() || 'Por diagnosticar',
      costoEstimado: Number(editingOrder.costoEstimado) || 0,
      adelanto: Number(editingOrder.adelanto) || 0,
    });
    setEditingOrder(null);
    showTempNotice('¡Orden y datos del cliente actualizados en Firebase!');
  };

  const handleSaveCustomerProfileEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnly || !editingCustomerProfile) return;
    const { originalProfile, newName, newPhone } = editingCustomerProfile;
    const cleanName = newName.trim() || originalProfile.name;
    const cleanPhone = newPhone.trim();

    triggerHaptic(50);

    if (onUpdateOrder) {
      for (const ord of originalProfile.orders) {
        await onUpdateOrder({
          ...ord,
          cliente: cleanName,
          clienteTelefono: cleanPhone,
        });
      }
    }

    if (onUpdateTransaction) {
      for (const tx of originalProfile.records) {
        await onUpdateTransaction({
          ...tx,
          cliente: cleanName,
          clienteTelefono: cleanPhone,
        });
      }
    }

    setSelectedKey(cleanName.toLowerCase());
    setEditingCustomerProfile(null);
    showTempNotice('¡Datos del cliente actualizados en todo su historial!');
  };

  // Delete Customer Handler (Option A: Keep sales in cash register, or Option B: Delete all)
  const handleConfirmDeleteCustomer = async (mode: 'keep_sales' | 'delete_all') => {
    if (readOnly || !deletingCustomer) return;
    triggerHaptic(60);

    // 1. Always delete all service orders belonging to this customer
    if (onDeleteOrder) {
      for (const ord of deletingCustomer.orders) {
        await onDeleteOrder(ord.id || ord.code);
      }
    }

    // 2. Handle customer's sales/transactions according to mode
    if (mode === 'keep_sales' && onUpdateTransaction) {
      for (const tx of deletingCustomer.records) {
        await onUpdateTransaction({
          ...tx,
          cliente: '',
          clienteTelefono: '',
        });
      }
    } else if (mode === 'delete_all' && onDeleteTransaction) {
      for (const tx of deletingCustomer.records) {
        await onDeleteTransaction(tx.id || tx.code);
      }
    }

    if (selectedKey === deletingCustomer.key) {
      setSelectedKey(null);
      if (onClearInitialCustomer) onClearInitialCustomer();
    }
    setDeletingCustomer(null);
    showTempNotice('¡Cliente eliminado correctamente de Firebase!');
  };

  // Reusable Delete Customer Confirmation Modal
  const renderDeleteCustomerModal = () => {
    if (readOnly || !deletingCustomer) return null;
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 max-w-xs w-full shadow-2xl">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Trash2 className="w-4 h-4 text-rose-400" />
              <span>¿Eliminar a {deletingCustomer.name}?</span>
            </h3>
            <button
              type="button"
              onClick={() => setDeletingCustomer(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <p className="text-xs text-slate-300 mb-3 leading-relaxed">
            Este cliente tiene <strong>{deletingCustomer.orderCount} orden(es)</strong> y{' '}
            <strong>{deletingCustomer.records.length} venta(s)</strong>. Elige cómo deseas
            eliminarlo:
          </p>

          <div className="flex flex-col gap-2">
            <button
              type="button"
              onClick={() => handleConfirmDeleteCustomer('keep_sales')}
              className="w-full py-2.5 px-3 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl text-left transition-colors cursor-pointer"
            >
              1. Quitar Cliente y sus Órdenes (Conservar dinero de ventas en Caja)
            </button>

            <button
              type="button"
              onClick={() => handleConfirmDeleteCustomer('delete_all')}
              className="w-full py-2.5 px-3 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-xl text-left transition-colors cursor-pointer"
            >
              2. Eliminar Cliente, Órdenes y Ventas por completo
            </button>

            <button
              type="button"
              onClick={() => setDeletingCustomer(null)}
              className="w-full py-1.5 text-xs text-slate-400 hover:text-white font-semibold mt-1 cursor-pointer"
            >
              Cancelar
            </button>
          </div>
        </div>
      </div>
    );
  };

  // Reusable Edit Order Modal
  const renderEditOrderModal = () => {
    if (readOnly || !editingOrder) return null;
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 sm:p-5 max-w-sm w-full shadow-2xl my-auto">
          <div className="flex items-center justify-between pb-2.5 border-b border-slate-800 mb-3">
            <div>
              <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                <Edit2 className="w-3.5 h-3.5 text-amber-400" />
                <span>Editar Orden {editingOrder.code}</span>
              </h3>
              <p className="text-[11px] text-slate-400">
                Corrige datos del cliente, celular, equipo o diagnóstico
              </p>
            </div>
            <button
              type="button"
              onClick={() => setEditingOrder(null)}
              className="text-slate-400 hover:text-white p-1 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveOrderEdit} className="flex flex-col gap-2.5">
            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-sky-400 uppercase block mb-1">
                  Nombre del Cliente
                </label>
                <input
                  type="text"
                  required
                  value={editingOrder.cliente}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, cliente: e.target.value })
                  }
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-emerald-400 uppercase block mb-1">
                  Celular / WhatsApp
                </label>
                <input
                  type="tel"
                  value={editingOrder.clienteTelefono || ''}
                  onChange={(e) =>
                    setEditingOrder({ ...editingOrder, clienteTelefono: e.target.value })
                  }
                  placeholder="Ej: 987654321"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-semibold focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Tipo de Equipo
                </label>
                <select
                  value={editingOrder.tipoEquipo}
                  onChange={(e) =>
                    setEditingOrder({
                      ...editingOrder,
                      tipoEquipo: e.target.value as DeviceType,
                    })
                  }
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                >
                  {DEVICE_TYPES.map((dt) => (
                    <option key={dt} value={dt}>
                      {dt}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Estado de Orden
                </label>
                <select
                  value={editingOrder.estado}
                  onChange={(e) =>
                    setEditingOrder({
                      ...editingOrder,
                      estado: e.target.value as ServiceOrder['estado'],
                    })
                  }
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                >
                  <option value="recibido">RECIBIDO (Prioridad Arriba)</option>
                  <option value="listo">LISTO (Pasa Abajo)</option>
                  <option value="entregado">ENTREGADO (Pasa Abajo)</option>
                </select>
              </div>
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                Marca / Modelo / Serie
              </label>
              <input
                type="text"
                value={editingOrder.equipoModelo}
                onChange={(e) =>
                  setEditingOrder({ ...editingOrder, equipoModelo: e.target.value })
                }
                className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                Accesorios que deja
              </label>
              <input
                type="text"
                value={editingOrder.accesorios}
                onChange={(e) =>
                  setEditingOrder({ ...editingOrder, accesorios: e.target.value })
                }
                className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                Falla Reportada / Diagnóstico
              </label>
              <textarea
                rows={2}
                required
                value={editingOrder.diagnostico}
                onChange={(e) =>
                  setEditingOrder({ ...editingOrder, diagnostico: e.target.value })
                }
                className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500 resize-none"
              />
            </div>

            <div className="grid grid-cols-2 gap-2">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Presupuesto ({currency})
                </label>
                <input
                  type="number"
                  step="any"
                  value={editingOrder.costoEstimado}
                  onChange={(e) =>
                    setEditingOrder({
                      ...editingOrder,
                      costoEstimado: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold focus:outline-none focus:border-sky-500"
                />
              </div>
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Adelanto ({currency})
                </label>
                <input
                  type="number"
                  step="any"
                  value={editingOrder.adelanto}
                  onChange={(e) =>
                    setEditingOrder({
                      ...editingOrder,
                      adelanto: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-bold focus:outline-none focus:border-sky-500"
                />
              </div>
            </div>

            <div className="flex items-center justify-end gap-2 mt-2 pt-2 border-t border-slate-800">
              <button
                type="button"
                onClick={() => setEditingOrder(null)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-amber-500 hover:bg-amber-400 text-slate-950 text-xs font-black rounded-xl cursor-pointer"
              >
                Guardar Cambios
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // Reusable Edit Customer Profile Modal
  const renderEditCustomerModal = () => {
    if (readOnly || !editingCustomerProfile) return null;
    return (
      <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-center justify-center p-4">
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 max-w-xs w-full shadow-2xl">
          <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-3">
            <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
              <Edit2 className="w-3.5 h-3.5 text-sky-400" />
              <span>Editar Datos del Cliente</span>
            </h3>
            <button
              type="button"
              onClick={() => setEditingCustomerProfile(null)}
              className="text-slate-400 hover:text-white cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleSaveCustomerProfileEdit} className="flex flex-col gap-3">
            <div>
              <label className="text-[11px] font-bold text-slate-400 block mb-1">
                Nombre del Cliente
              </label>
              <input
                type="text"
                required
                value={editingCustomerProfile.newName}
                onChange={(e) =>
                  setEditingCustomerProfile({
                    ...editingCustomerProfile,
                    newName: e.target.value,
                  })
                }
                className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-sky-500"
              />
            </div>

            <div>
              <label className="text-[11px] font-bold text-slate-400 block mb-1">
                Celular / WhatsApp
              </label>
              <input
                type="tel"
                value={editingCustomerProfile.newPhone}
                onChange={(e) =>
                  setEditingCustomerProfile({
                    ...editingCustomerProfile,
                    newPhone: e.target.value,
                  })
                }
                placeholder="Ej: 987654321"
                className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-bold focus:outline-none focus:border-sky-500"
              />
            </div>

            <div className="flex items-center justify-end gap-2 mt-1">
              <button
                type="button"
                onClick={() => setEditingCustomerProfile(null)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                type="submit"
                className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl cursor-pointer"
              >
                Actualizar Cliente
              </button>
            </div>
          </form>
        </div>
      </div>
    );
  };

  // Detailed Customer Expediente View
  if (activeCustomer) {
    return (
      <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
        {/* Top Bar */}
        <div className="p-4 border-b border-slate-900 bg-slate-900/60 sticky top-0 z-10 backdrop-blur-md">
          <div className="flex items-center justify-between mb-2">
            <button
              onClick={() => {
                setSelectedKey(null);
                if (onClearInitialCustomer) onClearInitialCustomer();
              }}
              className="flex items-center gap-1.5 text-xs font-bold text-sky-400 hover:text-sky-300 cursor-pointer"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Volver al Directorio</span>
            </button>

            {readOnly && (
              <span className="text-[10px] font-bold text-amber-300 bg-amber-950/70 border border-amber-800/70 px-2 py-0.5 rounded-lg flex items-center gap-1">
                <Eye className="w-3 h-3" />
                <span>Solo Visualización</span>
              </span>
            )}
          </div>

          <div className="flex items-start justify-between gap-2">
            <div>
              <div className="flex items-center gap-1.5 flex-wrap">
                <h2 className="text-base font-bold text-white leading-tight">
                  {activeCustomer.name}
                </h2>
                {!readOnly && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        setEditingCustomerProfile({
                          originalProfile: activeCustomer,
                          newName: activeCustomer.name,
                          newPhone: activeCustomer.phone || '',
                        })
                      }
                      className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-sky-300 border border-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      title="Corregir nombre o celular del cliente"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingCustomer(activeCustomer)}
                      className="px-2 py-0.5 bg-rose-950/70 hover:bg-rose-900 text-rose-300 border border-rose-800/70 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                      title="Eliminar cliente"
                    >
                      <Trash2 className="w-3 h-3" />
                      <span>Eliminar</span>
                    </button>
                  </>
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2 mt-1 text-xs text-slate-400">
                {activeCustomer.phone ? (
                  <span className="flex items-center gap-1 text-emerald-400 font-medium">
                    <Phone className="w-3 h-3" />
                    {activeCustomer.phone}
                  </span>
                ) : (
                  <span className="text-rose-400 text-[11px]">Sin celular registrado</span>
                )}
                <span>· {activeCustomer.visitCount} registro(s)</span>
              </div>
            </div>

            {activeCustomer.phone && (
              <a
                href={buildCustomerWhatsAppUrl(activeCustomer)}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-1.5 px-3 py-1.5 bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold rounded-xl shadow-md transition-colors cursor-pointer shrink-0 no-underline"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>WhatsApp</span>
              </a>
            )}
          </div>

          {statusNotice && (
            <div className="mt-2 py-1.5 px-3 rounded-xl bg-emerald-950/90 border border-emerald-800 text-emerald-300 text-xs font-semibold flex items-center justify-between">
              <span>{statusNotice}</span>
              <Check className="w-3.5 h-3.5 text-emerald-400" />
            </div>
          )}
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

          {/* Customer's Service Orders (PDFs) - Sorted with 'recibido' on top */}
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
                    className={`bg-slate-900 border rounded-2xl p-3.5 flex flex-col gap-2 ${
                      ord.estado === 'recibido'
                        ? 'border-amber-700/80'
                        : 'border-slate-800 opacity-85'
                    }`}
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

                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={readOnly}
                          onClick={() => cycleOrderStatus(ord)}
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full border ${
                            readOnly ? 'cursor-default' : 'cursor-pointer'
                          } ${
                            ord.estado === 'entregado'
                              ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                              : ord.estado === 'listo'
                              ? 'bg-sky-950 text-sky-300 border-sky-700'
                              : 'bg-amber-950 text-amber-300 border-amber-700'
                          }`}
                        >
                          {ord.estado.toUpperCase()}
                        </button>
                        {!readOnly && (
                          <button
                            type="button"
                            onClick={() => setEditingOrder(ord)}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Editar orden o datos del cliente"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Editar</span>
                          </button>
                        )}
                      </div>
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

                    <div className="flex items-center justify-between pt-1.5 border-t border-slate-800/80 gap-1.5">
                      <a
                        href={buildServiceOrderWhatsAppUrl(ord, currency, storeName, customOrderText, activeLocal)}
                        target="_blank"
                        rel="noopener noreferrer"
                        onClick={() => {
                          triggerHaptic(40);
                          downloadServiceOrderPDF(ord, currency, storeName, customOrderText, activeLocal);
                          showTempNotice('PDF descargado y WhatsApp del cliente abierto.');
                        }}
                        className="flex-1 py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer no-underline"
                      >
                        <MessageCircle className="w-3.5 h-3.5" />
                        <span>WhatsApp + PDF</span>
                      </a>
                      <button
                        type="button"
                        onClick={() => shareServiceOrderPDF(ord, currency, storeName, customOrderText, activeLocal)}
                        className="py-1.5 px-2.5 bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                      >
                        <Share2 className="w-3 h-3" />
                        <span>Compartir</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => downloadServiceOrderPDF(ord, currency, storeName, customOrderText, activeLocal)}
                        className="py-1.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                      >
                        <FileText className="w-3 h-3 text-sky-400" />
                        <span>PDF</span>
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
                        Por: <strong className="text-slate-200">{tx.tecnicoNombre}</strong> (
                        {tx.metodoPago})
                      </span>
                      <a
                        href={buildCustomerWhatsAppUrl(activeCustomer, tx)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="text-emerald-400 hover:text-emerald-300 font-bold flex items-center gap-1 cursor-pointer no-underline"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>WhatsApp</span>
                      </a>
                    </div>
                  </div>
                ))}
              </div>
            </>
          )}
        </div>

        {renderEditOrderModal()}
        {renderEditCustomerModal()}
        {renderDeleteCustomerModal()}
      </div>
    );
  }

  // Count how many pending ('recibido') vs completed ('listo'/'entregado') orders exist
  const pendingOrdersCount = filteredOrders.filter((o) => o.estado === 'recibido').length;

  // Main Directory View (Toggle between Expediente de Clientes & Órdenes de Ingreso PDF)
  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
      {/* Header & Sub-tab Switcher */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/40 sticky top-0 z-10 backdrop-blur-md">
        <div className="flex items-center justify-between mb-2.5">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white tracking-tight">
                Clientes y Órdenes de Ingreso
              </h2>
              {readOnly && (
                <span className="text-[10px] font-bold text-amber-300 bg-amber-950/70 border border-amber-800/70 px-2 py-0.5 rounded-lg flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  <span>Solo Lectura</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {customerProfiles.length} clientes · {pendingOrdersCount} orden(es) RECIBIDO
              con prioridad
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

        {statusNotice && (
          <div className="mb-2 py-1.5 px-3 rounded-xl bg-emerald-950/90 border border-emerald-800 text-emerald-300 text-xs font-semibold flex items-center justify-between">
            <span>{statusNotice}</span>
            <Check className="w-3.5 h-3.5 text-emerald-400" />
          </div>
        )}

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
                Al crear una Orden de Ingreso o al finalizar una venta, agrega el nombre del
                cliente para ver aquí todo su historial.
              </p>
            </div>
          ) : (
            filteredCustomers.map((cust) => (
              <div
                key={cust.key}
                className="w-full bg-slate-900/90 hover:bg-slate-900 border border-slate-800 hover:border-sky-700/70 rounded-2xl p-3.5 transition-all flex items-center justify-between gap-2 group"
              >
                <button
                  type="button"
                  onClick={() => setSelectedKey(cust.key)}
                  className="flex items-start gap-3 min-w-0 flex-1 text-left cursor-pointer"
                >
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
                      {cust.phone ? (
                        <span className="text-emerald-400 font-medium">{cust.phone}</span>
                      ) : (
                        <span className="text-slate-500">Sin celular</span>
                      )}
                      {cust.devices.length > 0 && (
                        <span className="text-slate-300 truncate max-w-[150px]">
                          · {cust.devices[0]}
                        </span>
                      )}
                    </div>
                  </div>
                </button>

                <div className="text-right shrink-0 flex items-center gap-1">
                  {!readOnly && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          setEditingCustomerProfile({
                            originalProfile: cust,
                            newName: cust.name,
                            newPhone: cust.phone || '',
                          })
                        }
                        className="p-1.5 text-slate-400 hover:text-sky-400 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer"
                        title="Editar nombre o celular del cliente"
                      >
                        <Edit2 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingCustomer(cust)}
                        className="p-1.5 text-slate-400 hover:text-rose-400 bg-slate-950 border border-slate-800 rounded-lg cursor-pointer"
                        title="Eliminar cliente"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </>
                  )}
                  <button
                    type="button"
                    onClick={() => setSelectedKey(cust.key)}
                    className="flex items-center gap-1 cursor-pointer text-right pl-1"
                  >
                    <div>
                      <span className="text-xs font-black text-emerald-400 block">
                        {currency} {cust.totalSpent.toFixed(2)}
                      </span>
                      <span className="text-[10px] text-slate-400 block">
                        {cust.lastVisit}
                      </span>
                    </div>
                    <ChevronRight className="w-4 h-4 text-slate-500 group-hover:text-sky-400" />
                  </button>
                </div>
              </div>
            ))
          )
        ) : /* ÓRDENES DE INGRESO PDF LIST (PRIORIDAD: RECIBIDO ARRIBA, LISTO/ENTREGADO ABAJO) */
        filteredOrders.length === 0 ? (
          <div className="text-center py-12 px-4 bg-slate-900/40 border border-slate-800/80 rounded-2xl">
            <ClipboardList className="w-9 h-9 mx-auto mb-2 text-amber-400 opacity-80" />
            <p className="text-xs font-bold text-slate-200">
              No hay órdenes de ingreso registradas
            </p>
            <p className="text-[11px] text-slate-400 mt-1">
              Usa el botón "+ Orden PDF" o desde la pantalla Registrar para recepcionar
              laptops, impresoras o PCs.
            </p>
          </div>
        ) : (
          filteredOrders.map((ord, idx) => {
            const isFirstCompleted =
              ord.estado !== 'recibido' &&
              (idx === 0 || filteredOrders[idx - 1].estado === 'recibido');

            return (
              <React.Fragment key={ord.id || ord.code}>
                {idx === 0 && ord.estado === 'recibido' && (
                  <div className="text-[10px] font-black uppercase tracking-wider text-amber-400 px-1 flex items-center gap-1.5">
                    <Clock className="w-3 h-3" />
                    <span>Prioridad en Taller — Equipos Recibidos</span>
                  </div>
                )}

                {isFirstCompleted && (
                  <div className="text-[10px] font-black uppercase tracking-wider text-sky-400 px-1 pt-2 border-t border-slate-800/80 flex items-center gap-1.5">
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Equipos Listos / Entregados (Almacenados Abajo)</span>
                  </div>
                )}

                <div
                  className={`bg-slate-900 border rounded-2xl p-3.5 flex flex-col gap-2 transition-all ${
                    ord.estado === 'recibido'
                      ? 'border-amber-700/70 shadow-md shadow-amber-950/20'
                      : 'border-slate-800/90 opacity-85'
                  }`}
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

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={readOnly}
                        onClick={() => cycleOrderStatus(ord)}
                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full border flex items-center gap-1 ${
                          readOnly ? 'cursor-default' : 'cursor-pointer'
                        } ${
                          ord.estado === 'entregado'
                            ? 'bg-emerald-950 text-emerald-300 border-emerald-700'
                            : ord.estado === 'listo'
                            ? 'bg-sky-950 text-sky-300 border-sky-700'
                            : 'bg-amber-950 text-amber-300 border-amber-700'
                        }`}
                        title={
                          readOnly
                            ? 'Estado actual'
                            : 'Toca para cambiar estado (Al marcar LISTO baja automáticamente)'
                        }
                      >
                        {ord.estado === 'entregado' ? (
                          <CheckCircle2 className="w-3 h-3" />
                        ) : (
                          <Clock className="w-3 h-3" />
                        )}
                        <span>{ord.estado.toUpperCase()}</span>
                      </button>

                      {!readOnly && (
                        <>
                          <button
                            type="button"
                            onClick={() => setEditingOrder(ord)}
                            className="px-2 py-0.5 bg-slate-800 hover:bg-slate-700 text-amber-300 border border-slate-700 rounded-lg text-[10px] font-bold flex items-center gap-1 cursor-pointer"
                            title="Editar cliente, celular, equipo o diagnóstico"
                          >
                            <Edit2 className="w-3 h-3" />
                            <span>Editar</span>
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
                        </>
                      )}
                    </div>
                  </div>

                  <div>
                    <div className="flex items-center justify-between">
                      <h4 className="text-xs font-bold text-white">
                        👤 {ord.cliente}{' '}
                        {ord.clienteTelefono ? (
                          <span className="text-emerald-400">({ord.clienteTelefono})</span>
                        ) : (
                          <span className="text-rose-400 text-[10px]">(Sin celular)</span>
                        )}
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
                    <a
                      href={buildServiceOrderWhatsAppUrl(ord, currency, storeName, customOrderText, activeLocal)}
                      target="_blank"
                      rel="noopener noreferrer"
                      onClick={() => {
                        triggerHaptic(40);
                        downloadServiceOrderPDF(ord, currency, storeName, customOrderText, activeLocal);
                        showTempNotice('PDF descargado y WhatsApp del cliente abierto.');
                      }}
                      className="flex-1 py-1.5 px-2.5 bg-emerald-600 hover:bg-emerald-500 text-white text-[11px] font-bold rounded-xl flex items-center justify-center gap-1 cursor-pointer no-underline"
                    >
                      <MessageCircle className="w-3.5 h-3.5" />
                      <span>WhatsApp + PDF</span>
                    </a>
                    <button
                      type="button"
                      onClick={() => shareServiceOrderPDF(ord, currency, storeName, customOrderText, activeLocal)}
                      className="py-1.5 px-2.5 bg-sky-600 hover:bg-sky-500 text-white text-[11px] font-bold rounded-xl flex items-center gap-1 cursor-pointer"
                    >
                      <Share2 className="w-3.5 h-3.5" />
                      <span>Compartir</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => downloadServiceOrderPDF(ord, currency, storeName, customOrderText, activeLocal)}
                      className="py-1.5 px-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-[11px] font-bold rounded-xl flex items-center gap-1 border border-slate-700 cursor-pointer"
                    >
                      <FileText className="w-3.5 h-3.5 text-sky-400" />
                      <span>PDF</span>
                    </button>
                  </div>
                </div>
              </React.Fragment>
            );
          })
        )}
      </div>

      {renderEditOrderModal()}
      {renderEditCustomerModal()}
      {renderDeleteCustomerModal()}
    </div>
  );
};
