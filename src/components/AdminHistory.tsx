import React, { useState, useMemo } from 'react';
import { Transaction, User, PaymentMethod, Role } from '../types';
import { exportEnhancedCSV } from '../utils/backupService';
import {
  downloadTransactionsReportPDF,
  buildAccountingReportWhatsAppText,
} from '../utils/orderPdfGenerator';
import { triggerHaptic } from '../utils/audioFeedback';
import {
  Search,
  Filter,
  Download,
  FileText,
  Trash2,
  Edit2,
  CheckCircle2,
  ArrowDownRight,
  ArrowUpRight,
  X,
  Check,
  RefreshCw,
  Calendar,
  Eye,
  Users,
  MessageCircle,
  Copy,
  Share2,
} from 'lucide-react';

interface AdminHistoryProps {
  transactions: Transaction[];
  users: User[];
  currency: string;
  storeName?: string;
  readOnly?: boolean;
  onUpdateTransaction: (tx: Transaction) => void;
  onDeleteTransaction: (id: string) => void;
  onSyncAll?: () => Promise<string>;
  onSelectCustomer?: (customerName: string) => void;
}

function getLocalISODate(d = new Date()): string {
  const year = d.getFullYear();
  const month = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}

export const AdminHistory: React.FC<AdminHistoryProps> = ({
  transactions,
  users,
  currency,
  storeName = 'Mi Negocio',
  readOnly = false,
  onUpdateTransaction,
  onDeleteTransaction,
  onSyncAll,
  onSelectCustomer,
}) => {
  const [searchTerm, setSearchTerm] = useState('');
  const [filterType, setFilterType] = useState<'all' | 'ingreso' | 'egreso'>('all');
  const [selectedTech, setSelectedTech] = useState<string>('all');
  const [dateFrom, setDateFrom] = useState<string>('');
  const [dateTo, setDateTo] = useState<string>('');
  const [activePreset, setActivePreset] = useState<
    'all' | 'today' | 'week' | 'month' | 'custom'
  >('all');

  const [editingTx, setEditingTx] = useState<Transaction | null>(null);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [isSyncing, setIsSyncing] = useState(false);
  const [syncStatusMsg, setSyncStatusMsg] = useState<string | null>(null);

  // Mobile-friendly Report Export & Preview Modal ('pdf' | 'excel' | null)
  const [reportModalType, setReportModalType] = useState<'pdf' | 'excel' | null>(null);
  const [copiedTableSuccess, setCopiedTableSuccess] = useState(false);

  const applyDatePreset = (preset: 'all' | 'today' | 'week' | 'month') => {
    triggerHaptic(25);
    setActivePreset(preset);
    const today = new Date();
    const todayStr = getLocalISODate(today);

    if (preset === 'all') {
      setDateFrom('');
      setDateTo('');
    } else if (preset === 'today') {
      setDateFrom(todayStr);
      setDateTo(todayStr);
    } else if (preset === 'week') {
      const weekAgo = new Date(today);
      weekAgo.setDate(today.getDate() - 6);
      setDateFrom(getLocalISODate(weekAgo));
      setDateTo(todayStr);
    } else if (preset === 'month') {
      const firstOfMonth = new Date(today.getFullYear(), today.getMonth(), 1);
      setDateFrom(getLocalISODate(firstOfMonth));
      setDateTo(todayStr);
    }
  };

  // Transactions filtered by Date Range + Search + Type (before technician filter, to compute per-staff breakdown)
  const dateAndSearchFiltered = useMemo(() => {
    return transactions.filter((tx) => {
      if (dateFrom && tx.fecha < dateFrom) return false;
      if (dateTo && tx.fecha > dateTo) return false;
      if (filterType !== 'all' && tx.tipo !== filterType) return false;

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
  }, [transactions, dateFrom, dateTo, filterType, searchTerm]);

  // Final filtered list (including selected Technician or Admin)
  const filteredList = useMemo(() => {
    if (selectedTech === 'all') return dateAndSearchFiltered;
    const selectedUserObj = users.find((u) => u.id === selectedTech);
    return dateAndSearchFiltered.filter(
      (tx) =>
        tx.tecnicoId === selectedTech ||
        (selectedUserObj &&
          tx.tecnicoNombre.toLowerCase() === selectedUserObj.name.toLowerCase())
    );
  }, [dateAndSearchFiltered, selectedTech, users]);

  // Breakdown of Ingresos, Egresos, and Saldo Neto for EACH Technician and Admin in the selected date range
  const staffBreakdown = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        role: Role;
        ingresos: number;
        egresos: number;
        neto: number;
        count: number;
      }
    >();

    for (const u of users) {
      map.set(u.id, {
        id: u.id,
        name: u.name,
        role: u.role,
        ingresos: 0,
        egresos: 0,
        neto: 0,
        count: 0,
      });
    }

    for (const tx of dateAndSearchFiltered) {
      let entry = map.get(tx.tecnicoId);
      if (!entry) {
        // Match by name if ID changed
        const byName = Array.from(map.values()).find(
          (item) => item.name.toLowerCase() === (tx.tecnicoNombre || '').toLowerCase()
        );
        if (byName) {
          entry = byName;
        } else {
          const fallbackId = tx.tecnicoId || tx.tecnicoNombre || 'otro';
          entry = {
            id: fallbackId,
            name: tx.tecnicoNombre || 'Otro Personal',
            role: 'tecnico',
            ingresos: 0,
            egresos: 0,
            neto: 0,
            count: 0,
          };
          map.set(fallbackId, entry);
        }
      }

      entry.count += 1;
      if (tx.tipo === 'ingreso') {
        entry.ingresos += tx.monto;
      } else {
        entry.egresos += tx.monto;
      }
      entry.neto = entry.ingresos - entry.egresos;
    }

    return Array.from(map.values());
  }, [users, dateAndSearchFiltered]);

  // Accounting Summary for the currently active selection (Date Range + Selected Técnico/Admin)
  const periodSummary = useMemo(() => {
    let ingresos = 0;
    let egresos = 0;
    for (const tx of filteredList) {
      if (tx.tipo === 'ingreso') ingresos += tx.monto;
      else egresos += tx.monto;
    }
    return {
      ingresos,
      egresos,
      neto: ingresos - egresos,
    };
  }, [filteredList]);

  const dateRangeLabel = useMemo(() => {
    if (dateFrom && dateTo) {
      return dateFrom === dateTo ? `Día ${dateFrom}` : `Del ${dateFrom} al ${dateTo}`;
    }
    if (dateFrom) return `Desde ${dateFrom}`;
    if (dateTo) return `Hasta ${dateTo}`;
    return 'Todo el Historial';
  }, [dateFrom, dateTo]);

  const selectedTechName = useMemo(() => {
    if (selectedTech === 'all') return 'Todos (Admins y Técnicos)';
    return users.find((u) => u.id === selectedTech)?.name || 'Personal Seleccionado';
  }, [selectedTech, users]);

  const triggerCSVFileDownloadOrShare = async () => {
    await exportEnhancedCSV(
      filteredList,
      storeName || 'Mi Negocio',
      dateRangeLabel
    );
  };

  const triggerPDFFileDownloadOrShare = async () => {
    await downloadTransactionsReportPDF(filteredList, {
      dateFrom,
      dateTo,
      techName: selectedTechName,
      filterType,
      currency,
      storeName: storeName || 'Mi Negocio',
    });
  };

  const handleExportCSVClick = async () => {
    triggerHaptic(40);
    setCopiedTableSuccess(false);
    setReportModalType('excel');
    await triggerCSVFileDownloadOrShare();
  };

  const handleExportPDFClick = async () => {
    triggerHaptic(40);
    setCopiedTableSuccess(false);
    setReportModalType('pdf');
    await triggerPDFFileDownloadOrShare();
  };

  const handleCopyExcelTableToClipboard = async () => {
    triggerHaptic(40);
    const lines = [
      `REPORTE CONTABLE ${(storeName || 'MI NEGOCIO').toUpperCase()}\t${dateRangeLabel}\tPersonal: ${selectedTechName}`,
      `TOTAL INGRESOS (+)\t${currency} ${periodSummary.ingresos.toFixed(2)}`,
      `TOTAL EGRESOS (-)\t${currency} ${periodSummary.egresos.toFixed(2)}`,
      `SALDO NETO / GANANCIA\t${currency} ${periodSummary.neto.toFixed(2)}`,
      '',
      'CODIGO\tFECHA\tHORA\tTIPO\tCONCEPTO\tMONTO\tMETODO\tPERSONAL\tCLIENTE',
      ...filteredList.map((tx) =>
        [
          tx.code,
          tx.fecha,
          tx.hora,
          tx.tipo.toUpperCase(),
          tx.concepto,
          `${tx.tipo === 'egreso' ? '-' : ''}${tx.monto.toFixed(2)}`,
          tx.metodoPago,
          tx.tecnicoNombre,
          tx.cliente || '',
        ].join('\t')
      ),
    ];

    try {
      await navigator.clipboard.writeText(lines.join('\n'));
      setCopiedTableSuccess(true);
      setTimeout(() => setCopiedTableSuccess(false), 3000);
    } catch {
      // Fallback textarea copy
      const ta = document.createElement('textarea');
      ta.value = lines.join('\n');
      document.body.appendChild(ta);
      ta.select();
      document.execCommand('copy');
      document.body.removeChild(ta);
      setCopiedTableSuccess(true);
      setTimeout(() => setCopiedTableSuccess(false), 3000);
    }
  };

  const reportWhatsAppUrl = useMemo(() => {
    const text = buildAccountingReportWhatsAppText(filteredList, {
      dateFrom,
      dateTo,
      techName: selectedTechName,
      filterType,
      currency,
      storeName: storeName || 'Mi Negocio',
    });
    return `https://wa.me/?text=${encodeURIComponent(text)}`;
  }, [filteredList, dateFrom, dateTo, selectedTechName, filterType, currency, storeName]);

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
      {/* Top Header */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/40">
        <div className="flex items-center justify-between gap-2 mb-3">
          <div>
            <div className="flex items-center gap-2">
              <h2 className="text-base font-bold text-white tracking-tight">
                {readOnly ? 'Historial de Ventas' : 'Historial y Reporte de Cuentas'}
              </h2>
              {readOnly && (
                <span className="text-[10px] font-bold text-amber-300 bg-amber-950/70 border border-amber-800/70 px-2 py-0.5 rounded-lg flex items-center gap-1">
                  <Eye className="w-3 h-3" />
                  <span>Solo Lectura</span>
                </span>
              )}
            </div>
            <p className="text-[11px] text-slate-400">
              {filteredList.length} mov. · {dateRangeLabel} · {selectedTechName}
            </p>
          </div>
          {onSyncAll && (
            <button
              onClick={handleSyncClick}
              disabled={isSyncing}
              className="flex items-center gap-1 px-2.5 py-1.5 bg-slate-900 hover:bg-slate-800 text-sky-300 text-[11px] font-semibold rounded-xl border border-slate-800 transition-colors disabled:opacity-50 cursor-pointer shrink-0"
              title="Actualizar movimientos en tiempo real"
            >
              <RefreshCw
                className={`w-3.5 h-3.5 text-sky-400 ${isSyncing ? 'animate-spin' : ''}`}
              />
              <span>{isSyncing ? '...' : 'Actualizar'}</span>
            </button>
          )}
        </div>

        {/* Status Banner */}
        {syncStatusMsg && (
          <div className="mb-2.5 py-1.5 px-3 rounded-xl bg-emerald-950/90 border border-emerald-800/80 text-emerald-300 text-xs font-medium flex items-center justify-between animate-in fade-in">
            <span>{syncStatusMsg}</span>
            <Check className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
          </div>
        )}

        {/* 1. DATE RANGE SELECTOR (2 FECHAS: DESDE - HASTA) */}
        <div className="bg-slate-900/90 border border-slate-800 rounded-2xl p-3 mb-2.5 flex flex-col gap-2">
          <div className="flex items-center justify-between">
            <span className="text-[11px] font-bold text-sky-400 uppercase tracking-wider flex items-center gap-1.5">
              <Calendar className="w-3.5 h-3.5" />
              <span>1. Fechas para Sacar Cuenta</span>
            </span>
            {(dateFrom || dateTo || selectedTech !== 'all') && (
              <button
                type="button"
                onClick={() => {
                  applyDatePreset('all');
                  setSelectedTech('all');
                }}
                className="text-[10px] font-bold text-amber-400 hover:text-amber-300 underline cursor-pointer"
              >
                Limpiar filtros
              </button>
            )}
          </div>

          {/* Quick Date Presets */}
          <div className="grid grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() => applyDatePreset('today')}
              className={`py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                activePreset === 'today'
                  ? 'bg-sky-600 text-white border-sky-500'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              Hoy
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset('week')}
              className={`py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                activePreset === 'week'
                  ? 'bg-sky-600 text-white border-sky-500'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              7 Días
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset('month')}
              className={`py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                activePreset === 'month'
                  ? 'bg-sky-600 text-white border-sky-500'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              Este Mes
            </button>
            <button
              type="button"
              onClick={() => applyDatePreset('all')}
              className={`py-1 rounded-lg text-[11px] font-bold border transition-colors cursor-pointer ${
                activePreset === 'all'
                  ? 'bg-sky-600 text-white border-sky-500'
                  : 'bg-slate-950 text-slate-400 border-slate-800 hover:text-slate-200'
              }`}
            >
              Todo
            </button>
          </div>

          {/* Two Date Pickers: Desde & Hasta */}
          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="text-[10px] font-semibold text-slate-400 block mb-0.5">
                Desde fecha:
              </label>
              <input
                type="date"
                value={dateFrom}
                onChange={(e) => {
                  setDateFrom(e.target.value);
                  setActivePreset('custom');
                }}
                className="w-full bg-slate-950 text-white text-xs px-2.5 py-1.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
              />
            </div>
            <div>
              <label className="text-[10px] font-semibold text-slate-400 block mb-0.5">
                Hasta fecha:
              </label>
              <input
                type="date"
                value={dateTo}
                onChange={(e) => {
                  setDateTo(e.target.value);
                  setActivePreset('custom');
                }}
                className="w-full bg-slate-950 text-white text-xs px-2.5 py-1.5 rounded-xl border border-slate-800 focus:outline-none focus:border-sky-500 font-medium"
              />
            </div>
          </div>

          {/* 2. STAFF SELECTOR (SELECCIONAR TÉCNICO O ADMIN PARA VER SUS INGRESOS Y EGRESOS) */}
          <div className="pt-2 border-t border-slate-800/80 mt-1">
            <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wider flex items-center gap-1.5 mb-1.5">
              <Users className="w-3.5 h-3.5" />
              <span>2. Seleccionar Técnico o Admin</span>
            </span>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => {
                  triggerHaptic(20);
                  setSelectedTech('all');
                }}
                className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all cursor-pointer ${
                  selectedTech === 'all'
                    ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                    : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                }`}
              >
                Todos ({dateAndSearchFiltered.length})
              </button>

              {staffBreakdown.map((staff) => (
                <button
                  key={staff.id}
                  type="button"
                  onClick={() => {
                    triggerHaptic(20);
                    setSelectedTech(staff.id);
                  }}
                  className={`px-2.5 py-1.5 rounded-xl text-[11px] font-bold border transition-all flex items-center gap-1 cursor-pointer ${
                    selectedTech === staff.id
                      ? 'bg-amber-500 text-slate-950 border-amber-400 shadow'
                      : 'bg-slate-950 text-slate-300 border-slate-800 hover:border-slate-700'
                  }`}
                >
                  <span>{staff.name}</span>
                  <span
                    className={`text-[9px] px-1 py-0.2 rounded ${
                      selectedTech === staff.id
                        ? 'bg-slate-950/20 text-slate-950'
                        : staff.role === 'admin'
                        ? 'bg-amber-950 text-amber-300'
                        : staff.role === 'caja'
                        ? 'bg-emerald-950 text-emerald-300'
                        : 'bg-sky-950 text-sky-300'
                    }`}
                  >
                    {staff.role === 'admin' ? 'Admin' : staff.role === 'caja' ? 'Caja' : 'Téc'}
                  </span>
                </button>
              ))}
            </div>
          </div>
        </div>

        {/* LIVE ACCOUNTING SUMMARY FOR SELECTED PERIOD & SELECTED STAFF */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3 mb-2.5">
          <div className="flex items-center justify-between mb-2">
            <span className="text-[10px] font-black uppercase tracking-wider text-slate-300">
              Cuentas: <strong className="text-amber-300">{selectedTechName}</strong>
            </span>
            <span className="text-[10px] text-slate-400 font-semibold">
              {dateRangeLabel}
            </span>
          </div>

          <div className="grid grid-cols-3 gap-2 mb-2.5">
            <div className="bg-emerald-950/40 border border-emerald-800/60 rounded-xl p-2">
              <span className="text-[9px] font-bold uppercase text-emerald-400 block">
                Ingresos (+)
              </span>
              <span className="text-xs sm:text-sm font-black text-emerald-300">
                {currency} {periodSummary.ingresos.toFixed(2)}
              </span>
            </div>

            <div className="bg-rose-950/40 border border-rose-800/60 rounded-xl p-2">
              <span className="text-[9px] font-bold uppercase text-rose-400 block">
                Egresos (-)
              </span>
              <span className="text-xs sm:text-sm font-black text-rose-300">
                {currency} {periodSummary.egresos.toFixed(2)}
              </span>
            </div>

            <div className="bg-sky-950/50 border border-sky-700/70 rounded-xl p-2">
              <span className="text-[9px] font-bold uppercase text-sky-300 block">
                Saldo Neto
              </span>
              <span
                className={`text-xs sm:text-sm font-black ${
                  periodSummary.neto >= 0 ? 'text-white' : 'text-rose-400'
                }`}
              >
                {periodSummary.neto < 0 ? '-' : ''}
                {currency} {Math.abs(periodSummary.neto).toFixed(2)}
              </span>
            </div>
          </div>

          {/* Per-Staff Summary Table so user sees each Technician & Admin's Ingresos/Egresos */}
          {staffBreakdown.some((s) => s.count > 0) && (
            <div className="bg-slate-950/90 border border-slate-800/90 rounded-xl p-2 mb-2.5">
              <div className="text-[10px] font-bold text-slate-400 uppercase px-1 mb-1 flex items-center justify-between">
                <span>Ingresos y Egresos por Personal</span>
                <span>Toca uno para filtrar</span>
              </div>
              <div className="flex flex-col gap-1">
                {staffBreakdown.map((st) => (
                  <button
                    key={st.id}
                    type="button"
                    onClick={() =>
                      setSelectedTech(selectedTech === st.id ? 'all' : st.id)
                    }
                    className={`w-full text-left px-2 py-1.5 rounded-lg text-[11px] flex items-center justify-between transition-colors cursor-pointer ${
                      selectedTech === st.id
                        ? 'bg-amber-500/20 border border-amber-500/50 text-white'
                        : 'hover:bg-slate-900 text-slate-300'
                    }`}
                  >
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="font-bold truncate">{st.name}</span>
                      <span className="text-[9px] text-slate-400">({st.count})</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0 font-mono text-[10px]">
                      <span className="text-emerald-400 font-bold">
                        +{currency}
                        {st.ingresos.toFixed(0)}
                      </span>
                      <span className="text-rose-400 font-bold">
                        -{currency}
                        {st.egresos.toFixed(0)}
                      </span>
                      <span className="text-sky-300 font-black">
                        ={currency}
                        {st.neto.toFixed(0)}
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            </div>
          )}

          {/* Export Buttons: Excel & PDF */}
          <div className="grid grid-cols-2 gap-2">
            <button
              type="button"
              onClick={handleExportCSVClick}
              disabled={filteredList.length === 0}
              className="py-2.5 px-3 bg-emerald-600 hover:bg-emerald-500 disabled:opacity-40 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 shadow transition-colors cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Exportar Excel</span>
            </button>

            <button
              type="button"
              onClick={handleExportPDFClick}
              disabled={filteredList.length === 0}
              className="py-2.5 px-3 bg-sky-600 hover:bg-sky-500 disabled:opacity-40 text-white text-xs font-bold rounded-xl flex items-center justify-center gap-1.5 shadow transition-colors cursor-pointer"
            >
              <FileText className="w-3.5 h-3.5" />
              <span>Exportar PDF</span>
            </button>
          </div>
        </div>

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

        {/* Filter Pills: Todos / Ingresos / Egresos */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1 text-xs no-scrollbar">
          <button
            onClick={() => setFilterType('all')}
            className={`px-3 py-1 rounded-lg font-semibold shrink-0 transition-colors cursor-pointer ${
              filterType === 'all'
                ? 'bg-sky-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            Todos
          </button>
          <button
            onClick={() => setFilterType('ingreso')}
            className={`px-3 py-1 rounded-lg font-semibold shrink-0 transition-colors flex items-center gap-1 cursor-pointer ${
              filterType === 'ingreso'
                ? 'bg-emerald-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <ArrowDownRight className="w-3 h-3 text-emerald-400" />
            <span>Solo Ingresos</span>
          </button>
          <button
            onClick={() => setFilterType('egreso')}
            className={`px-3 py-1 rounded-lg font-semibold shrink-0 transition-colors flex items-center gap-1 cursor-pointer ${
              filterType === 'egreso'
                ? 'bg-rose-600 text-white'
                : 'bg-slate-900 text-slate-400 hover:text-slate-200 border border-slate-800'
            }`}
          >
            <ArrowUpRight className="w-3 h-3 text-rose-400" />
            <span>Solo Egresos</span>
          </button>
        </div>
      </div>

      {/* Transactions List */}
      <div className="p-4 flex flex-col gap-2.5 max-w-md mx-auto w-full">
        {filteredList.length === 0 ? (
          <div className="text-center py-12 text-slate-500">
            <Filter className="w-8 h-8 mx-auto mb-2 text-slate-600" />
            <p className="text-xs font-semibold">
              No hay movimientos para {selectedTechName} en las fechas seleccionadas.
            </p>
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

                {!readOnly && (
                  <div className="flex items-center gap-1">
                    <button
                      onClick={() => setEditingTx(tx)}
                      className="px-2 py-0.5 text-sky-300 hover:text-white bg-slate-800 hover:bg-slate-700 rounded-lg transition-colors flex items-center gap-1 text-[10px] font-bold cursor-pointer"
                      title="Editar movimiento o datos del cliente"
                    >
                      <Edit2 className="w-3 h-3" />
                      <span>Editar</span>
                    </button>
                    <button
                      onClick={() => setDeletingId(tx.id || tx.code)}
                      className="p-1 text-slate-400 hover:text-rose-400 hover:bg-rose-950/40 rounded transition-colors cursor-pointer"
                      title="Eliminar movimiento"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                )}
              </div>
            </div>
          ))
        )}
      </div>

      {/* MOBILE-PROOF REPORT EXPORT & SHARE MODAL (FOR BOTH EXCEL AND PDF) */}
      {reportModalType && (
        <div className="fixed inset-0 z-50 bg-black/85 backdrop-blur-sm flex items-center justify-center p-3 overflow-y-auto animate-in fade-in duration-150">
          <div className="bg-slate-900 border border-slate-800 rounded-3xl p-4 sm:p-5 max-w-sm w-full shadow-2xl my-auto flex flex-col gap-3">
            <div className="flex items-center justify-between border-b border-slate-800 pb-2.5">
              <div>
                <h3 className="text-sm font-bold text-white flex items-center gap-1.5">
                  {reportModalType === 'pdf' ? (
                    <FileText className="w-4 h-4 text-sky-400" />
                  ) : (
                    <Download className="w-4 h-4 text-emerald-400" />
                  )}
                  <span>
                    Reporte {reportModalType === 'pdf' ? 'PDF' : 'Excel'} Listo
                  </span>
                </h3>
                <p className="text-[11px] text-slate-400">
                  {dateRangeLabel} · {selectedTechName}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportModalType(null)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            {/* Summary Preview inside Modal */}
            <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 text-xs flex flex-col gap-2">
              <div className="grid grid-cols-3 gap-1.5 text-center">
                <div className="bg-emerald-950/50 border border-emerald-800/60 rounded-xl p-1.5">
                  <span className="text-[9px] text-emerald-400 font-bold block">
                    INGRESOS
                  </span>
                  <span className="text-xs font-black text-emerald-300">
                    +{currency} {periodSummary.ingresos.toFixed(2)}
                  </span>
                </div>
                <div className="bg-rose-950/50 border border-rose-800/60 rounded-xl p-1.5">
                  <span className="text-[9px] text-rose-400 font-bold block">
                    EGRESOS
                  </span>
                  <span className="text-xs font-black text-rose-300">
                    -{currency} {periodSummary.egresos.toFixed(2)}
                  </span>
                </div>
                <div className="bg-sky-950/60 border border-sky-700/70 rounded-xl p-1.5">
                  <span className="text-[9px] text-sky-300 font-bold block">
                    NETO
                  </span>
                  <span className="text-xs font-black text-white">
                    {currency} {periodSummary.neto.toFixed(2)}
                  </span>
                </div>
              </div>

              {/* Per-Staff Summary inside Report Modal */}
              <div className="border-t border-slate-800 pt-2">
                <span className="text-[10px] font-bold text-amber-400 uppercase block mb-1">
                  Desglose por Técnico / Admin ({filteredList.length} mov.):
                </span>
                <div className="max-h-28 overflow-y-auto flex flex-col gap-1 pr-1">
                  {staffBreakdown
                    .filter((s) =>
                      selectedTech === 'all' ? s.count > 0 : s.id === selectedTech
                    )
                    .map((st) => (
                      <div
                        key={st.id}
                        className="flex items-center justify-between text-[11px] bg-slate-900 px-2 py-1 rounded-lg"
                      >
                        <span className="font-bold text-slate-200">
                          {st.name} ({st.count})
                        </span>
                        <span className="font-mono text-[10px]">
                          <strong className="text-emerald-400">
                            +{currency}
                            {st.ingresos.toFixed(2)}
                          </strong>{' '}
                          /{' '}
                          <strong className="text-rose-400">
                            -{currency}
                            {st.egresos.toFixed(2)}
                          </strong>{' '}
                          ={' '}
                          <strong className="text-sky-300">
                            {currency}
                            {st.neto.toFixed(2)}
                          </strong>
                        </span>
                      </div>
                    ))}
                </div>
              </div>
            </div>

            {copiedTableSuccess && (
              <div className="bg-emerald-950 border border-emerald-700 text-emerald-300 text-xs py-1.5 px-3 rounded-xl text-center font-bold">
                ¡Tabla copiada! Ya puedes pegarla en Excel o WhatsApp.
              </div>
            )}

            {/* Mobile-Proof Export Actions */}
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => {
                  if (reportModalType === 'pdf') {
                    triggerPDFFileDownloadOrShare();
                  } else {
                    triggerCSVFileDownloadOrShare();
                  }
                }}
                className="w-full py-3 bg-sky-600 hover:bg-sky-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg cursor-pointer"
              >
                <Share2 className="w-4 h-4" />
                <span>
                  Compartir / Guardar Archivo{' '}
                  {reportModalType === 'pdf' ? 'PDF' : 'Excel (.CSV)'} en Celular
                </span>
              </button>

              <a
                href={reportWhatsAppUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full py-3 bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs rounded-xl flex items-center justify-center gap-2 shadow-lg cursor-pointer no-underline"
              >
                <MessageCircle className="w-4 h-4" />
                <span>Enviar Reporte de Cuentas a mi WhatsApp</span>
              </a>

              <button
                type="button"
                onClick={handleCopyExcelTableToClipboard}
                className="w-full py-2.5 bg-slate-800 hover:bg-slate-700 text-slate-200 font-bold text-xs rounded-xl flex items-center justify-center gap-2 border border-slate-700 cursor-pointer"
              >
                <Copy className="w-3.5 h-3.5 text-amber-400" />
                <span>Copiar Tabla para Excel / Google Sheets</span>
              </button>

              <button
                type="button"
                onClick={() => setReportModalType(null)}
                className="w-full py-1.5 text-xs text-slate-400 hover:text-white font-semibold mt-1 cursor-pointer"
              >
                Cerrar
              </button>
            </div>
          </div>
        </div>
      )}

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
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">
                    Monto ({currency})
                  </label>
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
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">
                    Fecha
                  </label>
                  <input
                    type="date"
                    value={editingTx.fecha}
                    onChange={(e) =>
                      setEditingTx({
                        ...editingTx,
                        fecha: e.target.value || editingTx.fecha,
                      })
                    }
                    className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs font-medium focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-400 block mb-1">
                  Concepto / Servicio
                </label>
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
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">
                    Cliente
                  </label>
                  <input
                    type="text"
                    value={editingTx.cliente || ''}
                    onChange={(e) => setEditingTx({ ...editingTx, cliente: e.target.value })}
                    placeholder="Nombre del cliente"
                    className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>
                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">
                    Celular / WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={editingTx.clienteTelefono || ''}
                    onChange={(e) =>
                      setEditingTx({ ...editingTx, clienteTelefono: e.target.value })
                    }
                    placeholder="987654321"
                    className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-2.5 py-1.5 text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[11px] font-medium text-slate-400 block mb-1">
                  Equipo / Serie / Modelo
                </label>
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
                        editingTx.tipo === 'ingreso'
                          ? 'bg-emerald-600 text-white'
                          : 'bg-slate-950 text-slate-400'
                      }`}
                    >
                      Ingreso
                    </button>
                    <button
                      type="button"
                      onClick={() => setEditingTx({ ...editingTx, tipo: 'egreso' })}
                      className={`py-1.5 rounded-lg text-xs font-bold ${
                        editingTx.tipo === 'egreso'
                          ? 'bg-rose-600 text-white'
                          : 'bg-slate-950 text-slate-400'
                      }`}
                    >
                      Egreso
                    </button>
                  </div>
                </div>

                <div>
                  <label className="text-[11px] font-medium text-slate-400 block mb-1">
                    Método de Pago
                  </label>
                  <select
                    value={editingTx.metodoPago}
                    onChange={(e) =>
                      setEditingTx({
                        ...editingTx,
                        metodoPago: e.target.value as PaymentMethod,
                      })
                    }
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
