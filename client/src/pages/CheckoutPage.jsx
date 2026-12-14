import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import {
  CreditCard,
  Lock,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import api from '../services/api';
import { useCart } from '../context/CartContext';
import { formatINR, STORE_INFO } from '../utils/storeBrand';

export default function CheckoutPage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  const {
    items,
    serviceType,
    deliveryAddress,
    notes,
    subtotalPaise,
    updateQuantity,
    removeItem,
    setServiceType,
    setDeliveryAddress,
    setNotes,
    clearCart,
  } = useCart();

  const [processing, setProcessing] = useState(false);
  const [verifyingReturn, setVerifyingReturn] = useState(false);
  const [error, setError] = useState('');
  const [pendingCheckout, setPendingCheckout] = useState(null);
  const [sandboxMethod, setSandboxMethod] = useState('card');
  const idempotencyKeyRef = useRef(
    typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function'
      ? crypto.randomUUID()
      : `${Date.now()}_${Math.random().toString(36).slice(2, 10)}`
  );

  useEffect(() => {
    const stripeStatus = searchParams.get('stripe_status');
    const orderId = searchParams.get('order_id');
    const sessionId = searchParams.get('session_id');
    if (!stripeStatus || !orderId) return undefined;

    let active = true;
    (async () => {
      if (stripeStatus === 'success' && sessionId) {
        setVerifyingReturn(true);
        setError('');
        try {
          await api.post('/payments/verify', { orderId, sessionId });
          if (!active) return;
          clearCart();
          navigate('/orders', { replace: true, state: { justPaidOrderId: orderId } });
        } catch (err) {
          if (active) {
            setError(err.message);
            setSearchParams({}, { replace: true });
          }
        } finally {
          if (active) setVerifyingReturn(false);
        }
      } else if (stripeStatus === 'canceled') {
        try {
          await api.post('/payments/mark-failed', {
            orderId,
            reason: 'Customer canceled Stripe Checkout session',
          });
        } catch {
          // Best-effort sync
        }
        if (active) {
          setError('Stripe Checkout was canceled. Review your order and try again when ready.');
          setSearchParams({}, { replace: true });
        }
      }
    })();

    return () => {
      active = false;
    };
  }, [searchParams, setSearchParams, clearCart, navigate]);

  const handleSandboxSimulate = async (outcome) => {
    if (!pendingCheckout) return;
    setError('');
    setProcessing(true);
    try {
      const { data } = await api.post('/payments/dev-simulate', {
        orderId: pendingCheckout.order._id,
        outcome,
        method: sandboxMethod,
      });
      if (outcome === 'success' && data.success) {
        clearCart();
        navigate('/orders', {
          state: { justPaidOrderId: pendingCheckout.order._id },
        });
      } else if (outcome === 'failure') {
        setError(data.message || 'Simulated payment failure recorded.');
        setPendingCheckout(null);
      }
    } catch (err) {
      setError(err.message);
      if (outcome === 'failure') {
        setPendingCheckout(null);
      }
    } finally {
      setProcessing(false);
    }
  };

  const handleCheckout = async (e) => {
    e.preventDefault();
    setError('');

    if (items.length === 0) {
      setError('Your cart is empty.');
      return;
    }

    if (serviceType === 'Delivery' && deliveryAddress.trim().length < 5) {
      setError('Please enter a complete delivery address (at least 5 characters).');
      return;
    }

    setProcessing(true);
    try {
      const payload = {
        items: items.map((item) => ({
          itemType: item.itemType || 'custom',
          varietyId: item.varietyId || null,
          baseId: item.base._id,
          sauceId: item.sauce._id,
          cheeseId: item.cheese._id,
          vegetableIds: (item.vegetables || []).map((v) => v._id),
          quantity: item.quantity || 1,
        })),
        serviceType,
        deliveryAddress: serviceType === 'Delivery' ? deliveryAddress.trim() : '',
        notes: notes.trim(),
      };

      const { data } = await api.post('/orders/create-checkout', payload, {
        headers: {
          'Idempotency-Key': idempotencyKeyRef.current,
        },
      });
      const { order, stripeCheckout } = data.data;

      if (!stripeCheckout.simulated) {
        if (!stripeCheckout.url) {
          throw new Error('Stripe Checkout URL was not returned by the server.');
        }
        window.location.assign(stripeCheckout.url);
      } else {
        setPendingCheckout({ order, stripeCheckout });
        setProcessing(false);
      }
    } catch (err) {
      setError(err.message);
      setProcessing(false);
    }
  };

  if (verifyingReturn) {
    return (
      <div className="min-h-[70vh] floral-pattern-bg flex items-center justify-center px-4 py-12">
        <div className="ornate-card rounded-3xl p-10 text-center max-w-md space-y-4">
          <div className="animate-spin rounded-full h-12 w-12 border-4 border-[#635BFF] border-t-transparent mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#1F1715]">
            Verifying Stripe Payment...
          </h1>
          <p className="text-sm text-[#6B5B53]">
            Confirming your payment with Stripe and reserving kitchen ingredients atomically.
          </p>
        </div>
      </div>
    );
  }

  if (items.length === 0 && !pendingCheckout) {
    return (
      <div className="min-h-[70vh] floral-pattern-bg flex items-center justify-center px-4 py-12">
        <div className="ornate-card rounded-3xl p-10 text-center max-w-md space-y-4">
          <ShoppingBag className="w-12 h-12 text-[#B91C1C] mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#1F1715]">
            Your Pizza Cart is Empty
          </h1>
          <p className="text-sm text-[#6B5B53]">
            Explore our signature 2X toppings pizzas or craft your own 4-step masterpiece.
          </p>
          <div className="pt-2 flex flex-wrap gap-3 justify-center">
            <Link
              to="/build"
              className="px-5 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold"
            >
              Build Custom Pizza
            </Link>
            <Link
              to="/"
              className="px-5 py-2.5 rounded-xl border border-[#EADCD0] text-sm font-semibold"
            >
              View Menu
            </Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="floral-pattern-bg min-h-[80vh] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-6xl mx-auto">
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1F1715] mb-8">
          Order Summary &amp; Stripe Checkout
        </h1>

        {error && (
          <div className="mb-6 p-4 rounded-2xl bg-[#FEE2E2] text-[#991B1B] text-sm font-medium">
            {error}
          </div>
        )}

        {pendingCheckout ? (
          <div className="ornate-card rounded-3xl p-6 sm:p-8 max-w-xl mx-auto space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-[#EADCD0] pb-4">
              <div className="flex items-center gap-3">
                <img
                  src="/logo.jpg"
                  alt={STORE_INFO.name}
                  className="w-11 h-11 rounded-xl object-cover border border-[#EADCD0]"
                />
                <div>
                  <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-[#EEF2FF] text-[#4338CA]">
                    Local Stripe Sandbox
                  </span>
                  <h2 className="font-display text-xl sm:text-2xl font-bold text-[#1F1715] mt-0.5">
                    {STORE_INFO.name}
                  </h2>
                </div>
              </div>
              <div className="text-right">
                <p className="text-[11px] text-[#6B5B53]">
                  {pendingCheckout.order.orderNumber}
                </p>
                <p className="font-display text-2xl font-extrabold text-[#B91C1C]">
                  {formatINR(pendingCheckout.order.totalPaise)}
                </p>
              </div>
            </div>

            <div className="rounded-2xl bg-[#FAF1E6] border border-[#EADCD0] p-4 text-xs text-[#4B3F39] space-y-1">
              <p>
                <strong>Stripe Session ID:</strong>{' '}
                <code>{pendingCheckout.stripeCheckout.sessionId}</code>
              </p>
              <p>
                Running in <strong>Local Stripe Sandbox</strong> (because{' '}
                <code>STRIPE_SECRET_KEY</code> is still placeholder in{' '}
                <code>server/.env</code>). Server-authoritative pricing, idempotency,
                and atomic stock deduction execute identically to production.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53]">
                Choose Simulated Stripe Payment Method
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'card', label: 'Test Visa (4242 •••• 4242)' },
                  { id: 'link', label: 'Stripe Link Instant Pay' },
                  { id: 'upi', label: 'Test UPI / Wallet' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSandboxMethod(m.id)}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                      sandboxMethod === m.id
                        ? 'bg-[#635BFF] text-white border-[#635BFF]'
                        : 'bg-white text-[#1F1715] border-[#EADCD0] hover:bg-[#FAF1E6]'
                    }`}
                  >
                    {m.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
              <button
                type="button"
                disabled={processing}
                onClick={() => handleSandboxSimulate('success')}
                className="w-full py-3.5 px-4 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white font-semibold shadow-sm disabled:opacity-50"
              >
                {processing ? 'Processing...' : 'Pay Now (Stripe Test Sandbox)'}
              </button>
              <button
                type="button"
                disabled={processing}
                onClick={() => handleSandboxSimulate('failure')}
                className="w-full py-3.5 px-4 rounded-xl border border-[#FECACA] bg-[#FFF5F5] hover:bg-[#FEE2E2] text-[#B91C1C] font-semibold disabled:opacity-50"
              >
                Simulate Failure
              </button>
            </div>

            <p className="text-[11px] text-[#6B5B53] flex items-center gap-1.5 justify-center pt-1">
              <Lock className="w-3.5 h-3.5 text-[#635BFF]" />
              Add real <code>STRIPE_SECRET_KEY</code> &amp; <code>STRIPE_WEBHOOK_SECRET</code> in{' '}
              <code>server/.env</code> to redirect to live Stripe Hosted Checkout.
            </p>
          </div>
        ) : (
          <form onSubmit={handleCheckout} className="grid grid-cols-1 lg:grid-cols-12 gap-8">
            {/* Cart Items & Fulfillment */}
            <div className="lg:col-span-7 space-y-6">
              <div className="ornate-card rounded-3xl p-6 space-y-4">
                <h2 className="font-display text-xl font-bold text-[#1F1715]">
                  Pizzas in Your Order ({items.length})
                </h2>

                {items.map((item) => (
                  <div
                    key={item.cartItemId}
                    className="p-4 rounded-2xl bg-[#FAF1E6]/70 border border-[#EADCD0] flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="space-y-1">
                      <h3 className="font-display font-bold text-lg text-[#1F1715]">
                        {item.name}
                      </h3>
                      <p className="text-xs text-[#6B5B53]">
                        {item.base?.name} · {item.sauce?.name} · {item.cheese?.name}
                      </p>
                      {item.vegetables?.length > 0 && (
                        <p className="text-xs text-[#9A3412]">
                          2X Veggies: {item.vegetables.map((v) => v.name).join(', ')}
                        </p>
                      )}
                      <p className="text-sm font-bold text-[#B91C1C]">
                        {formatINR(item.unitPricePaise)} each
                      </p>
                    </div>

                    <div className="flex items-center gap-3">
                      <div className="inline-flex items-center gap-2 bg-white rounded-xl p-1 border border-[#EADCD0]">
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.cartItemId, (item.quantity || 1) - 1)
                          }
                          className="p-1.5 rounded-lg hover:bg-[#FAF1E6]"
                        >
                          <Minus className="w-3.5 h-3.5" />
                        </button>
                        <span className="w-6 text-center text-sm font-bold">
                          {item.quantity || 1}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            updateQuantity(item.cartItemId, (item.quantity || 1) + 1)
                          }
                          className="p-1.5 rounded-lg hover:bg-[#FAF1E6]"
                        >
                          <Plus className="w-3.5 h-3.5" />
                        </button>
                      </div>
                      <button
                        type="button"
                        onClick={() => removeItem(item.cartItemId)}
                        className="p-2 rounded-xl text-[#B91C1C] hover:bg-[#FEE2E2]"
                        aria-label="Remove item"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>

              <div className="ornate-card rounded-3xl p-6 space-y-4">
                <h2 className="font-display text-xl font-bold text-[#1F1715]">
                  Service Option &amp; Delivery Details
                </h2>

                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                  {STORE_INFO.serviceOptions.map((opt) => (
                    <button
                      key={opt}
                      type="button"
                      onClick={() => setServiceType(opt)}
                      className={`py-2.5 px-3 rounded-xl text-xs font-semibold border transition-all ${
                        serviceType === opt
                          ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
                          : 'bg-white text-[#1F1715] border-[#EADCD0] hover:bg-[#FAF1E6]'
                      }`}
                    >
                      {opt}
                    </button>
                  ))}
                </div>

                {serviceType === 'Delivery' && (
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                      Delivery Address (Kolkata / North Dumdum)
                    </label>
                    <textarea
                      rows={2}
                      required
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder="Flat / House No., Street, Landmark near Jessore Rd..."
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white text-sm"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                    Kitchen Notes (Optional)
                  </label>
                  <input
                    type="text"
                    value={notes}
                    onChange={(e) => setNotes(e.target.value)}
                    placeholder="Extra oregano, ring doorbell, etc."
                    className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white text-sm"
                  />
                </div>
              </div>
            </div>

            {/* Payment Box */}
            <aside className="lg:col-span-5 ornate-card rounded-3xl p-6 h-fit sticky top-24 space-y-5">
              <h2 className="font-display text-2xl font-bold text-[#1F1715]">
                Payment Breakdown
              </h2>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between text-[#6B5B53]">
                  <span>Service Mode</span>
                  <span className="font-semibold text-[#1F1715]">{serviceType}</span>
                </div>
                <div className="flex justify-between text-[#6B5B53]">
                  <span>Estimated Subtotal</span>
                  <span className="font-semibold text-[#1F1715]">
                    {formatINR(subtotalPaise)}
                  </span>
                </div>
                <div className="flex justify-between text-[#15803D] text-xs pt-1">
                  <span>Server-Authoritative Pricing</span>
                  <span>Verified via Stripe Checkout</span>
                </div>
              </div>

              <div className="bg-[#FAF1E6] rounded-2xl p-4 flex items-center justify-between">
                <span className="font-semibold text-[#1F1715]">Total Payable</span>
                <span className="font-display text-3xl font-extrabold text-[#B91C1C]">
                  {formatINR(subtotalPaise)}
                </span>
              </div>

              <button
                type="submit"
                disabled={processing}
                className="w-full py-3.5 rounded-xl bg-[#635BFF] hover:bg-[#5248F5] text-white font-semibold shadow-md inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <CreditCard className="w-5 h-5" />
                {processing ? 'Creating Stripe Session...' : 'Pay Securely with Stripe'}
              </button>

              <p className="text-[11px] text-[#6B5B53] flex items-center gap-1.5 justify-center">
                <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                PCI-compliant Stripe Checkout · Idempotent &amp; atomic stock deduction
              </p>
            </aside>
          </form>
        )}
      </div>
    </div>
  );
}
