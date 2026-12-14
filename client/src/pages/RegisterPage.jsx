import { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  AlertTriangle,
  CheckCircle2,
  ExternalLink,
  Mail,
  RefreshCw,
  UserPlus,
} from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function RegisterPage() {
  const { registerCustomer } = useAuth();
  const [form, setForm] = useState({
    name: '',
    email: '',
    phone: '',
    password: '',
  });
  const [error, setError] = useState('');
  const [result, setResult] = useState(null);
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendNote, setResendNote] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResendNote('');
    setSubmitting(true);
    try {
      const res = await registerCustomer(form);
      setResult({
        message: res.message,
        email: res.data?.user?.email || form.email,
        autoVerified: Boolean(res.data?.autoVerified),
        delivery: res.data?.delivery || { transport: 'json' },
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResend = async () => {
    if (!result?.email) return;
    setResending(true);
    setResendNote('');
    try {
      const { data } = await api.post('/auth/resend-verification', {
        email: result.email,
      });
      setResult((prev) => ({
        ...prev,
        message: data.message,
        delivery: data.data?.delivery || prev.delivery,
      }));
      setResendNote('A fresh verification link has been generated.');
    } catch (err) {
      setResendNote(err.message);
    } finally {
      setResending(false);
    }
  };

  const isAutoVerified = Boolean(result?.autoVerified);
  const isRealSmtp =
    isAutoVerified ||
    result?.delivery?.transport === 'smtp' ||
    result?.delivery?.transport === 'resend' ||
    result?.delivery?.transport === 'brevo';
  const previewUrl = result?.delivery?.previewUrl;

  return (
    <div className="min-h-[75vh] floral-pattern-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md ornate-card rounded-3xl p-8">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center mx-auto mb-3">
            <UserPlus className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl font-bold text-[#1F1715]">
            Create Customer Account
          </h1>
          <p className="text-sm text-[#6B5B53] mt-1">
            Join MOJO Pizza - 2X Toppings for live order tracking &amp; custom builds
          </p>
        </div>

        {result ? (
          <div
            className={`rounded-2xl border p-5 text-center space-y-3 ${
              isRealSmtp
                ? 'bg-[#DCFCE7] border-[#86EFAC]'
                : 'bg-[#FEF3C7] border-[#FCD34D]'
            }`}
          >
            {isRealSmtp ? (
              <CheckCircle2 className="w-10 h-10 text-[#15803D] mx-auto" />
            ) : (
              <AlertTriangle className="w-10 h-10 text-[#B45309] mx-auto" />
            )}

            <p
              className={`text-sm font-semibold ${
                isRealSmtp ? 'text-[#14532D]' : 'text-[#78350F]'
              }`}
            >
              {result.message}
            </p>

            {isAutoVerified ? (
              <p className="text-xs text-[#166534]">
                Account <strong>{result.email}</strong> is active and ready for checkout.
              </p>
            ) : isRealSmtp ? (
              <p className="text-xs text-[#166534] inline-flex items-center gap-1 justify-center">
                <Mail className="w-3.5 h-3.5" />
                Sent to <strong>{result.email}</strong>. Check your Inbox &amp; Spam folder.
              </p>
            ) : import.meta.env.DEV ? (
              <div className="text-xs text-[#78350F] space-y-2 text-left bg-white/70 rounded-xl p-3 border border-[#FDE68A]">
                <p>
                  <strong>Local Dev Test Inbox Active:</strong> Click below to open your
                  Ethereal verification email and activate{' '}
                  <strong>{result.email}</strong> right away. (To send to real personal
                  inboxes, add your Brevo, Resend, or Gmail SMTP credentials in{' '}
                  <code>server/.env</code>.)
                </p>
                {previewUrl ? (
                  <a
                    href={previewUrl}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full py-2 px-3 rounded-lg bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    Open Verification Email (Ethereal Inbox)
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                ) : (
                  <p>
                    Check the backend server terminal for{' '}
                    <code>[Mail Dev Link] Verify URL</code>, or configure real SMTP/Resend
                    credentials in <code>server/.env</code>.
                  </p>
                )}
              </div>
            ) : (
              <p className="text-xs text-[#78350F]">
                Verification email delivery is currently unavailable. Please contact support
                or try again shortly.
              </p>
            )}

            {resendNote && (
              <p className="text-xs font-medium text-[#1F1715]">{resendNote}</p>
            )}

            {!isAutoVerified && (
              <div className="pt-2 flex flex-wrap items-center justify-center gap-2">
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResend}
                  className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl border border-[#EADCD0] bg-white hover:bg-[#FAF1E6] text-xs font-semibold text-[#1F1715] disabled:opacity-50"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {resending ? 'Sending...' : 'Resend Verification'}
                </button>
                <Link
                  to="/login"
                  className="inline-block px-5 py-2 rounded-xl bg-[#B91C1C] text-white text-xs font-semibold"
                >
                  Go to Sign In
                </Link>
              </div>
            )}
            {isAutoVerified && (
              <div className="pt-2">
                <Link
                  to="/login"
                  className="inline-block px-5 py-2.5 rounded-xl bg-[#15803D] hover:bg-[#166534] text-white text-xs font-semibold"
                >
                  Sign In Now
                </Link>
              </div>
            )}
          </div>
        ) : (
          <form onSubmit={handleSubmit} className="space-y-4">
            {error && (
              <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-sm">
                {error}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                Full Name
              </label>
              <input
                type="text"
                required
                minLength={2}
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="Aarav Sen"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                Email Address
              </label>
              <input
                type="email"
                required
                value={form.email}
                onChange={(e) => setForm({ ...form, email: e.target.value })}
                placeholder="you@example.com"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                Phone Number
              </label>
              <input
                type="tel"
                value={form.phone}
                onChange={(e) => setForm({ ...form, phone: e.target.value })}
                placeholder="+91 98XXXXXXXX"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                Password (min 8 characters)
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={form.password}
                onChange={(e) => setForm({ ...form, password: e.target.value })}
                placeholder="••••••••"
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold shadow-sm disabled:opacity-60"
            >
              {submitting ? 'Creating Account...' : 'Create Account'}
            </button>
          </form>
        )}

        <p className="mt-6 text-center text-sm text-[#6B5B53]">
          Already verified?{' '}
          <Link to="/login" className="text-[#B91C1C] font-semibold hover:underline">
            Sign in here
          </Link>
        </p>
      </div>
    </div>
  );
}
