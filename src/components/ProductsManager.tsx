import React, { useMemo, useState } from 'react';
import { Product, Transaction } from '../types';
import { normalizeProductName } from '../utils/storage';
import { triggerHaptic } from '../utils/audioFeedback';
import {
  Package,
  Plus,
  Search,
  Edit2,
  Trash2,
  AlertTriangle,
  Sparkles,
  QrCode,
  Check,
  X,
  ArrowUpRight,
} from 'lucide-react';

interface ProductsManagerProps {
  products: Product[];
  transactions: Transaction[];
  currency: string;
  localCode: string;
  defaultStockThreshold?: number;
  readOnly?: boolean;
  onSaveProduct: (product: Product) => Promise<void>;
  onAdjustStock: (productId: string, delta: number) => Promise<void>;
  onDeleteProduct: (productId: string) => Promise<void>;
  onSellProductQuick?: (product: Product) => void;
}

interface VoiceSuggestion {
  key: string;
  name: string;
  count: number;
  mostFrequentPrice: number;
  totalAmount: number;
  lastDate: string;
}

export const ProductsManager: React.FC<ProductsManagerProps> = ({
  products,
  transactions,
  currency,
  localCode,
  defaultStockThreshold = 3,
  readOnly = false,
  onSaveProduct,
  onAdjustStock,
  onDeleteProduct,
  onSellProductQuick,
}) => {
  const [search, setSearch] = useState('');
  const [onlyLowStock, setOnlyLowStock] = useState(false);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [editingProduct, setEditingProduct] = useState<Product | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  // Form states
  const [name, setName] = useState('');
  const [code, setCode] = useState('');
  const [price, setPrice] = useState('');
  const [note, setNote] = useState('');
  const [category, setCategory] = useState('');
  const [controlarStock, setControlarStock] = useState(false);
  const [stock, setStock] = useState('0');
  const [stockMinimo, setStockMinimo] = useState(String(defaultStockThreshold));
  const [formError, setFormError] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => setToast(null), 2600);
  };

  // Flujo 1: "Por ordenar" (Voice/unlinked income sales grouped by frequency)
  const voiceSuggestions = useMemo<VoiceSuggestion[]>(() => {
    const linkedIds = new Set(products.map((p) => p.id));
    const linkedNames = new Set(products.map((p) => normalizeProductName(p.name)));

    const groups = new Map<
      string,
      {
        rawName: string;
        count: number;
        total: number;
        lastDate: string;
        priceFreq: Map<number, number>;
      }
    >();

    for (const tx of transactions) {
      if (tx.tipo !== 'ingreso') continue;
      if (tx.productId && linkedIds.has(tx.productId)) continue;
      const cleaned = (tx.concepto || '').trim();
      if (!cleaned) continue;
      const key = normalizeProductName(cleaned);
      if (!key || key.length < 2) continue;
      if (linkedNames.has(key)) continue;

      const existing = groups.get(key) || {
        rawName: cleaned,
        count: 0,
        total: 0,
        lastDate: tx.fecha || '',
        priceFreq: new Map<number, number>(),
      };

      const qty = Number(tx.cantidad) || 1;
      const unitPrice = qty > 0 ? Math.round((Number(tx.monto) / qty) * 100) / 100 : Number(tx.monto);

      existing.count += 1;
      existing.total += Number(tx.monto) || 0;
      if ((tx.fecha || '') > existing.lastDate) existing.lastDate = tx.fecha || '';
      existing.priceFreq.set(unitPrice, (existing.priceFreq.get(unitPrice) || 0) + 1);
      groups.set(key, existing);
    }

    const list: VoiceSuggestion[] = [];
    groups.forEach((val, key) => {
      let bestPrice = 0;
      let bestCount = -1;
      val.priceFreq.forEach((freq, p) => {
        if (freq > bestCount) {
          bestCount = freq;
          bestPrice = p;
        }
      });
      list.push({
        key,
        name: val.rawName,
        count: val.count,
        mostFrequentPrice: bestPrice,
        totalAmount: val.total,
        lastDate: val.lastDate,
      });
    });

    return list.sort((a, b) => b.count - a.count || b.totalAmount - a.totalAmount).slice(0, 12);
  }, [products, transactions]);

  const filteredProducts = useMemo(() => {
    const q = search.trim().toLowerCase();
    return products.filter((p) => {
      if (p.active === false) return false;
      if (onlyLowStock && (!p.controlarStock || p.stock > p.stockMinimo)) return false;
      if (!q) return true;
      return (
        p.name.toLowerCase().includes(q) ||
        (p.code || '').toLowerCase().includes(q) ||
        (p.note || '').toLowerCase().includes(q) ||
        (p.category || '').toLowerCase().includes(q)
      );
    });
  }, [products, search, onlyLowStock]);

  const lowStockCount = useMemo(
    () => products.filter((p) => p.active !== false && p.controlarStock && p.stock <= p.stockMinimo).length,
    [products]
  );

  const openNewForm = (prefill?: { name?: string; price?: number }) => {
    triggerHaptic(25);
    setEditingProduct(null);
    setName(prefill?.name || '');
    setCode('');
    setPrice(prefill?.price !== undefined && prefill.price > 0 ? String(prefill.price) : '');
    setNote('');
    setCategory('');
    setControlarStock(false);
    setStock('0');
    setStockMinimo(String(defaultStockThreshold));
    setFormError(null);
    setIsFormOpen(true);
  };

  const openEditForm = (p: Product) => {
    triggerHaptic(25);
    setEditingProduct(p);
    setName(p.name);
    setCode(p.code || '');
    setPrice(String(p.price));
    setNote(p.note || '');
    setCategory(p.category || '');
    setControlarStock(Boolean(p.controlarStock));
    setStock(String(p.stock ?? 0));
    setStockMinimo(String(p.stockMinimo ?? defaultStockThreshold));
    setFormError(null);
    setIsFormOpen(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = name.trim();
    const numPrice = parseFloat(price);
    if (!cleanName) {
      setFormError('Ingresa el nombre del producto o servicio.');
      return;
    }
    if (isNaN(numPrice) || numPrice < 0) {
      setFormError('Ingresa un precio válido (0 o mayor).');
      return;
    }

    const numStock = parseFloat(stock) || 0;
    const numMin = Math.max(0, parseFloat(stockMinimo) || defaultStockThreshold);
    const now = new Date().toISOString();

    const product: Product = {
      id: editingProduct
        ? editingProduct.id
        : `prod_${localCode}_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
      localId: localCode,
      name: cleanName,
      normalizedName: normalizeProductName(cleanName),
      code: code.trim(),
      price: Math.round(numPrice * 100) / 100,
      note: note.trim(),
      category: category.trim(),
      controlarStock,
      stock: numStock,
      stockMinimo: numMin,
      active: true,
      createdAt: editingProduct?.createdAt || now,
      updatedAt: now,
    };

    triggerHaptic(45);
    await onSaveProduct(product);
    setIsFormOpen(false);
    showToast(editingProduct ? 'Producto actualizado' : `Agregado: ${cleanName}`);
  };

  const handleQuickStock = async (productId: string, delta: number) => {
    triggerHaptic(20);
    await onAdjustStock(productId, delta);
  };

  return (
    <div className="flex flex-col h-full bg-slate-950 text-slate-100 overflow-y-auto pb-6">
      {/* Header */}
      <div className="p-4 border-b border-slate-900 bg-slate-900/50 sticky top-0 z-10 backdrop-blur-md">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-base font-bold text-white flex items-center gap-1.5">
              <Package className="w-4 h-4 text-sky-400" />
              <span>Productos / Catálogo</span>
            </h2>
            <p className="text-[11px] text-slate-400">
              {products.length} SKU(s){lowStockCount > 0 ? ` · ${lowStockCount} stock bajo` : ' · Stock opcional'}
            </p>
          </div>
          {!readOnly && (
            <button
              type="button"
              onClick={() => openNewForm()}
              className="flex items-center gap-1 px-3 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl shadow cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Nuevo</span>
            </button>
          )}
        </div>

        {/* Search + Low Stock Filter */}
        <div className="mt-2.5 flex items-center gap-2">
          <div className="relative flex-1">
            <Search className="w-3.5 h-3.5 text-slate-500 absolute left-3 top-2.5" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Buscar nombre, código/QR o nota..."
              className="w-full bg-slate-950 border border-slate-800 rounded-xl pl-8 pr-3 py-2 text-xs text-white focus:outline-none focus:border-sky-500"
            />
          </div>
          <button
            type="button"
            onClick={() => setOnlyLowStock(!onlyLowStock)}
            className={`px-2.5 py-2 rounded-xl text-[11px] font-bold border flex items-center gap-1 cursor-pointer shrink-0 ${
              onlyLowStock
                ? 'bg-amber-500/20 border-amber-500 text-amber-300'
                : 'bg-slate-950 border-slate-800 text-slate-400'
            }`}
            title="Filtrar productos con stock bajo"
          >
            <AlertTriangle className="w-3.5 h-3.5" />
            <span>{lowStockCount}</span>
          </button>
        </div>

        {toast && (
          <div className="mt-2 py-1.5 px-3 rounded-xl bg-emerald-950/90 border border-emerald-700 text-emerald-300 text-xs font-semibold flex items-center justify-between">
            <span>{toast}</span>
            <Check className="w-3.5 h-3.5" />
          </div>
        )}
      </div>

      <div className="p-4 flex flex-col gap-3 max-w-md mx-auto w-full">
        {/* Flujo 1: Por ordenar (Voice sales not yet linked to a SKU) */}
        {!readOnly && voiceSuggestions.length > 0 && !search && !onlyLowStock && (
          <div className="bg-slate-900/90 border border-amber-700/50 rounded-2xl p-3">
            <div className="flex items-center justify-between mb-2">
              <span className="text-[11px] font-bold text-amber-400 uppercase tracking-wide flex items-center gap-1">
                <Sparkles className="w-3.5 h-3.5" />
                <span>Por ordenar (Voz → Productos)</span>
              </span>
              <span className="text-[10px] text-slate-400">
                {voiceSuggestions.length} frecuente(s)
              </span>
            </div>
            <div className="flex flex-col gap-1.5">
              {voiceSuggestions.slice(0, 6).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => openNewForm({ name: item.name, price: item.mostFrequentPrice })}
                  className="w-full text-left bg-slate-950 hover:bg-slate-800/90 border border-slate-800 rounded-xl px-3 py-2 flex items-center justify-between gap-2 transition-colors cursor-pointer"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-bold text-white truncate">{item.name}</p>
                    <p className="text-[10px] text-slate-400">
                      {item.count} venta(s) por voz · Últ.: {item.lastDate || 'reciente'}
                    </p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="text-xs font-black text-emerald-400">
                      {currency} {item.mostFrequentPrice.toFixed(2)}
                    </span>
                    <span className="text-[10px] font-bold text-amber-300 bg-amber-950/90 border border-amber-700/60 px-2 py-0.5 rounded-lg">
                      Crear
                    </span>
                  </div>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Product List */}
        {filteredProducts.length === 0 ? (
          <div className="bg-slate-900/50 border border-dashed border-slate-800 rounded-2xl p-6 text-center">
            <Package className="w-8 h-8 text-slate-600 mx-auto mb-2" />
            <p className="text-xs font-bold text-slate-300">
              {onlyLowStock
                ? 'Sin alertas de stock bajo'
                : search
                ? 'No hay coincidencias'
                : 'Aún no hay productos creados'}
            </p>
            <p className="text-[11px] text-slate-500 mt-1">
              {voiceSuggestions.length > 0
                ? 'Toca cualquier venta frecuente de arriba para convertirla en producto.'
                : 'Crea tus productos frecuentes o sigue cobrando por voz sin pausas.'}
            </p>
          </div>
        ) : (
          <div className="flex flex-col gap-2.5">
            {filteredProducts.map((p) => {
              const isLow = p.controlarStock && p.stock <= p.stockMinimo;
              return (
                <div
                  key={p.id}
                  className={`bg-slate-900/90 border rounded-2xl p-3 flex flex-col gap-2 ${
                    isLow ? 'border-amber-600/80' : 'border-slate-800'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 flex-wrap">
                        <h3 className="text-xs font-bold text-white truncate">{p.name}</h3>
                        {isLow && (
                          <span className="text-[9px] font-black uppercase text-amber-300 bg-amber-950 border border-amber-600/70 px-1.5 py-0.5 rounded flex items-center gap-0.5">
                            <AlertTriangle className="w-2.5 h-2.5" />
                            Stock bajo
                          </span>
                        )}
                      </div>
                      <div className="flex items-center gap-2 text-[10px] text-slate-400 mt-0.5 flex-wrap">
                        {p.code && (
                          <span className="font-mono text-sky-300 flex items-center gap-0.5">
                            <QrCode className="w-2.5 h-2.5" />
                            {p.code}
                          </span>
                        )}
                        {p.note && <span>{p.note}</span>}
                        {!p.controlarStock && (
                          <span className="text-slate-500">Sin controlar stock</span>
                        )}
                      </div>
                    </div>
                    <div className="text-right shrink-0">
                      <span className="text-sm font-black text-emerald-400 block leading-tight">
                        {currency} {p.price.toFixed(2)}
                      </span>
                      {p.controlarStock && (
                        <span
                          className={`text-[11px] font-bold ${
                            isLow ? 'text-amber-400' : 'text-sky-300'
                          }`}
                        >
                          Stock: {p.stock}
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Quick Stock + Action Buttons */}
                  <div className="flex items-center justify-between gap-1.5 flex-wrap pt-1 border-t border-slate-800/70">
                    {p.controlarStock && !readOnly ? (
                      <div className="flex items-center gap-1">
                        {[-1, 1, 5, 12].map((delta) => (
                          <button
                            key={delta}
                            type="button"
                            onClick={() => handleQuickStock(p.id, delta)}
                            className={`px-2 py-1 rounded-lg text-[10px] font-black border cursor-pointer ${
                              delta < 0
                                ? 'bg-rose-950/70 hover:bg-rose-900 border-rose-800 text-rose-300'
                                : 'bg-slate-800 hover:bg-slate-700 border-slate-700 text-sky-300'
                            }`}
                          >
                            {delta > 0 ? `+${delta}` : delta}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <span />
                    )}

                    <div className="flex items-center gap-1">
                      {onSellProductQuick && (
                        <button
                          type="button"
                          onClick={() => {
                            triggerHaptic(30);
                            onSellProductQuick(p);
                          }}
                          className="px-2 py-1 bg-emerald-600 hover:bg-emerald-500 text-white text-[10px] font-bold rounded-lg flex items-center gap-0.5 cursor-pointer"
                        >
                          <span>Cobrar</span>
                          <ArrowUpRight className="w-3 h-3" />
                        </button>
                      )}
                      {!readOnly && (
                        <>
                          <button
                            type="button"
                            onClick={() => openEditForm(p)}
                            className="p-1.5 bg-slate-800 hover:bg-slate-700 text-slate-300 rounded-lg cursor-pointer"
                            title="Editar producto"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            onClick={() =>
                              setConfirmDeleteId(confirmDeleteId === p.id ? null : p.id)
                            }
                            className="p-1.5 bg-slate-800 hover:bg-rose-950 text-slate-400 hover:text-rose-400 rounded-lg cursor-pointer"
                            title="Eliminar producto"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {confirmDeleteId === p.id && !readOnly && (
                    <div className="bg-rose-950/60 border border-rose-800 rounded-xl p-2 flex items-center justify-between gap-2 text-[11px]">
                      <span className="text-rose-200 font-semibold">¿Eliminar "{p.name}"?</span>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2 py-1 bg-slate-800 text-slate-300 rounded-lg font-bold cursor-pointer"
                        >
                          No
                        </button>
                        <button
                          type="button"
                          onClick={async () => {
                            await onDeleteProduct(p.id);
                            setConfirmDeleteId(null);
                            showToast('Producto eliminado');
                          }}
                          className="px-2 py-1 bg-rose-600 text-white rounded-lg font-bold cursor-pointer"
                        >
                          Sí
                        </button>
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Add / Edit Product Modal */}
      {isFormOpen && (
        <div className="fixed inset-0 z-50 bg-black/80 backdrop-blur-sm flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="bg-slate-900 border border-slate-800 w-full max-w-sm rounded-t-3xl sm:rounded-2xl p-5 shadow-2xl max-h-[90vh] overflow-y-auto">
            <div className="flex items-center justify-between pb-3 border-b border-slate-800 mb-3">
              <h3 className="text-sm font-bold text-white">
                {editingProduct ? 'Editar Producto' : 'Nuevo Producto / SKU'}
              </h3>
              <button
                type="button"
                onClick={() => setIsFormOpen(false)}
                className="p-1 text-slate-400 hover:text-white cursor-pointer"
              >
                <X className="w-5 h-5" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="flex flex-col gap-3">
              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Nombre
                </label>
                <input
                  type="text"
                  required
                  maxLength={160}
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Ej. Tinta Epson 544 Negra / Gaseosa 500ml"
                  className="w-full bg-slate-950 text-white border border-slate-800 rounded-xl px-3 py-2 text-xs font-semibold focus:outline-none focus:border-sky-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Precio ({currency})
                  </label>
                  <input
                    type="number"
                    step="any"
                    required
                    value={price}
                    onChange={(e) => setPrice(e.target.value)}
                    placeholder="0.00"
                    className="w-full bg-slate-950 text-emerald-400 font-black border border-slate-800 rounded-xl px-3 py-2 text-sm focus:outline-none focus:border-emerald-500"
                  />
                </div>
                <div>
                  <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                    Código / QR (Opcional)
                  </label>
                  <input
                    type="text"
                    maxLength={80}
                    value={code}
                    onChange={(e) => setCode(e.target.value)}
                    placeholder="SKU o barra"
                    className="w-full bg-slate-950 text-white font-mono border border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-sky-500"
                  />
                </div>
              </div>

              <div>
                <label className="text-[10px] font-bold text-slate-400 uppercase block mb-1">
                  Nota opcional (Talla, color, compatibilidad...)
                </label>
                <input
                  type="text"
                  maxLength={250}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  placeholder="Opcional — dejar vacío si no aplica"
                  className="w-full bg-slate-950 text-slate-200 border border-slate-800 rounded-xl px-3 py-2 text-xs focus:outline-none focus:border-sky-500"
                />
              </div>

              {/* Optional Stock Toggle */}
              <div className="bg-slate-950 border border-slate-800 rounded-2xl p-3 flex flex-col gap-2.5">
                <div className="flex items-center justify-between">
                  <div>
                    <span className="text-xs font-bold text-white block">Controlar stock</span>
                    <span className="text-[10px] text-slate-400">
                      Descuenta automáticamente al vender
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setControlarStock(!controlarStock)}
                    className={`px-3 py-1 rounded-lg text-[11px] font-bold cursor-pointer transition-colors ${
                      controlarStock
                        ? 'bg-sky-600 text-white'
                        : 'bg-slate-800 text-slate-400'
                    }`}
                  >
                    {controlarStock ? 'Activado' : 'No'}
                  </button>
                </div>

                {controlarStock && (
                  <div className="grid grid-cols-2 gap-2 pt-1 border-t border-slate-800">
                    <div>
                      <label className="text-[10px] font-semibold text-slate-400 block mb-1">
                        Stock actual
                      </label>
                      <input
                        type="number"
                        step="any"
                        value={stock}
                        onChange={(e) => setStock(e.target.value)}
                        className="w-full bg-slate-900 text-white border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                      />
                    </div>
                    <div>
                      <label className="text-[10px] font-semibold text-slate-400 block mb-1">
                        Alerta mínimo
                      </label>
                      <input
                        type="number"
                        min="0"
                        step="1"
                        value={stockMinimo}
                        onChange={(e) => setStockMinimo(e.target.value)}
                        className="w-full bg-slate-900 text-amber-300 border border-slate-700 rounded-lg px-2.5 py-1.5 text-xs font-bold"
                      />
                    </div>
                  </div>
                )}
              </div>

              {formError && (
                <p className="text-xs text-rose-400 bg-rose-950/70 border border-rose-800 rounded-xl px-3 py-2 text-center">
                  {formError}
                </p>
              )}

              <div className="flex items-center justify-end gap-2 mt-1">
                <button
                  type="button"
                  onClick={() => setIsFormOpen(false)}
                  className="px-3 py-2 text-xs text-slate-400 hover:text-white cursor-pointer"
                >
                  Cancelar
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 bg-sky-600 hover:bg-sky-500 text-white text-xs font-bold rounded-xl cursor-pointer"
                >
                  Guardar Producto
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
