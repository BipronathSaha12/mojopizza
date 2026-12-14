import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Clock, ExternalLink, Info, KeyRound } from 'lucide-react';
import api, {
  getNetworkStatus,
  subscribeNetworkStatus,
  warmUpServer,
} from '../services/api';

export default function ForgotPasswordPage() {
  const [email, setEmail] = useState('');
  const [result, setResult] = useState(null);
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [network, setNetwork] = useState(getNetworkStatus);

  useEffect(() => {
    const unsubscribe = subscribeNetworkStatus(setNetwork);
    warmUpServer();
    return unsubscribe;
  }, []);

  const resetDisabledByConfig =
    network.capabilities !== null &&
    network.capabilities.passwordResetEnabled === false;

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResult(null);
    setSubmitting(true);
    try {
      const { data } = await api.post('/auth/forgot-password', { email });
      setResult({
        message: data.message,
        smtpConfigured: data.data?.smtpConfigured,
        throttled: Boolean(data.data?.throttled),
        delivery: data.data?.delivery || null,
      });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[70vh] floral-pattern-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md ornate-card rounded-3xl p-8">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#FFEDD5] text-[#C2410C] flex items-center justify-center mx-auto mb-3">
            <KeyRound className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#1F1715]">
            Forgot Password
          </h1>
          <p className="text-sm text-[#6B5B53] mt-1">
            Enter your email and we&apos;ll send a 30-minute reset link
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {resetDisabledByConfig && (
            <div className="p-4 rounded-2xl bg-[#FEF3C7] border border-[#FCD34D] text-[#78350F] text-xs space-y-2">
              <p className="font-semibold flex items-center gap-1.5">
                <Info className="w-4 h-4 text-[#B45309] shrink-0" />
                Password Reset Emails Paused in Demo Mode
              </p>
              <p>
                This deployment runs without a custom verified mail domain, so
                password reset emails are currently disabled. You can create a
                new instant-active account or contact the store admin.
              </p>
              <Link
                to="/register"
                className="inline-block font-semibold text-[#B91C1C] underline"
              >
                Create a new account instead
              </Link>
            </div>
          )}

          {error && (
            <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-sm">
              {error}
            </div>
          )}

          {result && (
            <div
              className={`p-4 rounded-2xl border text-sm space-y-2 ${result.smtpConfigured
                  ? 'bg-[#DCFCE7] border-[#86EFAC] text-[#14532D]'
                  : 'bg-[#FEF3C7] border-[#FCD34D] text-[#78350F]'
                }`}
            >
              <p className="font-medium">{result.message}</p>

              {!result.smtpConfigured && import.meta.env.DEV && (
                <div className="text-xs space-y-2 bg-white/70 rounded-xl p-3 border border-[#FDE68A]">
                  <p className="flex items-start gap-1.5">
                    <AlertTriangle className="w-4 h-4 text-[#B45309] shrink-0 mt-0.5" />
                    <span>
                      <strong>Local Dev Test Inbox Active:</strong> Click below to open
                      your Ethereal reset email and set a new password right away. (To
                      send to real personal inboxes, replace{' '}
                      <code>SMTP_USER</code> / <code>SMTP_PASS</code> in{' '}
                      <code>server/.env</code>.)
                    </span>
                  </p>
                  {result.throttled ? (
                    <p className="flex items-center gap-1.5 text-[#92400E] font-medium">
                      <Clock className="w-3.5 h-3.5 shrink-0" />
                      A reset email was already generated within the last 60 seconds.
                      Please wait a minute before requesting another.
                    </p>
                  ) : result.delivery?.previewUrl ? (
                    <a
                      href={result.delivery.previewUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full py-2 px-3 rounded-lg bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      Open Reset Email (Ethereal Inbox)
                      <ExternalLink className="w-3.5 h-3.5" />
                    </a>
                  ) : (
                    <p className="text-[11px] text-[#92400E]">
                      No account for <strong>{email}</strong> was found in the local
                      database yet. Please{' '}
                      <Link to="/register" className="underline font-semibold">
                        register
                      </Link>{' '}
                      first.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}

          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
              Email Address
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="you@example.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
            />
          </div>
          <button
            type="submit"
            disabled={submitting || resetDisabledByConfig}
            className="w-full py-3 rounded-xl bg-[#C2410C] hover:bg-[#9A3412] text-white font-semibold shadow-sm disabled:opacity-60"
          >
            {submitting ? 'Sending Link...' : 'Send Reset Link'}
          </button>
        </form>

        <p className="mt-6 text-center text-sm text-[#6B5B53]">
          <Link to="/login" className="text-[#B91C1C] font-semibold hover:underline">
            Back to Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
