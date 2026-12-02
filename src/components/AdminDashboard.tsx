import React, { useState, useMemo } from 'react';
import { Transaction, User } from '../types';
import {
  TrendingUp,
  TrendingDown,
  Wallet,
  Calendar,
  Users,
  PieChart,
  ArrowDownRight,
  ArrowUpRight,
  ChevronRight,
  FileSpreadsheet,
  ExternalLink,
} from 'lucide-react';

interface AdminDashboardProps {
  transactions: Transaction[];
  users: User[];
  currency: string;
  onNavigateToHistory: () => void;
  onOpenSheetsModal?: () => void;
  spreadsheetUrl?: string;
}

type PeriodFilter = 'semana' | 'mes' | 'hoy' | 'todos';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  transactions,
  users,
  currency,
  onNavigateToHistory,
  onOpenSheetsModal,
  spreadsheetUrl,
}) => {
  const [period, setPeriod] = useState<PeriodFilter>('semana');

  // Filter transactions based on selected period
  const filteredTransactions = useMemo(() => {
    const now = new Date();
    const todayStr = now.toISOString().split('T')[0];

    return transactions.filter((tx) => {
      if (period === 'todos') return true;
      if (period === 'hoy') return tx.fecha === todayStr;

      const txDate = new Date(tx.fecha + 'T12:00:00');

      if (period === 'semana') {
        // Last 7 days or current week (Monday to Sunday)
        const dayOfWeek = now.getDay() || 7; // Monday is 1, Sunday is 7
        const startOfWeek = new Date(now);
        startOfWeek.setDate(now.getDate() - dayOfWeek + 1);
        startOfWeek.setHours(0, 0, 0, 0);

        return txDate >= startOfWeek;
      }

      if (period === 'mes') {
        // Current month
        return (
          txDate.getFullYear() === now.getFullYear() &&
          txDate.getMonth() === now.getMonth()
        );
      }

      return true;
    });
  }, [transactions, period]);

  // Financial Totals
  const { totalIngresos, totalEgresos, balanceNeto, countIngresos, countEgresos } = useMemo(() => {
    let ingresos = 0;
    let egresos = 0;
    let cIng = 0;
    let cEgr = 0;

    for (const tx of filteredTransactions) {
      if (tx.tipo === 'ingreso') {
        ingresos += tx.monto;
        cIng++;
      } else {
        egresos += tx.monto;
        cEgr++;
      }
    }

    return {
      totalIngresos: ingresos,
      totalEgresos: egresos,
      balanceNeto: ingresos - egresos,
      countIngresos: cIng,
      countEgresos: cEgr,
    };
  }, [filteredTransactions]);

  // Breakdown by Technician
  const technicianStats = useMemo(() => {
    const statsMap: Record<
      string,
      { id: string; name: string; ingresos: number; egresos: number; count: number; color: string }
    > = {};

    users.forEach((u) => {
      statsMap[u.id] = {
        id: u.id,
        name: u.name,
        ingresos: 0,
        egresos: 0,
        count: 0,
        color: u.color,
      };
    });

    filteredTransactions.forEach((tx) => {
      if (!statsMap[tx.tecnicoId]) {
        statsMap[tx.tecnicoId] = {
          id: tx.tecnicoId,
          name: tx.tecnicoNombre,
          ingresos: 0,
          egresos: 0,
          count: 0,
          color: '#0284c7',
        };
      }

      if (tx.tipo === 'ingreso') {
        statsMap[tx.tecnicoId].ingresos += tx.monto;
      } else {
        statsMap[tx.tecnicoId].egresos += tx.monto;
      }
      statsMap[tx.tecnicoId].count += 1;
    });

    return Object.values(statsMap).sort((a, b) => b.ingresos - a.ingresos);
  }, [filteredTransactions, users]);

  // Breakdown by Category
  const categoryStats = useMemo(() => {
    const map: Record<string, { total: number; count: number; tipo: string }> = {};

    filteredTransactions.forEach((tx) => {
      const cat = tx.categoria || 'Otros';
      if (!map[cat]) {
        map[cat] = { total: 0, count: 0, tipo: tx.tipo };
      }
      map[cat].total += tx.monto;
      map[cat].count += 1;
    });

    return Object.entries(map).sort((a, b) => b[1].total - a[1].total);
  }, [filteredTransactions]);

  // Daily Breakdown for the week (Monday to Sunday)
  const daysOfWeek = ['Lun', 'Mar', 'Mié', 'Jue', 'Vie', 'Sáb', 'Dom'];
  const dailyData = useMemo(() => {
    const map = [0, 0, 0, 0, 0, 0, 0].map(() => ({ ingresos: 0, egresos: 0 }));

    filteredTransactions.forEach((tx) => {
      const d = new Date(tx.fecha + 'T12:00:00');
      const dayIndex = (d.getDay() + 6) % 7; // Monday = 0, Sunday = 6
      if (tx.tipo === 'ingreso') {
        map[dayIndex].ingresos += tx.monto;
      } else {
        map[dayIndex].egresos += tx.monto;
      }
    });

    const maxVal = Math.max(
      1,
      ...map.map((m) => Math.max(m.ingresos, m.egresos))
    );

    return { map, maxVal };
  }, [filteredTransactions]);

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
      {/* Top Bar: Title & Period Switcher */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/40">
        <div className="flex items-center justify-between mb-3">
          <div>
            <h2 className="text-base font-bold text-white tracking-tight">Cuentas y Balance</h2>
            <p className="text-[11px] text-slate-400">Resumen financiero de la tienda de cómputo</p>
          </div>
          <button
            onClick={onOpenSheetsModal}
            className="flex items-center gap-1.5 px-2 py-1 bg-emerald-950/70 hover:bg-emerald-900 text-emerald-400 text-[11px] font-semibold rounded-lg border border-emerald-800/60 transition-colors cursor-pointer"
            title="Ver estado y configuración de Google Sheets"
          >
            <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
            <span>Nube Sheets</span>
          </button>
        </div>

        {/* Period Selector Tabs */}
        <div className="grid grid-cols-4 gap-1 p-1 bg-slate-900 rounded-xl border border-slate-800">
          {(
            [
              { key: 'semana', label: 'Esta Semana' },
              { key: 'mes', label: 'Este Mes' },
              { key: 'hoy', label: 'Hoy' },
              { key: 'todos', label: 'Todo' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.key}
              onClick={() => setPeriod(tab.key)}
              className={`py-1.5 text-xs font-bold rounded-lg transition-all text-center ${
                period === tab.key
                  ? 'bg-sky-600 text-white shadow-sm'
                  : 'text-slate-400 hover:text-slate-200'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <div className="p-4 flex flex-col gap-4 max-w-md mx-auto w-full">
        {/* Google Sheets Real-Time Live Access Card */}
        {spreadsheetUrl && (
          <a
            href={spreadsheetUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="flex items-center justify-between p-3.5 bg-gradient-to-r from-emerald-950/80 via-slate-900 to-slate-900 border border-emerald-700/60 hover:border-emerald-500 rounded-2xl shadow-lg transition-all group cursor-pointer"
          >
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center shadow-md shadow-emerald-950/60 group-hover:scale-105 transition-transform">
                <FileSpreadsheet className="w-5 h-5" />
              </div>
              <div>
                <div className="flex items-center gap-1.5">
                  <h3 className="text-xs font-bold text-white group-hover:text-emerald-300 transition-colors">
                    Abrir Google Sheet en Tiempo Real
                  </h3>
                  <span className="w-2 h-2 rounded-full bg-emerald-400 animate-pulse" />
                </div>
                <p className="text-[11px] text-slate-400">Ver todas las filas registradas y cuentas en vivo</p>
              </div>
            </div>
            <ExternalLink className="w-4 h-4 text-emerald-400 group-hover:translate-x-0.5 transition-transform shrink-0" />
          </a>
        )}

        {/* Main KPI Cards Grid */}
        <div className="grid grid-cols-2 gap-3">
          {/* Ingresos Totales */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 shadow-sm">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Ingresos</span>
              <div className="w-6 h-6 rounded-lg bg-emerald-950 flex items-center justify-center text-emerald-400">
                <ArrowDownRight className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-emerald-400 tracking-tight">
              {currency} {totalIngresos.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-slate-400 mt-1 block">
              {countIngresos} ventas/servicios
            </span>
          </div>

          {/* Egresos Totales */}
          <div className="bg-slate-900 border border-slate-800 rounded-2xl p-3.5 shadow-sm">
            <div className="flex items-center justify-between text-slate-400 mb-1">
              <span className="text-[11px] font-bold uppercase tracking-wider">Egresos / Gastos</span>
              <div className="w-6 h-6 rounded-lg bg-rose-950 flex items-center justify-center text-rose-400">
                <ArrowUpRight className="w-4 h-4" />
              </div>
            </div>
            <p className="text-xl font-black text-rose-400 tracking-tight">
              {currency} {totalEgresos.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </p>
            <span className="text-[10px] text-slate-400 mt-1 block">
              {countEgresos} salidas registradas
            </span>
          </div>
        </div>

        {/* Balance Neto (Caja) Banner */}
        <div
          className={`p-4 rounded-2xl border shadow-md flex items-center justify-between ${
            balanceNeto >= 0
              ? 'bg-gradient-to-r from-sky-950/70 to-emerald-950/50 border-sky-800/60'
              : 'bg-rose-950/60 border-rose-800/80'
          }`}
        >
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-slate-900 flex items-center justify-center text-sky-400 shadow-inner">
              <Wallet className="w-5 h-5" />
            </div>
            <div>
              <span className="text-[11px] font-bold uppercase tracking-wider text-slate-300">
                Balance Neto en Caja
              </span>
              <p
                className={`text-2xl font-black tracking-tight ${
                  balanceNeto >= 0 ? 'text-emerald-300' : 'text-rose-400'
                }`}
              >
                {balanceNeto >= 0 ? '+' : ''}
                {currency} {balanceNeto.toLocaleString('es-PE', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-bold text-slate-400 bg-slate-900/80 px-2 py-1 rounded-lg border border-slate-800">
            {period === 'semana' ? 'Semana' : period === 'mes' ? 'Mes' : period === 'hoy' ? 'Hoy' : 'Total'}
          </span>
        </div>

        {/* Daily Activity Chart (Week Overview) */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-sky-400" />
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">Actividad Diaria</h3>
            </div>
            <div className="flex items-center gap-3 text-[10px] text-slate-400 font-medium">
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-emerald-500 inline-block" />
                Ingresos
              </span>
              <span className="flex items-center gap-1">
                <span className="w-2 h-2 rounded-full bg-rose-500 inline-block" />
                Egresos
              </span>
            </div>
          </div>

          {/* Bar Columns */}
          <div className="grid grid-cols-7 gap-1.5 h-28 items-end pt-2 pb-1 border-b border-slate-800">
            {dailyData.map.map((day, idx) => {
              const ingPct = (day.ingresos / dailyData.maxVal) * 100;
              const egrPct = (day.egresos / dailyData.maxVal) * 100;

              return (
                <div key={idx} className="flex flex-col items-center h-full justify-end gap-1">
                  <div className="w-full flex items-end justify-center gap-0.5 h-20">
                    {/* Ingreso Bar */}
                    <div
                      className="w-2.5 bg-emerald-500 rounded-t transition-all duration-300"
                      style={{ height: `${Math.max(4, ingPct)}%` }}
                      title={`Ingreso: ${currency} ${day.ingresos}`}
                    />
                    {/* Egreso Bar */}
                    {day.egresos > 0 && (
                      <div
                        className="w-2 bg-rose-500 rounded-t transition-all duration-300"
                        style={{ height: `${Math.max(4, egrPct)}%` }}
                        title={`Egreso: ${currency} ${day.egresos}`}
                      />
                    )}
                  </div>
                  <span className="text-[10px] font-semibold text-slate-400">{daysOfWeek[idx]}</span>
                </div>
              );
            })}
          </div>
        </div>

        {/* Performance by Technician */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center justify-between mb-3">
            <div className="flex items-center gap-1.5">
              <Users className="w-4 h-4 text-sky-400" />
              <h3 className="text-xs font-bold text-white uppercase tracking-wider">
                Rendimiento por Técnico
              </h3>
            </div>
            <span className="text-[11px] text-slate-400">{technicianStats.length} trabajadores</span>
          </div>

          <div className="flex flex-col gap-2.5">
            {technicianStats.map((tech) => {
              const share = totalIngresos > 0 ? (tech.ingresos / totalIngresos) * 100 : 0;

              return (
                <div key={tech.id} className="bg-slate-950/70 border border-slate-800/80 rounded-xl p-3">
                  <div className="flex items-center justify-between mb-1.5">
                    <div className="flex items-center gap-2">
                      <div
                        className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold text-white shadow-sm"
                        style={{ backgroundColor: tech.color }}
                      >
                        {tech.name.charAt(0)}
                      </div>
                      <div>
                        <h4 className="text-xs font-bold text-slate-200 leading-tight">{tech.name}</h4>
                        <span className="text-[10px] text-slate-400">{tech.count} movimientos</span>
                      </div>
                    </div>

                    <div className="text-right">
                      <span className="text-xs font-black text-emerald-400 block leading-tight">
                        {currency} {tech.ingresos.toFixed(2)}
                      </span>
                      {tech.egresos > 0 && (
                        <span className="text-[10px] font-semibold text-rose-400 block">
                          -{currency} {tech.egresos.toFixed(2)} egreso
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Progress bar of revenue contribution */}
                  <div className="w-full bg-slate-800 h-1.5 rounded-full overflow-hidden mt-1">
                    <div
                      className="h-full rounded-full transition-all duration-300"
                      style={{
                        width: `${share}%`,
                        backgroundColor: tech.color,
                      }}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Breakdown by Category */}
        <div className="bg-slate-900 border border-slate-800 rounded-2xl p-4 shadow-sm">
          <div className="flex items-center gap-1.5 mb-3">
            <PieChart className="w-4 h-4 text-sky-400" />
            <h3 className="text-xs font-bold text-white uppercase tracking-wider">
              Ventas y Servicios por Categoría
            </h3>
          </div>

          <div className="grid grid-cols-1 gap-2">
            {categoryStats.map(([category, data]) => (
              <div
                key={category}
                className="flex items-center justify-between p-2.5 bg-slate-950/60 rounded-xl border border-slate-800/60"
              >
                <div>
                  <span className="text-xs font-bold text-slate-200 block">{category}</span>
                  <span className="text-[10px] text-slate-400">{data.count} operaciones</span>
                </div>
                <span className="text-xs font-black text-slate-200">
                  {currency} {data.total.toFixed(2)}
                </span>
              </div>
            ))}
          </div>
        </div>

        {/* View Full History Shortcut */}
        <button
          onClick={onNavigateToHistory}
          className="w-full py-3 bg-slate-900 hover:bg-slate-800 border border-slate-800 rounded-xl text-xs font-bold text-sky-400 flex items-center justify-center gap-1.5 transition-colors cursor-pointer"
        >
          <span>Ver Detalle de Todos los Registros</span>
          <ChevronRight className="w-4 h-4" />
        </button>
      </div>
    </div>
  );
};
