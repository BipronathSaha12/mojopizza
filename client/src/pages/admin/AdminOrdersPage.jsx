import { useEffect, useState } from 'react';
import { CheckCircle2, ChefHat, Radio, RefreshCw, Star, Ticket } from 'lucide-react';
import api from '../../services/api';
import { createOrderSocket } from '../../services/socket';
import { useAuth } from '../../context/AuthContext';
import { formatINR, ORDER_STAGES } from '../../utils/storeBrand';

export default function AdminOrdersPage() {
  const { token } = useAuth();
  const [orders, setOrders] = useState([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState(null);
  const [socketConnected, setSocketConnected] = useState(false);
  const [error, setError] = useState('');

  const fetchOrders = async () => {
    setLoading(true);
    setError('');
    try {
      const { data } = await api.get('/admin/orders');
      setOrders(data.data.orders || []);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchOrders();
  }, []);

  useEffect(() => {
    if (!token) return undefined;
    const socket = createOrderSocket(token);

    socket.on('connect', () => setSocketConnected(true));
    socket.on('disconnect', () => setSocketConnected(false));

    socket.on('admin:newOrder', ({ order }) => {
      if (!order?._id) return;
      setOrders((prev) => {
        const exists = prev.some((o) => o._id === order._id);
        return exists
          ? prev.map((o) => (o._id === order._id ? order : o))
          : [order, ...prev];
      });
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
          prev.map((o) =>
            o._id === orderId
              ? {
                  ...o,
                  orderStatus: orderStatus || o.orderStatus,
                  adminApproved:
                    adminApproved !== undefined ? adminApproved : o.adminApproved,
                  approvedAt: approvedAt || o.approvedAt,
                  kitchenToken: kitchenToken || o.kitchenToken,
                  receiptNumber: receiptNumber || o.receiptNumber,
                  deliveredAt: deliveredAt || o.deliveredAt,
                  updatedAt: updatedAt || o.updatedAt,
                }
              : o
          )
        );
      }
    );

    return () => {
      socket.disconnect();
    };
  }, [token]);

  const handleApprove = async (orderId) => {
    setUpdatingId(orderId);
    setError('');
    try {
      const { data } = await api.patch(`/admin/orders/${orderId}/approve`);
      const updated = data.data.order;
      setOrders((prev) => prev.map((o) => (o._id === orderId ? updated : o)));
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  const handleStatusChange = async (orderId, nextStatus) => {
    setUpdatingId(orderId);
    setError('');
    try {
      const { data } = await api.patch(`/admin/orders/${orderId}/status`, {
        orderStatus: nextStatus,
      });
      const updated = data.data.order;
      setOrders((prev) => prev.map((o) => (o._id === orderId ? updated : o)));
    } catch (err) {
      setError(err.message);
    } finally {
      setUpdatingId(null);
    }
  };

  return (
    <div className="floral-pattern-bg min-h-[80vh] py-10 px-4 sm:px-6 lg:px-8">
      <div className="max-w-7xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <span className="text-xs font-bold uppercase tracking-widest text-[#B91C1C]">
              MOJO Pizza - 2X Toppings Kitchen Queue
            </span>
            <h1 className="font-display text-3xl sm:text-4xl font-bold text-[#1F1715]">
              Live Order Management
            </h1>
          </div>

          <div className="flex items-center gap-3">
            <span
              className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold ${
                socketConnected
                  ? 'bg-[#DCFCE7] text-[#15803D]'
                  : 'bg-[#FAF1E6] text-[#6B5B53]'
              }`}
            >
              <Radio className="w-3.5 h-3.5" />
              {socketConnected ? 'Live Admin Feed On' : 'Connecting...'}
            </span>
            <button
              type="button"
              onClick={fetchOrders}
              className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#EADCD0] bg-white hover:bg-[#FAF1E6] text-sm font-semibold"
            >
              <RefreshCw className="w-4 h-4" />
              Refresh
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-sm font-semibold">
            {error}
          </div>
        )}

        {loading ? (
          <div className="h-64 rounded-3xl bg-white/70 border border-[#EADCD0] animate-pulse" />
        ) : orders.length === 0 ? (
          <div className="ornate-card rounded-3xl p-10 text-center space-y-3">
            <ChefHat className="w-12 h-12 text-[#B91C1C] mx-auto" />
            <h2 className="font-display text-2xl font-bold text-[#1F1715]">
              No Orders in Queue
            </h2>
            <p className="text-sm text-[#6B5B53]">
              Confirmed Razorpay orders will appear here automatically in real time.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {/* Mobile Cards */}
            <div className="md:hidden space-y-4">
              {orders.map((order) => (
                <div key={order._id} className="ornate-card rounded-2xl p-4 space-y-3">
                  <div className="flex items-start justify-between gap-2 border-b border-[#EADCD0] pb-2">
                    <div>
                      <p className="font-bold text-[#1F1715]">{order.orderNumber}</p>
                      <p className="text-xs text-[#6B5B53]">
                        {order.user?.name || 'Customer'} · {order.serviceType}
                      </p>
                      {order.kitchenToken && (
                        <p className="text-[11px] font-bold text-[#B91C1C] mt-0.5">
                          Token: {order.kitchenToken} · {order.receiptNumber}
                        </p>
                      )}
                    </div>
                    <div className="text-right">
                      <p className="font-bold text-[#B91C1C]">
                        {formatINR(order.totalPaise)}
                      </p>
                      <span
                        className={`px-2 py-0.5 rounded-full text-[10px] font-bold uppercase ${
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
                    </div>
                  </div>
                  <div className="space-y-1 text-xs">
                    {order.items.map((item, idx) => (
                      <p key={idx} className="text-[#1F1715]">
                        <strong>{item.quantity}x</strong> {item.title}
                      </p>
                    ))}
                  </div>
                  {order.paymentStatus === 'paid' && !order.adminApproved && (
                    <button
                      type="button"
                      disabled={updatingId === order._id}
                      onClick={() => handleApprove(order._id)}
                      className="w-full py-2.5 rounded-xl bg-[#15803D] text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Ticket className="w-3.5 h-3.5" />
                      Approve &amp; Issue Token + Receipt
                    </button>
                  )}
                  <div className="grid grid-cols-2 gap-1.5 pt-1">
                    {ORDER_STAGES.map((stage) => {
                      const isCurrent = order.orderStatus === stage;
                      const isGreen = stage === 'Delivered' && isCurrent;
                      return (
                        <button
                          key={stage}
                          type="button"
                          disabled={
                            order.paymentStatus !== 'paid' ||
                            updatingId === order._id ||
                            isCurrent
                          }
                          onClick={() => handleStatusChange(order._id, stage)}
                          className={`px-2 py-2 rounded-lg text-[11px] font-semibold transition-all ${
                            isGreen
                              ? 'bg-[#16A34A] text-white'
                              : isCurrent
                              ? 'bg-[#B91C1C] text-white'
                              : 'bg-[#FAF1E6] text-[#1F1715] disabled:opacity-40'
                          }`}
                        >
                          {stage}
                        </button>
                      );
                    })}
                  </div>
                </div>
              ))}
            </div>

            {/* Desktop Table */}
            <div className="hidden md:block ornate-card rounded-3xl p-6 overflow-x-auto">
              <table className="w-full text-left text-sm">
                <thead>
                  <tr className="text-xs uppercase tracking-wider text-[#6B5B53] border-b border-[#EADCD0]">
                    <th className="py-3 pr-4">Order &amp; Token</th>
                    <th className="py-3 px-3">Customer</th>
                    <th className="py-3 px-3">Items</th>
                    <th className="py-3 px-3">Service</th>
                    <th className="py-3 px-3">Total</th>
                    <th className="py-3 px-3">Payment / Approval</th>
                    <th className="py-3 pl-3">Stage Controls</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#F1E6DC]">
                  {orders.map((order) => (
                    <tr key={order._id}>
                      <td className="py-4 pr-4 align-top">
                        <p className="font-bold text-[#1F1715]">{order.orderNumber}</p>
                        <p className="text-[11px] text-[#6B5B53]">
                          {new Date(order.createdAt).toLocaleString()}
                        </p>
                        {order.kitchenToken && (
                          <div className="mt-1.5 inline-flex items-center gap-1 px-2 py-0.5 rounded bg-[#FFFBEB] border border-[#FCD34D] text-[11px] font-bold text-[#9A3412]">
                            <Ticket className="w-3 h-3" />
                            {order.kitchenToken}
                          </div>
                        )}
                      </td>
                      <td className="py-4 px-3 align-top">
                        <p className="font-semibold text-[#1F1715]">
                          {order.user?.name || 'Customer'}
                        </p>
                        <p className="text-xs text-[#6B5B53]">{order.user?.email}</p>
                        {order.review?.rating && (
                          <p className="mt-1 inline-flex items-center gap-1 text-[11px] font-bold text-[#D97706]">
                            <Star className="w-3 h-3 fill-amber-400" />
                            {order.review.rating}/5 reviewed
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-3 align-top space-y-1">
                        {order.items.map((item, idx) => (
                          <div key={idx} className="text-xs">
                            <span className="font-semibold text-[#1F1715]">
                              {item.quantity}x {item.title}
                            </span>
                            <p className="text-[11px] text-[#6B5B53]">
                              {item.base?.name} · {item.sauce?.name} · {item.cheese?.name}
                            </p>
                          </div>
                        ))}
                      </td>
                      <td className="py-4 px-3 align-top text-xs">
                        <span className="px-2 py-0.5 rounded-full bg-[#FAF1E6] text-[#9A3412] font-semibold">
                          {order.serviceType}
                        </span>
                        {order.deliveryAddress && (
                          <p className="text-[11px] text-[#6B5B53] mt-1 max-w-[180px]">
                            {order.deliveryAddress}
                          </p>
                        )}
                      </td>
                      <td className="py-4 px-3 align-top font-bold text-[#B91C1C]">
                        {formatINR(order.totalPaise)}
                      </td>
                      <td className="py-4 px-3 align-top space-y-2">
                        <span
                          className={`inline-block px-2.5 py-0.5 rounded-full text-xs font-bold uppercase ${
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
                        {order.paymentStatus === 'paid' && (
                          <div>
                            {order.adminApproved ? (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#15803D]">
                                <CheckCircle2 className="w-3.5 h-3.5" />
                                Approved ({order.receiptNumber})
                              </span>
                            ) : (
                              <button
                                type="button"
                                disabled={updatingId === order._id}
                                onClick={() => handleApprove(order._id)}
                                className="px-2.5 py-1 rounded-lg bg-[#15803D] hover:bg-[#166534] text-white text-[11px] font-semibold inline-flex items-center gap-1"
                              >
                                <Ticket className="w-3 h-3" />
                                Approve &amp; Token
                              </button>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-4 pl-3 align-top">
                        <div className="flex flex-wrap gap-1.5">
                          {ORDER_STAGES.map((stage) => {
                            const isCurrent = order.orderStatus === stage;
                            const isGreen = stage === 'Delivered' && isCurrent;
                            return (
                              <button
                                key={stage}
                                type="button"
                                disabled={
                                  order.paymentStatus !== 'paid' ||
                                  updatingId === order._id ||
                                  isCurrent
                                }
                                onClick={() => handleStatusChange(order._id, stage)}
                                className={`px-2.5 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                  isGreen
                                    ? 'bg-[#16A34A] text-white'
                                    : isCurrent
                                    ? 'bg-[#B91C1C] text-white'
                                    : 'bg-[#FAF1E6] text-[#1F1715] hover:bg-[#EADCD0] disabled:opacity-40'
                                }`}
                              >
                                {stage}
                              </button>
                            );
                          })}
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
