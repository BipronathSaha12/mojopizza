import { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  ArrowRight,
  Clock,
  Flame,
  MapPin,
  Phone,
  Plus,
  Search,
  ShoppingBag,
  SlidersHorizontal,
  Sparkles,
  Star,
  UtensilsCrossed,
} from 'lucide-react';
import api from '../services/api';
import { useCart } from '../context/CartContext';
import { formatINR, STORE_INFO } from '../utils/storeBrand';
import { FloralCorner, OrnateDivider } from '../components/OrnateMotifs';

const MENU_CATEGORIES = ['All', 'Classics', 'Fusion', 'Spicy', 'Gourmet'];

function PizzaPhotoThumb({ variety }) {
  return (
    <div className="w-full h-44 rounded-2xl bg-[#FAF1E6] border border-[#EADCD0] relative overflow-hidden group">
      <img
        src={variety.imageUrl || '/images/pizzas/margherita.jpg'}
        alt={variety.name}
        loading="lazy"
        className="w-full h-full object-cover group-hover:scale-105 transition-transform duration-500"
      />
      <span className="absolute top-2.5 left-2.5 inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-white/95 border border-green-600/40 text-[10px] font-bold text-[#15803D] shadow-sm">
        <span className="w-2 h-2 rounded-full bg-[#15803D]" />
        100% VEG
      </span>
      <span className="absolute bottom-2.5 right-2.5 px-2 py-0.5 rounded-md bg-[#1F1715]/80 text-white text-[10px] font-semibold backdrop-blur-sm">
        {variety.prepMinutes || 22} mins
      </span>
    </div>
  );
}

export default function HomePage() {
  const [varieties, setVarieties] = useState([]);
  const [reviews, setReviews] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [addedId, setAddedId] = useState(null);
  const [activeCategory, setActiveCategory] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const { addItem, itemCount, subtotalPaise } = useCart();
  const navigate = useNavigate();

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const [optRes, revRes] = await Promise.all([
          api.get('/inventory/options'),
          api.get('/reviews').catch(() => ({ data: { data: { reviews: [] } } })),
        ]);
        if (active) {
          setVarieties(optRes.data.data.varieties || []);
          setReviews(revRes.data?.data?.reviews || []);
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
  }, []);

  const filteredVarieties = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return varieties.filter((v) => {
      const catMatch =
        activeCategory === 'All' || (v.category || 'Classics') === activeCategory;
      if (!catMatch) return false;
      if (!q) return true;
      const haystack = [
        v.name,
        v.description,
        v.base?.name,
        v.sauce?.name,
        v.cheese?.name,
        ...(v.vegetables || []).map((veg) => veg.name),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [varieties, activeCategory, searchQuery]);

  const handleAddSignature = (variety) => {
    addItem({
      itemType: 'signature',
      varietyId: variety._id,
      name: variety.name,
      base: variety.base,
      sauce: variety.sauce,
      cheese: variety.cheese,
      vegetables: variety.vegetables || [],
      quantity: 1,
      unitPricePaise: variety.pricePaise,
    });
    setAddedId(variety._id);
    setTimeout(() => setAddedId(null), 1500);
  };

  return (
    <div className={`floral-pattern-bg ${itemCount > 0 ? 'pb-28' : 'pb-12'}`}>
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-[#EADCD0]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-14">
          <div className="ornate-card rounded-3xl p-5 sm:p-10 lg:p-12 relative overflow-hidden">
            <FloralCorner className="absolute top-0 right-0 rotate-90" />
            <FloralCorner className="absolute bottom-0 left-0 -rotate-90" />

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-center relative z-10">
              <div className="lg:col-span-7 space-y-5">
                <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-[#FEE2E2] text-[#B91C1C] text-[11px] sm:text-xs font-bold tracking-wide uppercase">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  2X Toppings · Kolkata&apos;s Favorite Late-Night Eatery
                </div>
                <h1 className="font-display text-3xl sm:text-5xl lg:text-6xl font-extrabold text-[#1F1715] leading-[1.1]">
                  {STORE_INFO.name}
                </h1>
                <p className="text-base sm:text-lg text-[#6B5B53] max-w-2xl leading-relaxed">
                  Hand-stretched crusts loaded with{' '}
                  <strong className="text-[#B91C1C]">2X fresh toppings</strong>, velvety
                  San Marzano &amp; Makhani sauces, and real buffalo mozzarella — baked
                  fresh till <strong className="text-[#1F1715]">2:00 AM</strong> daily.
                </p>

                <div className="flex flex-wrap gap-2">
                  {STORE_INFO.serviceOptions.map((opt) => (
                    <span
                      key={opt}
                      className="inline-flex items-center gap-1.5 px-3 py-1 rounded-full bg-[#FAF1E6] border border-[#EADCD0] text-xs font-semibold text-[#9A3412]"
                    >
                      <UtensilsCrossed className="w-3 h-3" />
                      {opt}
                    </span>
                  ))}
                </div>

                <div className="pt-2 flex flex-col sm:flex-row flex-wrap gap-3">
                  <Link
                    to="/build"
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold shadow-md transition-all"
                  >
                    Craft Your 4-Step Pizza
                    <ArrowRight className="w-4 h-4" />
                  </Link>
                  <button
                    type="button"
                    onClick={() => navigate('/checkout')}
                    className="w-full sm:w-auto inline-flex items-center justify-center gap-2 px-6 py-3.5 rounded-xl bg-white hover:bg-[#FAF1E6] text-[#1F1715] border border-[#EADCD0] font-semibold transition-all"
                  >
                    <ShoppingBag className="w-4 h-4 text-[#B91C1C]" />
                    View Cart ({itemCount})
                  </button>
                </div>
              </div>

              {/* Store Identity Card */}
              <div className="lg:col-span-5">
                <div className="rounded-2xl bg-[#FAF1E6] border border-[#E7D3C1] p-6 space-y-4">
                  <div className="flex items-center justify-between">
                    <span className="text-xs font-bold uppercase tracking-widest text-[#9A3412]">
                      Store Details
                    </span>
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#B91C1C] text-white text-xs font-bold">
                      <Star className="w-3.5 h-3.5 fill-amber-300 text-amber-300" />
                      {STORE_INFO.rating} ({STORE_INFO.reviewCount})
                    </span>
                  </div>
                  <div className="space-y-3 text-sm text-[#1F1715]">
                    <div className="flex items-start gap-2.5">
                      <MapPin className="w-4 h-4 text-[#B91C1C] shrink-0 mt-1" />
                      <p className="text-[#4B3F39] leading-snug">{STORE_INFO.address}</p>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Clock className="w-4 h-4 text-[#B91C1C] shrink-0" />
                      <span className="font-semibold">{STORE_INFO.hours}</span>
                    </div>
                    <div className="flex items-center gap-2.5">
                      <Phone className="w-4 h-4 text-[#B91C1C] shrink-0" />
                      <a
                        href={`tel:${STORE_INFO.phone}`}
                        className="font-semibold text-[#B91C1C] hover:underline"
                      >
                        {STORE_INFO.phone}
                      </a>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Food & Pizza Menu Section */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-12">
        <div className="text-center max-w-2xl mx-auto mb-8">
          <OrnateDivider label="Fresh From The Oven" />
          <h2 className="font-display text-3xl sm:text-4xl font-bold text-[#1F1715]">
            MOJO 2X Toppings Pizza Menu
          </h2>
          <p className="mt-2 text-sm sm:text-base text-[#6B5B53]">
            Filter by taste profile, order in one tap, or customize any pizza in our 4-step
            kitchen builder.
          </p>
        </div>

        {/* Filter & Search Bar */}
        <div className="flex flex-col md:flex-row items-stretch md:items-center justify-between gap-4 mb-8">
          <div className="flex flex-wrap items-center gap-2">
            {MENU_CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setActiveCategory(cat)}
                className={`px-4 py-2 rounded-full text-xs sm:text-sm font-semibold border transition-all ${
                  activeCategory === cat
                    ? 'bg-[#B91C1C] text-white border-[#B91C1C] shadow-sm'
                    : 'bg-white text-[#1F1715] border-[#EADCD0] hover:bg-[#FAF1E6]'
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          <div className="relative w-full md:w-80">
            <Search className="w-4 h-4 text-[#6B5B53] absolute left-3.5 top-1/2 -translate-y-1/2" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search pizzas, paneer, pesto, corn..."
              className="w-full pl-10 pr-4 py-2.5 rounded-xl border border-[#EADCD0] bg-white text-sm focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
            />
          </div>
        </div>

        {loading && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {[1, 2, 3, 4].map((n) => (
              <div
                key={n}
                className="h-80 rounded-2xl bg-white/70 border border-[#EADCD0] animate-pulse"
              />
            ))}
          </div>
        )}

        {error && (
          <div className="max-w-xl mx-auto p-4 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-sm text-center">
            {error}
          </div>
        )}

        {!loading && !error && filteredVarieties.length === 0 && (
          <div className="ornate-card rounded-3xl p-10 text-center max-w-lg mx-auto space-y-3">
            <p className="font-display text-xl font-bold text-[#1F1715]">
              No matching pizzas found
            </p>
            <p className="text-sm text-[#6B5B53]">
              Try clearing your search or craft your own custom combination.
            </p>
            <button
              type="button"
              onClick={() => {
                setActiveCategory('All');
                setSearchQuery('');
              }}
              className="px-4 py-2 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold"
            >
              Reset Filters
            </button>
          </div>
        )}

        {!loading && !error && filteredVarieties.length > 0 && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
            {filteredVarieties.map((v) => (
              <article
                key={v._id}
                className="ornate-card rounded-2xl p-4 flex flex-col justify-between hover:-translate-y-1 transition-transform"
              >
                <div className="space-y-3">
                  <PizzaPhotoThumb variety={v} />

                  <div className="flex items-center justify-between gap-2">
                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full bg-[#FFEDD5] text-[#C2410C] text-[11px] font-bold">
                      <Flame className="w-3 h-3" />
                      {v.tag}
                    </span>
                    <span className="inline-flex items-center gap-1 text-xs font-bold text-[#1F1715]">
                      <Star className="w-3.5 h-3.5 fill-amber-400 text-amber-400" />
                      {v.rating || 4.7}
                    </span>
                  </div>

                  <div>
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-lg font-bold text-[#1F1715] leading-snug">
                        {v.name}
                      </h3>
                      <span className="font-display font-bold text-lg text-[#B91C1C] shrink-0">
                        {formatINR(v.pricePaise)}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B5B53] mt-1.5 leading-relaxed">
                      {v.description}
                    </p>
                  </div>

                  <div className="text-[11px] text-[#6B5B53] bg-[#FAF1E6] rounded-xl p-2.5 space-y-1">
                    <p className="flex items-center justify-between text-[#9A3412] font-semibold">
                      <span>{v.category || 'Classics'}</span>
                      <span>{v.prepMinutes || 22} mins</span>
                    </p>
                    <p>
                      <strong className="text-[#1F1715]">Crust:</strong> {v.base?.name}
                    </p>
                    <p>
                      <strong className="text-[#1F1715]">Sauce &amp; Cheese:</strong>{' '}
                      {v.sauce?.name} · {v.cheese?.name}
                    </p>
                  </div>
                </div>

                <div className="pt-4 flex items-center gap-2">
                  <button
                    type="button"
                    disabled={!v.inStock}
                    onClick={() => handleAddSignature(v)}
                    className={`flex-1 py-2.5 px-3 rounded-xl text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 transition-colors ${
                      !v.inStock
                        ? 'bg-gray-200 text-gray-500 cursor-not-allowed'
                        : addedId === v._id
                        ? 'bg-[#15803D] text-white'
                        : 'bg-[#B91C1C] hover:bg-[#991B1B] text-white'
                    }`}
                  >
                    <Plus className="w-4 h-4" />
                    {!v.inStock
                      ? 'Out of Stock'
                      : addedId === v._id
                      ? 'Added!'
                      : 'Add'}
                  </button>
                  <button
                    type="button"
                    onClick={() => navigate('/build', { state: { presetVariety: v } })}
                    className="py-2.5 px-3 rounded-xl border border-[#EADCD0] bg-white hover:bg-[#FAF1E6] text-xs font-semibold text-[#1F1715] inline-flex items-center gap-1"
                    title="Customize this pizza in the 4-Step Builder"
                  >
                    <SlidersHorizontal className="w-3.5 h-3.5 text-[#C2410C]" />
                    Customize
                  </button>
                </div>
              </article>
            ))}
          </div>
        )}
      </section>

      {/* Verified Customer Reviews Section */}
      {reviews.length > 0 && (
        <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pb-12">
          <div className="text-center max-w-xl mx-auto mb-8">
            <OrnateDivider label="Customer Love" />
            <h2 className="font-display text-2xl sm:text-3xl font-bold text-[#1F1715]">
              Recent Verified Delivery Reviews
            </h2>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-3 gap-5">
            {reviews.slice(0, 6).map((rev) => (
              <div key={rev.orderId} className="ornate-card rounded-2xl p-5 space-y-2.5">
                <div className="flex items-center justify-between">
                  <span className="font-semibold text-sm text-[#1F1715]">
                    {rev.customerName}
                  </span>
                  <div className="flex items-center gap-0.5">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <Star
                        key={n}
                        className={`w-3.5 h-3.5 ${
                          n <= rev.rating
                            ? 'fill-amber-400 text-amber-400'
                            : 'text-[#D6C3B3]'
                        }`}
                      />
                    ))}
                  </div>
                </div>
                <p className="text-xs text-[#6B5B53] italic">
                  &ldquo;{rev.comment}&rdquo;
                </p>
                {rev.pizzaSummary && (
                  <p className="text-[11px] font-medium text-[#9A3412]">
                    Ordered: {rev.pizzaSummary}
                  </p>
                )}
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Sticky Quick Cart Bar */}
      {itemCount > 0 && (
        <div className="fixed bottom-4 inset-x-4 z-30 flex justify-center pointer-events-none">
          <div className="pointer-events-auto w-full max-w-2xl rounded-2xl bg-[#1F1715] text-white px-5 py-3.5 shadow-2xl border border-amber-400/30 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3">
              <div className="w-9 h-9 rounded-xl bg-[#B91C1C] flex items-center justify-center">
                <ShoppingBag className="w-4 h-4" />
              </div>
              <div>
                <p className="text-sm font-bold">
                  {itemCount} pizza{itemCount > 1 ? 's' : ''} in cart
                </p>
                <p className="text-xs text-amber-200">
                  Estimated total: {formatINR(subtotalPaise)}
                </p>
              </div>
            </div>
            <Link
              to="/checkout"
              className="px-4 py-2 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs sm:text-sm font-semibold inline-flex items-center gap-1.5"
            >
              Proceed to Checkout
              <ArrowRight className="w-4 h-4" />
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
