import { useEffect, useState } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Layers,
  Minus,
  Plus,
  ShoppingBag,
  Sparkles,
} from 'lucide-react';
import api from '../services/api';
import { useCart } from '../context/CartContext';
import { formatINR } from '../utils/storeBrand';

const STEPS = [
  { key: 'base', stepNum: 1, title: 'Choose Pizza Base', subtitle: 'Select 1 of 5 handcrafted crusts' },
  { key: 'sauce', stepNum: 2, title: 'Choose Signature Sauce', subtitle: 'Select 1 of 5 house-simmered sauces' },
  { key: 'cheese', stepNum: 3, title: 'Choose Cheese Blend', subtitle: 'Select 1 generous 2X cheese layer' },
  { key: 'vegetable', stepNum: 4, title: 'Load 2X Vegetables', subtitle: 'Multi-select fresh farm toppings' },
];

export default function PizzaBuilderPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { addItem } = useCart();

  const [grouped, setGrouped] = useState({
    base: [],
    sauce: [],
    cheese: [],
    vegetable: [],
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [currentStep, setCurrentStep] = useState(0);
  const [selectedBase, setSelectedBase] = useState(null);
  const [selectedSauce, setSelectedSauce] = useState(null);
  const [selectedCheese, setSelectedCheese] = useState(null);
  const [selectedVegetables, setSelectedVegetables] = useState([]);
  const [quantity, setQuantity] = useState(1);
  const [toast, setToast] = useState('');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get('/inventory/options');
        if (!active) return;
        const nextGrouped = data.data.grouped;
        setGrouped(nextGrouped);

        const preset = location.state?.presetVariety;
        if (preset) {
          const matchItem = (list, id) =>
            (list || []).find((it) => it._id === id && it.isAvailable && it.stock > 0) || null;
          setSelectedBase(matchItem(nextGrouped.base, preset.base?._id));
          setSelectedSauce(matchItem(nextGrouped.sauce, preset.sauce?._id));
          setSelectedCheese(matchItem(nextGrouped.cheese, preset.cheese?._id));
          setSelectedVegetables(
            (preset.vegetables || [])
              .map((v) => matchItem(nextGrouped.vegetable, v._id))
              .filter(Boolean)
          );
          setToast(`Loaded "${preset.name}" into the builder — customize any layer!`);
          setTimeout(() => setToast(''), 3000);
        }
      } catch (err) {
        if (active) setError(err.message);
      } finally {
        if (active) setLoading(false);
      }
    })();
    return () => {
      active = false;
    };
  }, [location.state]);

  const isDisabledItem = (item) => !item.isAvailable || item.stock <= 0;

  const toggleVegetable = (veg) => {
    if (isDisabledItem(veg)) return;
    setSelectedVegetables((prev) => {
      const exists = prev.some((v) => v._id === veg._id);
      return exists ? prev.filter((v) => v._id !== veg._id) : [...prev, veg];
    });
  };

  const canProceedFromStep = () => {
    if (currentStep === 0) return Boolean(selectedBase);
    if (currentStep === 1) return Boolean(selectedSauce);
    if (currentStep === 2) return Boolean(selectedCheese);
    return Boolean(selectedBase && selectedSauce && selectedCheese);
  };

  const vegTotalPaise = selectedVegetables.reduce((sum, v) => sum + v.pricePaise, 0);
  const unitPricePaise =
    (selectedBase?.pricePaise || 0) +
    (selectedSauce?.pricePaise || 0) +
    (selectedCheese?.pricePaise || 0) +
    vegTotalPaise;
  const totalPaise = unitPricePaise * quantity;

  const buildCartPayload = () => ({
    itemType: 'custom',
    varietyId: null,
    name: `Custom ${selectedBase.name}`,
    base: selectedBase,
    sauce: selectedSauce,
    cheese: selectedCheese,
    vegetables: selectedVegetables,
    quantity,
    unitPricePaise,
  });

  const handleAddAndCheckout = () => {
    if (!selectedBase || !selectedSauce || !selectedCheese) return;
    addItem(buildCartPayload());
    navigate('/checkout');
  };

  const handleAddAnother = () => {
    if (!selectedBase || !selectedSauce || !selectedCheese) return;
    addItem(buildCartPayload());
    setSelectedBase(null);
    setSelectedSauce(null);
    setSelectedCheese(null);
    setSelectedVegetables([]);
    setQuantity(1);
    setCurrentStep(0);
    setToast('Custom pizza added to cart! Build another one.');
    setTimeout(() => setToast(''), 2500);
  };

  const activeCategoryKey = STEPS[currentStep].key;
  const activeOptions = grouped[activeCategoryKey] || [];

  const isSelectedOption = (item) => {
    if (activeCategoryKey === 'base') return selectedBase?._id === item._id;
    if (activeCategoryKey === 'sauce') return selectedSauce?._id === item._id;
    if (activeCategoryKey === 'cheese') return selectedCheese?._id === item._id;
    return selectedVegetables.some((v) => v._id === item._id);
  };

  const handleOptionClick = (item) => {
    if (isDisabledItem(item)) return;
    if (activeCategoryKey === 'base') setSelectedBase(item);
    else if (activeCategoryKey === 'sauce') setSelectedSauce(item);
    else if (activeCategoryKey === 'cheese') setSelectedCheese(item);
    else toggleVegetable(item);
  };

  return (
    <div className="floral-pattern-bg min-h-[80vh] py-8 pb-28 lg:pb-12 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto">
        <div className="mb-8 flex flex-col sm:flex-row sm:items-end justify-between gap-4">
          <div>
            <span className="inline-flex items-center gap-1.5 text-xs font-bold uppercase tracking-widest text-[#B91C1C]">
              <Sparkles className="w-3.5 h-3.5" />
              MOJO Custom Craft Kitchen
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1F1715] mt-1">
              4-Step Custom Pizza Builder
            </h1>
          </div>
          {toast && (
            <div className="px-4 py-2 rounded-xl bg-[#DCFCE7] border border-[#86EFAC] text-[#14532D] text-sm font-semibold">
              {toast}
            </div>
          )}
        </div>

        {/* 4-Step Progress Bar */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 mb-8">
          {STEPS.map((step, idx) => {
            const isActive = idx === currentStep;
            const isDone =
              (idx === 0 && Boolean(selectedBase)) ||
              (idx === 1 && Boolean(selectedSauce)) ||
              (idx === 2 && Boolean(selectedCheese)) ||
              (idx === 3 && selectedVegetables.length > 0);
            const canJump =
              idx === 0 ||
              (idx === 1 && Boolean(selectedBase)) ||
              (idx === 2 && Boolean(selectedBase && selectedSauce)) ||
              (idx === 3 && Boolean(selectedBase && selectedSauce && selectedCheese));

            return (
              <button
                key={step.key}
                type="button"
                disabled={!canJump && idx > currentStep}
                onClick={() => canJump && setCurrentStep(idx)}
                className={`text-left p-4 rounded-2xl border transition-all ${
                  isActive
                    ? 'bg-[#B91C1C] text-white border-[#B91C1C] shadow-md'
                    : isDone
                    ? 'bg-white border-[#15803D]/40 text-[#1F1715]'
                    : 'bg-white/70 border-[#EADCD0] text-[#6B5B53]'
                } disabled:opacity-60`}
              >
                <div className="flex items-center justify-between text-xs font-bold uppercase tracking-wider mb-1">
                  <span>Step {step.stepNum}</span>
                  {isDone && !isActive && <Check className="w-4 h-4 text-[#15803D]" />}
                </div>
                <p className="font-display font-bold text-base">{step.title}</p>
              </button>
            );
          })}
        </div>

        {loading ? (
          <div className="h-72 rounded-3xl bg-white/70 border border-[#EADCD0] animate-pulse" />
        ) : error ? (
          <div className="p-5 rounded-2xl bg-[#FEE2E2] text-[#991B1B]">{error}</div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
            {/* Step Options Grid */}
            <div className="lg:col-span-8 ornate-card rounded-3xl p-6 sm:p-8">
              <div className="mb-6">
                <h2 className="font-display text-2xl font-bold text-[#1F1715]">
                  {STEPS[currentStep].title}
                </h2>
                <p className="text-sm text-[#6B5B53] mt-1">
                  {STEPS[currentStep].subtitle}
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                {activeOptions.map((item) => {
                  const disabled = isDisabledItem(item);
                  const selected = isSelectedOption(item);

                  return (
                    <button
                      key={item._id}
                      type="button"
                      disabled={disabled}
                      onClick={() => handleOptionClick(item)}
                      className={`text-left p-5 rounded-2xl border-2 transition-all flex flex-col justify-between gap-3 ${
                        disabled
                          ? 'bg-gray-100 border-gray-200 opacity-60 cursor-not-allowed'
                          : selected
                          ? 'bg-[#FFF5F5] border-[#B91C1C] shadow-sm'
                          : 'bg-white border-[#EADCD0] hover:border-[#C2410C]/50'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <h3 className="font-display font-bold text-lg text-[#1F1715]">
                            {item.name}
                          </h3>
                          <p className="text-xs text-[#6B5B53] mt-1 leading-relaxed">
                            {item.description}
                          </p>
                        </div>
                        <div
                          className={`w-6 h-6 rounded-full border-2 flex items-center justify-center shrink-0 ${
                            selected
                              ? 'bg-[#B91C1C] border-[#B91C1C] text-white'
                              : 'border-[#D6C3B3]'
                          }`}
                        >
                          {selected && <Check className="w-3.5 h-3.5" />}
                        </div>
                      </div>

                      <div className="flex items-center justify-between pt-2 border-t border-[#F1E6DC]">
                        <span className="font-bold text-[#B91C1C]">
                          {formatINR(item.pricePaise)}
                        </span>
                        {disabled ? (
                          <span className="px-2.5 py-0.5 rounded-full bg-red-100 text-red-700 text-[11px] font-bold">
                            Out of Stock
                          </span>
                        ) : (
                          <span className="text-[11px] font-medium text-[#15803D]">
                            {item.stock} left in kitchen
                          </span>
                        )}
                      </div>
                    </button>
                  );
                })}
              </div>

              {/* Navigation Buttons */}
              <div className="mt-8 pt-6 border-t border-[#EADCD0] flex items-center justify-between gap-4">
                <button
                  type="button"
                  disabled={currentStep === 0}
                  onClick={() => setCurrentStep((s) => Math.max(0, s - 1))}
                  className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl border border-[#EADCD0] text-sm font-semibold text-[#1F1715] hover:bg-[#FAF1E6] disabled:opacity-40"
                >
                  <ChevronLeft className="w-4 h-4" />
                  Previous
                </button>

                {currentStep < STEPS.length - 1 ? (
                  <button
                    type="button"
                    disabled={!canProceedFromStep()}
                    onClick={() =>
                      setCurrentStep((s) => Math.min(STEPS.length - 1, s + 1))
                    }
                    className="inline-flex items-center gap-1.5 px-6 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-sm font-semibold disabled:opacity-40"
                  >
                    Next Step
                    <ChevronRight className="w-4 h-4" />
                  </button>
                ) : (
                  <button
                    type="button"
                    disabled={!canProceedFromStep()}
                    onClick={handleAddAndCheckout}
                    className="inline-flex items-center gap-2 px-6 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-sm font-semibold disabled:opacity-40"
                  >
                    <ShoppingBag className="w-4 h-4" />
                    Proceed to Checkout
                  </button>
                )}
              </div>
            </div>

            {/* Live Sticky Pizza Summary Card */}
            <aside className="lg:col-span-4 ornate-card rounded-3xl p-6 sticky top-24 space-y-5">
              <div className="flex items-center justify-between border-b border-[#EADCD0] pb-4">
                <div className="flex items-center gap-2">
                  <Layers className="w-5 h-5 text-[#B91C1C]" />
                  <h3 className="font-display text-xl font-bold text-[#1F1715]">
                    Your Custom Pizza
                  </h3>
                </div>
                <span className="text-xs font-bold px-2.5 py-1 rounded-full bg-[#FFEDD5] text-[#C2410C]">
                  2X Craft
                </span>
              </div>

              <div className="space-y-3 text-sm">
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B53]">1. Base</span>
                  <span className="font-semibold text-right">
                    {selectedBase
                      ? `${selectedBase.name} (${formatINR(selectedBase.pricePaise)})`
                      : 'Not selected'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B53]">2. Sauce</span>
                  <span className="font-semibold text-right">
                    {selectedSauce
                      ? `${selectedSauce.name} (${formatINR(selectedSauce.pricePaise)})`
                      : 'Not selected'}
                  </span>
                </div>
                <div className="flex justify-between gap-2">
                  <span className="text-[#6B5B53]">3. Cheese</span>
                  <span className="font-semibold text-right">
                    {selectedCheese
                      ? `${selectedCheese.name} (${formatINR(selectedCheese.pricePaise)})`
                      : 'Not selected'}
                  </span>
                </div>
                <div className="pt-2 border-t border-[#F1E6DC]">
                  <span className="text-[#6B5B53] block mb-1">
                    4. Vegetables ({selectedVegetables.length})
                  </span>
                  {selectedVegetables.length === 0 ? (
                    <span className="text-xs italic text-[#8D7C74]">
                      Optional — select any in Step 4
                    </span>
                  ) : (
                    <ul className="space-y-1 text-xs">
                      {selectedVegetables.map((v) => (
                        <li key={v._id} className="flex justify-between">
                          <span>{v.name}</span>
                          <span className="font-semibold">
                            {formatINR(v.pricePaise)}
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>

              <div className="flex items-center justify-between pt-3 border-t border-[#EADCD0]">
                <span className="text-sm font-semibold text-[#1F1715]">Quantity</span>
                <div className="inline-flex items-center gap-2 bg-[#FAF1E6] rounded-xl p-1 border border-[#EADCD0]">
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.max(1, q - 1))}
                    className="p-1.5 rounded-lg hover:bg-white"
                    aria-label="Decrease quantity"
                  >
                    <Minus className="w-4 h-4" />
                  </button>
                  <span className="w-6 text-center font-bold text-sm">{quantity}</span>
                  <button
                    type="button"
                    onClick={() => setQuantity((q) => Math.min(20, q + 1))}
                    className="p-1.5 rounded-lg hover:bg-white"
                    aria-label="Increase quantity"
                  >
                    <Plus className="w-4 h-4" />
                  </button>
                </div>
              </div>

              <div className="bg-[#FAF1E6] rounded-2xl p-4 flex items-center justify-between">
                <span className="text-sm font-semibold text-[#6B5B53]">
                  Estimated Total
                </span>
                <span className="font-display text-2xl font-extrabold text-[#B91C1C]">
                  {formatINR(totalPaise)}
                </span>
              </div>

              <div className="space-y-2.5">
                <button
                  type="button"
                  disabled={!selectedBase || !selectedSauce || !selectedCheese}
                  onClick={handleAddAndCheckout}
                  className="w-full py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold shadow-sm disabled:opacity-40"
                >
                  Add &amp; Proceed to Checkout
                </button>
                <button
                  type="button"
                  disabled={!selectedBase || !selectedSauce || !selectedCheese}
                  onClick={handleAddAnother}
                  className="w-full py-2.5 rounded-xl border border-[#EADCD0] bg-white hover:bg-[#FAF1E6] text-sm font-semibold text-[#1F1715] disabled:opacity-40"
                >
                  Add to Cart &amp; Build Another
                </button>
              </div>
            </aside>
          </div>
        )}
      </div>

      {/* Mobile Sticky Bottom Action Bar */}
      {!loading && !error && (
        <div className="lg:hidden fixed bottom-0 inset-x-0 z-30 bg-[#1F1715] text-white px-4 py-3 border-t border-amber-400/30 shadow-2xl flex items-center justify-between gap-3">
          <div>
            <p className="text-[11px] uppercase tracking-wider text-amber-200">
              Step {currentStep + 1} of {STEPS.length} · Qty {quantity}
            </p>
            <p className="font-display text-xl font-extrabold">
              {formatINR(totalPaise)}
            </p>
          </div>
          {currentStep < STEPS.length - 1 ? (
            <button
              type="button"
              disabled={!canProceedFromStep()}
              onClick={() =>
                setCurrentStep((s) => Math.min(STEPS.length - 1, s + 1))
              }
              className="px-5 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center gap-1"
            >
              Next Step
              <ChevronRight className="w-4 h-4" />
            </button>
          ) : (
            <button
              type="button"
              disabled={!canProceedFromStep()}
              onClick={handleAddAndCheckout}
              className="px-5 py-2.5 rounded-xl bg-[#15803D] text-white text-sm font-semibold disabled:opacity-40 inline-flex items-center gap-1.5"
            >
              <ShoppingBag className="w-4 h-4" />
              Checkout
            </button>
          )}
        </div>
      )}
    </div>
  );
}
