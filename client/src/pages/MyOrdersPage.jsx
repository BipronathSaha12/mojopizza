import { useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import {
  CheckCircle2,
  Clock,
  FileText,
  PackageCheck,
  Printer,
  Radio,
  Star,
  Ticket,
  X,
} from 'lucide-react';
import api from '../services/api';
import { createOrderSocket } from '../services/socket';
import { useAuth } from '../context/AuthContext';
import OrderStepper from '../components/OrderStepper';
import { formatINR, STORE_INFO } from '../utils/storeBrand';

function ReceiptModal({ order, onClose }) {
  if (!order) return null;

  return (
    <div className="fixed inset-0 z-50 bg-black/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="w-full max-w-lg bg-white rounded-3xl border border-[#EADCD0] shadow-2xl overflow-hidden">
        <div className="bg-[#B91C1C] text-white px-6 py-4 flex items-center justify-between">
          <div>
            <p className="text-[11px] uppercase tracking-widest text-amber-200 font-bold">
              Official Order Receipt
            </p>
            <h3 className="font-display text-xl font-bold">{STORE_INFO.name}</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-lg bg-white/15 hover:bg-white/25"
            aria-label="Close receipt"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <div className="p-6 space-y-4 text-sm max-h-[80vh] overflow-y-auto">
          <div className="flex flex-wrap items-center justify-between gap-3 bg-[#FAF1E6] rounded-2xl p-4 border border-[#EADCD0]">
            <div>
              <p className="text-[11px] uppercase font-bold text-[#9A3412]">
                Kitchen Token
              </p>
              <p className="font-display text-2xl font-extrabold text-[#B91C1C]">
                {order.kitchenToken}
              </p>
            </div>
            <div className="min-w-0 sm:text-right">
              <p className="text-[11px] uppercase font-bold text-[#6B5B53]">
                Receipt #
              </p>
              <p className="font-mono text-xs font-bold text-[#1F1715] break-all">
                {order.receiptNumber}
              </p>
              <p className="text-[11px] text-[#15803D] font-semibold mt-0.5">
                PAID &amp; APPROVED
              </p>
            </div>
          </div>

          <div className="text-xs text-[#6B5B53] space-y-1">
            <p>
              <strong className="text-[#1F1715]">Order #:</strong> {order.orderNumber}
            </p>
            <p>
              <strong className="text-[#1F1715]">Payment Ref:</strong>{' '}
              {order.stripePaymentIntentId || 'Verified'}
            </p>
            <p>
              <strong className="text-[#1F1715]">Service:</strong> {order.serviceType}
              {order.deliveryAddress ? ` — ${order.deliveryAddress}` : ''}
            </p>
            <p>
              <strong className="text-[#1F1715]">Approved At:</strong>{' '}
              {order.approvedAt
                ? new Date(order.approvedAt).toLocaleString()
                : new Date(order.updatedAt).toLocaleString()}
            </p>
          </div>

          <div className="border-t border-b border-[#EADCD0] py-3 space-y-2">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex justify-between gap-3 text-xs">
                <div>
                  <p className="font-semibold text-[#1F1715]">
                    {item.quantity}x {item.title}
                  </p>
                  <p className="text-[#6B5B53]">
                    {item.base?.name} · {item.sauce?.name} · {item.cheese?.name}
                    {item.vegetables?.length > 0
                      ? ` · ${item.vegetables.map((v) => v.name).join(', ')}`
                      : ''}
                  </p>
                </div>
                <span className="font-bold text-[#1F1715] shrink-0">
                  {formatINR(item.lineTotalPaise)}
                </span>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between text-base font-bold">
            <span>Total Paid</span>
            <span className="font-display text-2xl text-[#B91C1C]">
              {formatINR(order.totalPaise)}
            </span>
          </div>

          <p className="text-[11px] text-[#6B5B53] text-center pt-1">
            {STORE_INFO.address} · {STORE_INFO.phone}
          </p>

          <div className="flex gap-2 pt-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="flex-1 py-2.5 rounded-xl bg-[#1F1715] hover:bg-black text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
            >
              <Printer className="w-4 h-4" />
              Print Receipt
            </button>
            <button
              type="button"
              onClick={onClose}
              className="px-5 py-2.5 rounded-xl border border-[#EADCD0] text-xs font-semibold hover:bg-[#FAF1E6]"
            >
              Close
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function MyOrdersPage() {
  const { token } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [socketConnected, setSocketConnected] = useState(false);
  const [receiptOrder, setReceiptOrder] = useState(null);
  const [reviewDrafts, setReviewDrafts] = useState({});
  const [submittingReviewId, setSubmittingReviewId] = useState(null);
  const socketRef = useRef(null);
  const joinedOrderIdsRef = useRef(new Set());
  const orderIdsRef = useRef([]);

  useEffect(() => {
    orderIdsRef.current = orders.map((o) => o._id);
  }, [orders]);

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get('/orders/my-orders');
        if (active) setOrders(data.data.orders || []);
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

  useEffect(() => {
    if (!token) return undefined;

    const socket = createOrderSocket(token);
    socketRef.current = socket;
    const joined = joinedOrderIdsRef.current;

    socket.on('connect', () => {
      setSocketConnected(true);
      joined.clear();
      for (const orderId of orderIdsRef.current) {
        socket.emit('order:join', { orderId });
        joined.add(orderId);
      }
    });

    socket.on('disconnect', () => {
      setSocketConnected(false);
    });

    socket.on(
      'order:statusUpdated',
      ({
        orderId,
        orderStatus,
        adminApproved,
        approvedAt,
        kitchenToken,
        receiptNumber,
        deliveredAt,
        updatedAt,
      }) => {
        setOrders((prev) =>
          prev.map((order) =>
            order._id === orderId
              ? {
                  ...order,
                  orderStatus: orderStatus || order.orderStatus,
                  adminApproved:
                    adminApproved !== undefined ? adminApproved : order.adminApproved,
                  approvedAt: approvedAt || order.approvedAt,
                  kitchenToken: kitchenToken || order.kitchenToken,
                  receiptNumber: receiptNumber || order.receiptNumber,
                  deliveredAt: deliveredAt || order.deliveredAt,
                  updatedAt: updatedAt || order.updatedAt,
                }
              : order
          )
        );
      }
    );

    return () => {
      socket.disconnect();
      socketRef.current = null;
      joined.clear();
    };
  }, [token]);

  useEffect(() => {
    const socket = socketRef.current;
    if (!socket || !socketConnected) return;
    for (const order of orders) {
      if (!joinedOrderIdsRef.current.has(order._id)) {
        socket.emit('order:join', { orderId: order._id });
        joinedOrderIdsRef.current.add(order._id);
      }
    }
  }, [orders, socketConnected]);

  const setDraftField = (orderId, field, value) => {
    setReviewDrafts((prev) => ({
      ...prev,
      [orderId]: {
        rating: prev[orderId]?.rating ?? 5,
        comment: prev[orderId]?.comment ?? '',
        [field]: value,
      },
    }));
  };

  const handleReviewSubmit = async (e, orderId) => {
    e.preventDefault();
    const draft = reviewDrafts[orderId] || { rating: 5, comment: '' };
    setError('');
    setSubmittingReviewId(orderId);
    try {
      const { data } = await api.post(`/orders/${orderId}/review`, {
        rating: Number(draft.rating || 5),
        comment: draft.comment.trim(),
      });
      const updated = data.data.order;
      setOrders((prev) => prev.map((o) => (o._id === orderId ? updated : o)));
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmittingReviewId(null);
    }
  };

  return (
    <div className="floral-pattern-bg min-h-[80vh] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1F1715]">
              My Orders &amp; Live Tracker
            </h1>
            <p className="text-sm text-[#6B5B53] mt-1">
              Live token approval, printable receipts, delivery green signal &amp; reviews
            </p>
          </div>
          <span
            className={`inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full text-xs font-bold ${
              socketConnected
                ? 'bg-[#DCFCE7] text-[#15803D]'
                : 'bg-[#FAF1E6] text-[#6B5B53]'
            }`}
          >
            <Radio className="w-3.5 h-3.5" />
            {socketConnected ? 'Live Updates Connected' : 'Connecting Live Tracker...'}
          </span>
        </div>

        {loading && (
          <div className="space-y-4">
            {[1, 2].map((n) => (
              <div
                key={n}
                className="h-48 rounded-3xl bg-white/70 border border-[#EADCD0] animate-pulse"
              />
            ))}
          </div>
        )}

        {error && (
          <div className="p-4 rounded-2xl bg-[#FEE2E2] text-[#991B1B] text-sm">
            {error}
          </div>
        )}

        {!loading && !error && orders.length === 0 && (
          <div className="ornate-card rounded-3xl p-10 text-center space-y-4">
            <PackageCheck className="w-12 h-12 text-[#B91C1C] mx-auto" />
            <h2 className="font-display text-2xl font-bold text-[#1F1715]">
              No Orders Yet
            </h2>
            <p className="text-sm text-[#6B5B53]">
              Build your first custom 2X-topping pizza or order a signature classic.
            </p>
            <Link
              to="/build"
              className="inline-block px-6 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold"
            >
              Start Building
            </Link>
          </div>
        )}

        <div className="space-y-6">
          {orders.map((order) => {
            const isDelivered = order.orderStatus === 'Delivered';
            const draft = reviewDrafts[order._id] || { rating: 5, comment: '' };

            return (
              <div key={order._id} className="ornate-card rounded-3xl p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#EADCD0] pb-4">
                  <div>
                    <div className="flex items-center gap-2.5 flex-wrap">
                      <span className="font-display text-xl font-bold text-[#1F1715]">
                        {order.orderNumber}
                      </span>
                      <span
                        className={`px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
                          order.paymentStatus === 'paid'
                            ? 'bg-[#DCFCE7] text-[#15803D]'
                            : order.paymentStatus === 'refunded'
                            ? 'bg-[#EEF2FF] text-[#4338CA]'
                            : order.paymentStatus === 'failed'
                            ? 'bg-[#FEE2E2] text-[#B91C1C]'
                            : 'bg-[#FEF3C7] text-[#B45309]'
                        }`}
                      >
                        {order.paymentStatus}
                      </span>
                      <span className="px-2.5 py-0.5 rounded-full bg-[#FAF1E6] text-[#9A3412] text-xs font-semibold">
                        {order.serviceType}
                      </span>
                    </div>
                    <p className="text-xs text-[#6B5B53] mt-1 inline-flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5" />
                      Placed on {new Date(order.createdAt).toLocaleString()}
                    </p>
                  </div>

                  <div className="text-right">
                    <span className="font-display text-2xl font-extrabold text-[#B91C1C]">
                      {formatINR(order.totalPaise)}
                    </span>
                  </div>
                </div>

                {/* Green Signal Banner When Food Is Delivered */}
                {isDelivered && (
                  <div className="rounded-2xl bg-[#DCFCE7] border-2 border-[#16A34A] p-4 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-3">
                      <span className="relative flex h-4 w-4 shrink-0">
                        <span className="animate-ping absolute inline-flex h-full w-full rounded-full bg-[#16A34A] opacity-75" />
                        <span className="relative inline-flex rounded-full h-4 w-4 bg-[#16A34A]" />
                      </span>
                      <div>
                        <p className="text-sm font-extrabold text-[#14532D] flex items-center gap-1.5">
                          <CheckCircle2 className="w-4 h-4 text-[#16A34A]" />
                          GREEN SIGNAL · Food Delivered!
                        </p>
                        <p className="text-xs text-[#166534]">
                          Delivered{' '}
                          {order.deliveredAt
                            ? `at ${new Date(order.deliveredAt).toLocaleString()}`
                            : 'to you'}
                          . Enjoy your 2X toppings meal!
                        </p>
                      </div>
                    </div>
                  </div>
                )}

                {/* Kitchen Token & Receipt Card after Admin Approval */}
                {order.paymentStatus === 'paid' &&
                  (order.adminApproved ? (
                    <div className="rounded-2xl bg-[#FFFBEB] border border-[#FCD34D] p-4 flex flex-wrap items-center justify-between gap-3">
                      <div className="flex flex-wrap items-center gap-4">
                        <div className="flex items-center gap-2">
                          <Ticket className="w-5 h-5 text-[#B91C1C]" />
                          <div>
                            <p className="text-[10px] uppercase tracking-wider font-bold text-[#9A3412]">
                              Approved Kitchen Token
                            </p>
                            <p className="font-display text-lg font-extrabold text-[#1F1715]">
                              {order.kitchenToken}
                            </p>
                          </div>
                        </div>
                        <div className="flex items-center gap-2">
                          <FileText className="w-4 h-4 text-[#6B5B53]" />
                          <div>
                            <p className="text-[10px] uppercase tracking-wider font-bold text-[#6B5B53]">
                              Receipt Number
                            </p>
                            <p className="font-mono text-xs font-bold text-[#1F1715]">
                              {order.receiptNumber}
                            </p>
                          </div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => setReceiptOrder(order)}
                        className="px-4 py-2 rounded-xl bg-[#1F1715] hover:bg-black text-white text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <Printer className="w-3.5 h-3.5" />
                        View / Print Receipt
                      </button>
                    </div>
                  ) : (
                    <p className="text-xs text-[#92400E] bg-[#FEF3C7] px-3.5 py-2.5 rounded-xl font-medium">
                      Payment verified ({order.receiptNumber || 'Pending receipt'}). Waiting
                      for Admin approval to issue your Kitchen Token &amp; Official Receipt.
                    </p>
                  ))}

                {order.paymentStatus === 'paid' ? (
                  <OrderStepper currentStatus={order.orderStatus} />
                ) : order.paymentStatus === 'refunded' ? (
                  <p className="text-xs text-[#4338CA] bg-[#EEF2FF] px-3 py-2 rounded-xl font-medium">
                    Automatic Stripe refund issued ({order.stripeRefundId || 'processed'}) because an ingredient sold out during checkout.
                  </p>
                ) : (
                  <p className="text-xs text-[#B45309] bg-[#FEF3C7] px-3 py-2 rounded-xl">
                    Awaiting Stripe payment confirmation before kitchen dispatch.
                  </p>
                )}

                <div className="bg-[#FAF1E6]/80 rounded-2xl p-4 space-y-2">
                  {order.items.map((item, idx) => (
                    <div
                      key={idx}
                      className="flex flex-wrap items-center justify-between gap-2 text-sm"
                    >
                      <div>
                        <span className="font-semibold text-[#1F1715]">
                          {item.quantity}x {item.title}
                        </span>
                        <p className="text-xs text-[#6B5B53]">
                          {item.base?.name} · {item.sauce?.name} · {item.cheese?.name}
                          {item.vegetables?.length > 0
                            ? ` · ${item.vegetables.map((v) => v.name).join(', ')}`
                            : ''}
                        </p>
                      </div>
                      <span className="font-semibold text-[#1F1715]">
                        {formatINR(item.lineTotalPaise)}
                      </span>
                    </div>
                  ))}
                </div>

                {/* Customer Review Section (unlocked on Delivered Green Signal) */}
                {isDelivered && (
                  <div className="border-t border-[#EADCD0] pt-4">
                    {order.review?.rating ? (
                      <div className="rounded-2xl bg-[#FAF1E6] border border-[#EADCD0] p-4 space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-xs font-bold uppercase tracking-wider text-[#15803D]">
                            Your Verified Review
                          </span>
                          <div className="flex items-center gap-0.5">
                            {[1, 2, 3, 4, 5].map((starNum) => (
                              <Star
                                key={starNum}
                                className={`w-4 h-4 ${
                                  starNum <= order.review.rating
                                    ? 'fill-amber-400 text-amber-400'
                                    : 'text-[#D6C3B3]'
                                }`}
                              />
                            ))}
                          </div>
                        </div>
                        <p className="text-sm text-[#1F1715] italic">
                          &ldquo;{order.review.comment}&rdquo;
                        </p>
                      </div>
                    ) : (
                      <form
                        onSubmit={(e) => handleReviewSubmit(e, order._id)}
                        className="rounded-2xl bg-[#FFFDF9] border border-[#EADCD0] p-4 space-y-3"
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <div>
                            <h3 className="font-display text-lg font-bold text-[#1F1715]">
                              Rate &amp; Review Your Delivery
                            </h3>
                            <p className="text-xs text-[#6B5B53]">
                              Share how your 2X toppings pizza tasted!
                            </p>
                          </div>
                          <div className="flex items-center gap-1">
                            {[1, 2, 3, 4, 5].map((starNum) => (
                              <button
                                key={starNum}
                                type="button"
                                onClick={() => setDraftField(order._id, 'rating', starNum)}
                                className="p-1"
                                aria-label={`Rate ${starNum} stars`}
                              >
                                <Star
                                  className={`w-6 h-6 transition-transform hover:scale-110 ${
                                    starNum <= draft.rating
                                      ? 'fill-amber-400 text-amber-400'
                                      : 'text-[#D6C3B3]'
                                  }`}
                                />
                              </button>
                            ))}
                          </div>
                        </div>

                        <textarea
                          rows={2}
                          required
                          minLength={3}
                          maxLength={500}
                          value={draft.comment}
                          onChange={(e) =>
                            setDraftField(order._id, 'comment', e.target.value)
                          }
                          placeholder="Hot, cheesy, and arrived right on time..."
                          className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white text-sm"
                        />

                        <button
                          type="submit"
                          disabled={submittingReviewId === order._id}
                          className="px-5 py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {submittingReviewId === order._id
                            ? 'Submitting Review...'
                            : 'Submit Review'}
                        </button>
                      </form>
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <ReceiptModal order={receiptOrder} onClose={() => setReceiptOrder(null)} />
    </div>
  );
}
