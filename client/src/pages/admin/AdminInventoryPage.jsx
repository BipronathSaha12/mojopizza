import { useEffect, useState } from 'react';
import { AlertTriangle, CheckCircle2, Package, RefreshCw, Save } from 'lucide-react';
import api from '../../services/api';
import { formatINR } from '../../utils/storeBrand';

const CATEGORY_ORDER = [
  { key: 'base', label: 'Pizza Bases' },
  { key: 'sauce', label: 'Sauces' },
  { key: 'cheese', label: 'Cheeses' },
  { key: 'vegetable', label: 'Vegetables' },
];

export default function AdminInventoryPage() {
  const [items, setItems] = useState([]);
  const [drafts, setDrafts] = useState({});
  const [loading, setLoading] = useState(true);
  const [savingId, setSavingId] = useState(null);
  const [error, setError] = useState('');
  const [toast, setToast] = useState('');

  const fetchInventory = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/admin/inventory');
      const list = data.data.items || [];
      setItems(list);
      const nextDrafts = {};
      for (const item of list) {
        nextDrafts[item._id] = {
          stock: item.stock,
          threshold: item.threshold,
          isAvailable: item.isAvailable,
        };
      }
      setDrafts(nextDrafts);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchInventory();
  }, []);

  const updateDraft = (id, field, value) => {
    setDrafts((prev) => ({
      ...prev,
      [id]: {
        ...prev[id],
        [field]: value,
      },
    }));
  };

  const handleSave = async (id) => {
    const draft = drafts[id];
    if (!draft) return;
    setSavingId(id);
    setError('');
    try {
      const { data } = await api.patch(`/admin/inventory/${id}`, {
        stock: Number(draft.stock),
        threshold: Number(draft.threshold),
        isAvailable: Boolean(draft.isAvailable),
      });
      const updated = data.data.item;
      setItems((prev) => prev.map((it) => (it._id === id ? updated : it)));
      setToast(`Updated "${updated.name}" successfully.`);
      setTimeout(() => setToast(''), 2500);
    } catch (err) {
      setError(err.message);
    } finally {
      setSavingId(null);
    }
  };

  const lowStockCount = items.filter((it) => it.stock < it.threshold).length;

  return (
    <div className="floral-pattern-bg min-h-[80vh] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#B91C1C]">
              MOJO Pizza - 2X Toppings Admin
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1F1715]">
              Ingredient Inventory Console
            </h1>
          </div>

          <div className="flex items-center gap-3">
            {lowStockCount > 0 ? (
              <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#FEE2E2] text-[#B91C1C] text-sm font-bold border border-[#FECACA]">
                <AlertTriangle className="w-4 h-4" />
                {lowStockCount} Low-Stock Alert(s)
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl bg-[#DCFCE7] text-[#15803D] text-sm font-bold">
                <CheckCircle2 className="w-4 h-4" />
                All Ingredients Healthy
              </span>
            )}
            <button
              type="button"
              onClick={fetchInventory}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#EADCD0] bg-white hover:bg-[#FAF1E6] text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>

        {toast && (
          <div className="p-3.5 rounded-xl bg-[#DCFCE7] text-[#14532D] text-sm font-semibold">
            {toast}
          </div>
        )}
        {error && (
          <div className="p-3.5 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-sm font-semibold">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-64 rounded-3xl bg-white/70 border border-[#EADCD0] animate-pulse" />
        ) : (
          <div className="space-y-8">
            {CATEGORY_ORDER.map(({ key, label }) => {
              const groupItems = items.filter((it) => it.category === key);
              return (
                <section key={key} className="ornate-card rounded-3xl p-6">
                  <div className="flex items-center gap-2 mb-4 pb-3 border-b border-[#EADCD0]">
                    <Package className="w-5 h-5 text-[#B91C1C]" />
                    <h2 className="font-display text-2xl font-bold text-[#1F1715]">
                      {label} ({groupItems.length})
                    </h2>
                  </div>

                  {/* Mobile Cards */}
                  <div className="md:hidden space-y-3">
                    {groupItems.map((item) => {
                      const isLow = item.stock < item.threshold;
                      const draft = drafts[item._id] || item;
                      return (
                        <div
                          key={item._id}
                          className={`rounded-2xl p-4 border space-y-3 ${
                            isLow
                              ? 'bg-[#FFF5F5] border-[#FECACA]'
                              : 'bg-[#FAF1E6]/50 border-[#EADCD0]'
                          }`}
                        >
                          <div className="flex items-start justify-between gap-2">
                            <div>
                              <p className="font-semibold text-[#1F1715]">{item.name}</p>
                              <p className="text-xs font-bold text-[#6B5B53]">
                                {formatINR(item.pricePaise)}
                              </p>
                            </div>
                            {isLow ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold">
                                <AlertTriangle className="w-3 h-3" />
                                Low Stock
                              </span>
                            ) : (
                              <span className="px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-xs font-bold">
                                In Stock
                              </span>
                            )}
                          </div>
                          <div className="grid grid-cols-3 gap-2 items-end text-xs">
                            <label className="block">
                              <span className="text-[#6B5B53] font-semibold">Stock</span>
                              <input
                                type="number"
                                min={0}
                                value={draft.stock}
                                onChange={(e) =>
                                  updateDraft(item._id, 'stock', e.target.value)
                                }
                                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#EADCD0] bg-white font-semibold"
                              />
                            </label>
                            <label className="block">
                              <span className="text-[#6B5B53] font-semibold">Threshold</span>
                              <input
                                type="number"
                                min={0}
                                value={draft.threshold}
                                onChange={(e) =>
                                  updateDraft(item._id, 'threshold', e.target.value)
                                }
                                className="mt-1 w-full px-2.5 py-2 rounded-lg border border-[#EADCD0] bg-white font-semibold"
                              />
                            </label>
                            <label className="flex items-center gap-2 py-2">
                              <input
                                type="checkbox"
                                checked={Boolean(draft.isAvailable)}
                                onChange={(e) =>
                                  updateDraft(item._id, 'isAvailable', e.target.checked)
                                }
                                className="w-4 h-4 accent-[#B91C1C]"
                              />
                              <span className="font-semibold">Active</span>
                            </label>
                          </div>
                          <button
                            type="button"
                            disabled={savingId === item._id}
                            onClick={() => handleSave(item._id)}
                            className="w-full py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 disabled:opacity-50"
                          >
                            <Save className="w-3.5 h-3.5" />
                            {savingId === item._id ? 'Saving...' : 'Save Changes'}
                          </button>
                        </div>
                      );
                    })}
                  </div>

                  {/* Desktop Table */}
                  <div className="hidden md:block overflow-x-auto">
                    <table className="w-full text-left text-sm">
                      <thead>
                        <tr className="text-xs uppercase tracking-wider text-[#6B5B53] border-b border-[#EADCD0]">
                          <th className="py-3 pr-4">Ingredient</th>
                          <th className="py-3 px-3">Unit Price</th>
                          <th className="py-3 px-3">Status</th>
                          <th className="py-3 px-3">Stock</th>
                          <th className="py-3 px-3">Threshold</th>
                          <th className="py-3 px-3">Available</th>
                          <th className="py-3 pl-3 text-right">Action</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#F1E6DC]">
                        {groupItems.map((item) => {
                          const isLow = item.stock < item.threshold;
                          const draft = drafts[item._id] || item;
                          return (
                            <tr key={item._id} className={isLow ? 'bg-[#FFF5F5]' : ''}>
                              <td className="py-3.5 pr-4">
                                <p className="font-semibold text-[#1F1715]">{item.name}</p>
                                {item.lowStockAlertSent && (
                                  <span className="text-[11px] text-[#C2410C]">
                                    Cron email alert dispatched
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-3 font-semibold text-[#6B5B53]">
                                {formatINR(item.pricePaise)}
                              </td>
                              <td className="py-3.5 px-3">
                                {isLow ? (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-xs font-bold">
                                    <AlertTriangle className="w-3 h-3" />
                                    Low Stock
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D] text-xs font-bold">
                                    In Stock
                                  </span>
                                )}
                              </td>
                              <td className="py-3.5 px-3">
                                <input
                                  type="number"
                                  min={0}
                                  value={draft.stock}
                                  onChange={(e) =>
                                    updateDraft(item._id, 'stock', e.target.value)
                                  }
                                  className="w-20 px-2.5 py-1.5 rounded-lg border border-[#EADCD0] bg-white font-semibold"
                                />
                              </td>
                              <td className="py-3.5 px-3">
                                <input
                                  type="number"
                                  min={0}
                                  value={draft.threshold}
                                  onChange={(e) =>
                                    updateDraft(item._id, 'threshold', e.target.value)
                                  }
                                  className="w-20 px-2.5 py-1.5 rounded-lg border border-[#EADCD0] bg-white font-semibold"
                                />
                              </td>
                              <td className="py-3.5 px-3">
                                <input
                                  type="checkbox"
                                  checked={Boolean(draft.isAvailable)}
                                  onChange={(e) =>
                                    updateDraft(item._id, 'isAvailable', e.target.checked)
                                  }
                                  className="w-4 h-4 accent-[#B91C1C]"
                                />
                              </td>
                              <td className="py-3.5 pl-3 text-right">
                                <button
                                  type="button"
                                  disabled={savingId === item._id}
                                  onClick={() => handleSave(item._id)}
                                  className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold disabled:opacity-50"
                                >
                                  <Save className="w-3.5 h-3.5" />
                                  {savingId === item._id ? 'Saving...' : 'Save'}
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                </section>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
