import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  CreditCard,
  Minus,
  Plus,
  ShieldCheck,
  ShoppingBag,
  Trash2,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';
import { useCart } from '../context/CartContext';
import { formatINR, STORE_INFO } from '../utils/storeBrand';

function ensureRazorpayScript() {
  if (typeof window.Razorpay === 'function') {
    return Promise.resolve(true);
  }
  return new Promise((resolve) => {
    const existing = document.querySelector(
      'script[src="https://checkout.razorpay.com/v1/checkout.js"]'
    );
    if (existing) {
      existing.addEventListener('load', () => resolve(typeof window.Razorpay === 'function'));
      existing.addEventListener('error', () => resolve(false));
      setTimeout(() => resolve(typeof window.Razorpay === 'function'), 3500);
      return;
    }
    const script = document.createElement('script');
    script.src = 'https://checkout.razorpay.com/v1/checkout.js';
    script.async = true;
    script.onload = () => resolve(typeof window.Razorpay === 'function');
    script.onerror = () => resolve(false);
    document.body.appendChild(script);
  });
}

export default function CheckoutPage() {
  const navigate = useNavigate();
  const { user } = useAuth();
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
  const [error, setError] = useState('');
  const [pendingCheckout, setPendingCheckout] = useState(null);
  const [sandboxMethod, setSandboxMethod] = useState('upi');
  const [showManualHmac, setShowManualHmac] = useState(false);
  const [manualPayId, setManualPayId] = useState('');
  const [manualSig, setManualSig] = useState('');

  const verifyWithBackend = async ({ orderId, razorpay_payment_id, razorpay_signature }) => {
    await api.post('/payments/verify', {
      orderId,
      razorpay_payment_id,
      razorpay_signature,
    });
    clearCart();
    navigate('/orders', { state: { justPaidOrderId: orderId } });
  };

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

      const { data } = await api.post('/orders/create-checkout', payload);
      const { order, razorpayOrder } = data.data;

      if (!razorpayOrder.simulated) {
        const sdkLoaded = await ensureRazorpayScript();
        if (!sdkLoaded || typeof window.Razorpay !== 'function') {
          throw new Error(
            'Unable to load Razorpay Checkout SDK. Please check your internet connection and retry.'
          );
        }

        const options = {
          key: import.meta.env.VITE_RAZORPAY_KEY_ID || razorpayOrder.keyId,
          amount: razorpayOrder.amount,
          currency: razorpayOrder.currency,
          name: STORE_INFO.name,
          description: `Order ${order.orderNumber}`,
          image: '/logo.jpg',
          order_id: razorpayOrder.id,
          prefill: {
            name: user?.name || '',
            email: user?.email || '',
          },
          theme: {
            color: '#B91C1C',
          },
          handler: async (response) => {
            try {
              setProcessing(true);
              await verifyWithBackend({
                orderId: order._id,
                razorpay_payment_id: response.razorpay_payment_id,
                razorpay_signature: response.razorpay_signature,
              });
            } catch (verifyErr) {
              setError(verifyErr.message);
              setProcessing(false);
            }
          },
          modal: {
            ondismiss: () => {
              setProcessing(false);
            },
          },
        };

        const rzp = new window.Razorpay(options);
        rzp.on('payment.failed', async (failEvent) => {
          const reason =
            failEvent?.error?.description ||
            failEvent?.error?.reason ||
            'Payment failed at Razorpay gateway.';
          try {
            await api.post('/payments/mark-failed', {
              orderId: order._id,
              reason,
            });
          } catch {
            // Best-effort status sync
          }
          setError(`Razorpay Payment Failed: ${reason}`);
          setProcessing(false);
        });
        rzp.open();
      } else {
        setPendingCheckout({ order, razorpayOrder });
        setProcessing(false);
      }
    } catch (err) {
      setError(err.message);
      setProcessing(false);
    }
  };

  const handleManualVerify = async (e) => {
    e.preventDefault();
    if (!pendingCheckout) return;
    setError('');
    setProcessing(true);
    try {
      await verifyWithBackend({
        orderId: pendingCheckout.order._id,
        razorpay_payment_id: manualPayId.trim(),
        razorpay_signature: manualSig.trim(),
      });
    } catch (err) {
      setError(err.message);
      setProcessing(false);
    }
  };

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
          Order Summary &amp; Razorpay Checkout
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
                  <span className="text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded bg-[#FEF3C7] text-[#B45309]">
                    Local Razorpay Sandbox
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
                <strong>Server Order ID:</strong>{' '}
                <code>{pendingCheckout.razorpayOrder.id}</code>
              </p>
              <p>
                Running in <strong>Local Sandbox Simulator</strong> (because{' '}
                <code>RAZORPAY_KEY_ID</code> is still placeholder in{' '}
                <code>server/.env</code>). Server-side HMAC verification and atomic stock
                deduction still execute identically.
              </p>
            </div>

            <div className="space-y-2">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53]">
                Choose Simulated Test Method
              </label>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {[
                  { id: 'upi', label: 'Test UPI (success@razorpay)' },
                  { id: 'card', label: 'Test Visa Card (4111 •••• 1111)' },
                  { id: 'netbanking', label: 'Test NetBanking (HDFC/SBI)' },
                ].map((m) => (
                  <button
                    key={m.id}
                    type="button"
                    onClick={() => setSandboxMethod(m.id)}
                    className={`p-2.5 rounded-xl border text-xs font-semibold transition-all ${
                      sandboxMethod === m.id
                        ? 'bg-[#B91C1C] text-white border-[#B91C1C]'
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
                {processing ? 'Processing...' : 'Pay Now (Demo Razorpay Test)'}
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

            <div className="pt-2 border-t border-[#EADCD0]">
              <button
                type="button"
                onClick={() => setShowManualHmac((v) => !v)}
                className="text-xs font-semibold text-[#6B5B53] hover:text-[#B91C1C] underline"
              >
                {showManualHmac
                  ? 'Hide Manual HMAC Signature Form'
                  : 'Advanced: Submit Manual HMAC-SHA256 Signature'}
              </button>

              {showManualHmac && (
                <form onSubmit={handleManualVerify} className="space-y-3 mt-4">
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                      Razorpay Payment ID
                    </label>
                    <input
                      type="text"
                      required
                      value={manualPayId}
                      onChange={(e) => setManualPayId(e.target.value)}
                      placeholder="pay_test_123456"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                      HMAC-SHA256 Signature
                    </label>
                    <input
                      type="text"
                      required
                      value={manualSig}
                      onChange={(e) => setManualSig(e.target.value)}
                      placeholder="64-char hex HMAC over razorpayOrderId|razorpay_payment_id"
                      className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white text-sm font-mono"
                    />
                  </div>
                  <button
                    type="submit"
                    disabled={processing}
                    className="w-full py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold"
                  >
                    {processing ? 'Verifying Signature...' : 'Verify Payment Signature'}
                  </button>
                </form>
              )}
            </div>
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
                  <span>Verified at Checkout</span>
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
                className="w-full py-3.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold shadow-md inline-flex items-center justify-center gap-2 disabled:opacity-60"
              >
                <CreditCard className="w-5 h-5" />
                {processing ? 'Preparing Razorpay Order...' : 'Pay with Razorpay (Test Mode)'}
              </button>

              <p className="text-[11px] text-[#6B5B53] flex items-center gap-1.5 justify-center">
                <ShieldCheck className="w-4 h-4 text-[#15803D]" />
                HMAC-SHA256 verified · Stock deducted atomically on payment
              </p>
            </aside>
          </form>
        )}
      </div>
    </div>
  );
}
