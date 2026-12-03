import React, { useState, useMemo } from 'react';
import { Transaction, User, PaymentMethod } from '../types';
import { exportTransactionsToCSV } from '../utils/firestoreService';
import { APP_CONFIG } from '../config';
import { triggerHaptic } from '../utils/audioFeedback';
import {
  Search,
  Filter,
  Download,
  Trash2,
  Edit2,
  CheckCircle2,
  ArrowDownRight,
  ArrowUpRight,
  X,
  Check,
  Database,
  RefreshCw,
  ExternalLink,
} from 'lucide-react';

interface AdminHistoryProps {
  transactions: Transaction[];
  users: User[];
  currency: string;
  onUpdateTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onSyncAll?: () => Promise<string>;
  onSelectCustomer?: (customerName: string) => void;
}

export const AdminHistory: React.FC<AdminHistoryProps> = ({
  transactions,
  users,
  currency,
  onUpdateTransaction,
  onDeleteTransaction,
  onSyncAll,
  onSelectCustomer,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'ingreso' | 'egreso'>('all');
  const [selectedTech, setSelectedTech] = useState<string>('all');
  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  // Filtered list
  const filteredList = useMemo(() => {
    return transactions.filter((tx) => {
      if (filterType !== 'all' && tx.tipo !== filterType) return false;
      if (selectedTech !== 'all' && tx.tecnicoId !== selectedTech) return false;

      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        const matchesConcept = tx.concepto.toLowerCase().includes(q);
        const matchesCode = tx.code.toLowerCase().includes(q);
        const matchesCat = tx.categoria.toLowerCase().includes(q);
        const matchesTech = tx.tecnicoNombre.toLowerCase().includes(q);
        const matchesClient = tx.cliente?.toLowerCase().includes(q);
        const matchesPhone = tx.clienteTelefono?.toLowerCase().includes(q);
        const matchesDevice = tx.equipoDetalle?.toLowerCase().includes(q);

        if (
          !matchesConcept &&
          !matchesCode &&
          !matchesCat &&
          !matchesTech &&
          !matchesClient &&
          !matchesPhone &&
          !matchesDevice
        ) {
          return false;
        }
      }

      return true;
    });
  }, [transactions, filterType, selectedTech, searchTerm]);

  const handleExportCSV = () => {
    triggerHaptic(40);
    exportTransactionsToCSV(filteredList, `reporte_compufast_${new Date().toISOString().split('T')[0]}.csv`);
  };

  const handleConfirmDelete = () => {
    if (deletingId) {
      triggerHaptic(60);
      onDeleteTransaction(deletingId);
      setDeletingId(null);
    }
  };

  const handleSaveEdit = (e: React.FormEvent) => {
    e.preventDefault();
    if (editingTx) {
      triggerHaptic(50);
      onUpdateTransaction(editingTx);
      setEditingTx(null);
    }
  };

  const handleSyncClick = async () => {
    if (!onSyncAll) return;
    setIsSyncing(true);
    setSyncStatusMsg(null);
    triggerHaptic(40);
    const msg = await onSyncAll();
    setIsSyncing(false);
    setSyncStatusMsg(msg);
    setTimeout(() => setSyncStatusMsg(null), 3500);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
      {/* Top Header & Search */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/40 sticky top-0 z-10 backdrop-blur-md">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">Historial de Registros</h2>
            <p className="text-[11px] text-slate-400">
              {filteredList.length} de {transactions.length} movimientos en Firebase
            </p>
          </div>
          <div className="flex items-center gap-1.5">
            {onSyncAll && (
              <button
                onClick={handleSyncClick}
                disabled={isSyncing}
                className="flex items-center gap-1.5 px-2.5 py-1.5 bg-sky-950/80 hover:bg-sky-900 text-sky-300 text-xs font-semibold rounded-lg border border-sky-800/80 transition-colors disabled:opacity-50 cursor-pointer"
                title="Sincronizar movimientos con Firebase Cloud"
              >
                <RefreshCw className={`w-3.5 h-3.5 text-sky-400 ${isSyncing ? 'animate-spin' : ''}`} />
                <span>{isSyncing ? '...' : 'Sincronizar'}</span>
              </button>
            )}
            <a
              href={APP_CONFIG.FIREBASE_CONSOLE_URL}
              target="_blank"
              rel="noopener noreferrer"
              className="flex items-center gap-1.5 px-2.5 py-1.5 bg-amber-950/80 hover:bg-amber-900 text-amber-300 text-xs font-semibold rounded-lg border border-amber-800/80 transition-colors"
              title="Abrir consola Firebase en tiempo real"
            >
              <Database className="w-3.5 h-3.5 text-amber-400" />
              <span>Firebase</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-70" />
            </a>
            <button
              onClick={handleExportCSV}
              className="flex items-center gap-1.5 px-2 py-1.5 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold rounded-lg border border-slate-700 transition-colors cursor-pointer"
              title="Descargar reporte en Excel / CSV"
            >
              <Download className="w-3.5 h-3.5 text-emerald-400" />
              <span>Excel</span>
            </button>
          </div>
        </div>

        {/* Sync Status Banner */}
        {syncStatusMsg && (
          <div className="mb-2 py-1.5 px-3 rounded-xl bg-emerald-950/90 border border-emerald-800/80 text-emerald-300 text-xs font-medium flex items-center justify-between animate-in fade-in">
            <span>{syncStatusMsg}</span>
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          </div>
        )}

        {/* Live Search Input */}
        <div className="relative mb-2.5">
          <input
            type="text"
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            placeholder="Buscar por servicio, cliente, equipo, técnico, código..."
            className="w-full bg-slate-950 text-slate-100 text-xs pl-8 pr-3 py-2 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
          />
          <Search className="w-3.5 h-3.5 text-slate-500 absolute left-2.5 top-2.5" />
          {searchTerm && (
            <button
              onClick={() => setSearchTerm('')}
              className="absolute right-2.5 top-2 text-slate-500 hover:text-slate-300"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>

        {/* Filter Pills */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
          <button
            onClick={() => setFilterType('all')}
            className={`px-2.5 py-1 rounded-lg font-semibold shrink-0 transition-colors ${
              filterType === 'all'
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            Todos
          </button>
          <button
            onClick={() => setFilterType('ingreso')}
            className={`px-2.5 py-1 rounded-lg font-semibold shrink-0 transition-colors flex items-center gap-1 ${
              filterType === 'ingreso'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <ArrowDownRight className="w-3 h-3 text-emerald-400" />
            <span>Ingresos</span>
          </button>
          <button
            onClick={() => setFilterType('egreso')}
            className={`px-2.5 py-1 rounded-lg font-semibold shrink-0 transition-colors flex items-center gap-1 ${
              filterType === 'egreso'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <ArrowUpRight className="w-3 h-3 text-rose-400" />
            <span>Egresos</span>
          </button>

          <select
            value={selectedTech}
            onChange={(e) => setSelectedTech(e.target.value)}
            className="bg-slate-900 text-slate-300 text-xs px-2 py-1 rounded-lg border border-slate-800 focus:outline-none shrink-0"
          >
            <option value="all">Todos los técnicos</option>
            {users.map((u) => (
              <option key={u.id} value={u.id}>
                {u.name}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Transactions List */}
      <div className="p-4 flex flex-col gap-2.5 max-w-md mx-auto w-full">
        {filteredList.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            <Filter className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            <p className="text-xs font-semibold">No se encontraron movimientos con los filtros seleccionados.</p>
          </div>
        ) : (
          filteredList.map((tx) => (
            <div
              key={tx.id || tx.code}
              className="bg-slate-900/90 border border-slate-800 rounded-xl p-3 flex flex-col gap-2 hover:border-slate-700 transition-colors"
            >
              {/* Row 1: Code, Date & Time, Sync badge */}
              <div className="flex items-center justify-between text-[11px] text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="font-mono font-bold text-sky-400 bg-slate-950 px-1.5 py-0.5 rounded border border-slate-800">
                    {tx.code}
                  </span>
                  <span>
                    {tx.fecha} · {tx.hora}
                  </span>
                </div>

                <div className="flex items-center gap-1.5">
                  <span
                    className="text-[10px] text-emerald-400 flex items-center gap-0.5"
                    title="Sincronizado en Firebase Cloud"
                  >
                    <CheckCircle2 className="w-3 h-3" />
                    <span>Firebase</span>
                  </span>
                </div>
              </div>

              {/* Row 2: Concept and Amount */}
              <div className="flex items-start justify-between gap-3">
                <div>
                  <h4 className="text-xs font-bold text-white leading-tight">{tx.concepto}</h4>
                  <div className="flex flex-wrap items-center gap-1.5 mt-1 text-[11px] text-slate-400">
                    <span className="text-sky-300 font-medium">{tx.categoria}</span>
                    <span>·</span>
                    <span>{tx.metodoPago}</span>
                  </div>

                  {/* Customer & Device Badge */}
                  {(tx.cliente || tx.clienteTelefono || tx.equipoDetalle) && (
                    <div className="mt-1.5 flex flex-wrap items-center gap-1.5">
                      {(tx.cliente || tx.clienteTelefono) && (
                        <button
                          type="button"
                          onClick={() =>
                            onSelectCustomer &&
                            onSelectCustomer(tx.cliente || tx.clienteTelefono || '')
                          }
                          className="text-[10px] font-bold text-emerald-300 bg-emerald-950/70 hover:bg-emerald-900/80 border border-emerald-800/70 px-2 py-0.5 rounded-md transition-colors cursor-pointer"
                          title="Ver historial completo de este cliente"
                        >
                          👤 {tx.cliente || 'Cliente'}
                          {tx.clienteTelefono ? ` (${tx.clienteTelefono})` : ''}
                        </button>
                      )}
                      {tx.equipoDetalle && (
                        <span className="text-[10px] font-medium text-amber-300 bg-amber-950/60 border border-amber-800/60 px-2 py-0.5 rounded-md">
                          💻 {tx.equipoDetalle}
                        </span>
                      )}
                    </div>
                  )}
                </div>

                <div className="text-right shrink-0">
                  <span
                    className={`text-sm font-black tracking-tight ${
                      tx.tipo === 'ingreso' ? 'text-emerald-400' : 'text-rose-400'
                    }`}
                  >
                    {tx.tipo === 'ingreso' ? '+' : '-'}
                    {currency} {tx.monto.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Row 3: Technician & Action Buttons */}
              <div className="flex items-center justify-between pt-1 border-t border-slate-800/60 mt-0.5 text-[11px]">
                <span className="text-slate-400">
                  Por: <strong className="text-slate-300 font-semibold">{tx.tecnicoNombre}</strong>
                </span>

                <div className="flex items-center gap-1">
                  <button
                    onClick={() => setEditingTx(tx)}
                    className="p-1 text-slate-400 hover:text-sky-400 hover:bg-slate-800 rounded transition-colors cursor-pointer"
                    title="Editar movimiento o agregar cliente"
                  >
                    <Edit2 className="w-3.5 h-3.5" />
                  </button>
                  <button
                    onClick={() => setDeletingId(tx.id || tx.code)}
                    className="p-1 text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 rounded transition-colors cursor-pointer"
                    title="Eliminar movimiento"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </div>
          ))
        )}
      </div>

      {/* Delete Confirmation Dialog */}
      {deletingId && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 max-w-xs w-full shadow-2xl">
            <h3 className="text-sm font-bold text-white mb-2">¿Eliminar este registro?</h3>
            <p className="text-xs text-slate-400 mb-4">
              Esta acción quitará el movimiento de Firebase y del balance de caja.
            </p>
            <div className="flex items-center justify-end gap-2">
              <button
                onClick={() => setDeletingId(null)}
                className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
              >
                Cancelar
              </button>
              <button
                onClick={handleConfirmDelete}
                className="px-3 py-1.5 bg-rose-600 hover:bg-rose-500 text-white text-xs font-bold rounded-lg transition-colors cursor-pointer"
              >
                Sí, eliminar
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit Modal */}
      {editingTx && (
        <div className="fixed inset-0 z-50 bg-black/80 flex items-center justify-center p-4 overflow-y-auto">
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-5 max-w-sm w-full shadow-2xl my-auto">
            <div className="flex items-center justify-between pb-2 border-b border-slate-800 mb-3">
              <h3 className="text-sm font-bold text-white">Editar Registro {editingTx.code}</h3>
              <button onClick={() => setEditingTx(null)} className="text-slate-400 hover:text-white">
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveEdit} className="flex flex-col gap-2.5">
              <div>
                <label className="text-[11px] font-medium text-slate-400 block mb-1">Monto ({currency})</label>
                <input
                  type="number"
                  step="any"
                  required
                  value={editingTx.monto}
                  onChange={(e) =>
                    setEditingTx({
                      ...editingTx,
                      monto: parseFloat(e.target.value) || 0,
                    })
                  }
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-1.5 text-sm font-bold focus:outline-none focus:border-sky-500"
                />
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-400 block mb-1">Concepto / Servicio</label>
                <input
                  type="text"
                  required
                  value={editingTx.concepto}
                  onChange={(e) => setEditingTx({ ...editingTx, concepto: e.target.value })}
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-sky-500 font-medium"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Cliente</label>
                  <input
                    type="text"
                    value={editingTx.cliente || ''}
                    onChange={(e) => setEditingTx({ ...editingTx, cliente: e.target.value })}
                    placeholder="Nombre del cliente"
                    className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Celular / WhatsApp</label>
                  <input
                    type="tel"
                    value={editingTx.clienteTelefono || ''}
                    onChange={(e) => setEditingTx({ ...editingTx, clienteTelefono: e.target.value })}
                    placeholder="987654321"
                    className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-400 block mb-1">Equipo / Serie / Modelo</label>
                <input
                  type="text"
                  value={editingTx.equipoDetalle || ''}
                  onChange={(e) => setEditingTx({ ...editingTx, equipoDetalle: e.target.value })}
                  placeholder="Ej: Laptop Lenovo IdeaPad / Impresora Epson"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Tipo</label>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => setEditingTx({ ...editingTx, tipo: 'ingreso' })}
                      className={`py-1.5 rounded-lg text-xs font-bold ${
                        editingTx.tipo === 'ingreso' ? 'bg-emerald-600 text-white' : 'bg-slate-950 text-slate-400'
                      }`}
                    >
                      Ingreso
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTx({ ...editingTx, tipo: 'egreso' })}
                      className={`py-1.5 rounded-lg text-xs font-bold ${
                        editingTx.tipo === 'egreso' ? 'bg-rose-600 text-white' : 'bg-slate-950 text-slate-400'
                      }`}
                    >
                      Egreso
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">Método de Pago</label>
                  <select
                    value={editingTx.metodoPago}
                    onChange={(e) => setEditingTx({ ...editingTx, metodoPago: e.target.value as PaymentMethod })}
                    className="w-full bg-slate-950 text-slate-200 border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none"
                  >
                    <option value="Efectivo">Efectivo</option>
                    <option value="Yape / Plin">Yape / Plin</option>
                    <option value="Transferencia">Transferencia</option>
                    <option value="Tarjeta">Tarjeta</option>
                  </select>
                </div>
              </div>

              <div className="flex items-center justify-end gap-2 mt-2">
                <button
                  type="button"
                  onClick={() => setEditingTx(null)}
                  className="px-3 py-1.5 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Guardar Cambios
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
