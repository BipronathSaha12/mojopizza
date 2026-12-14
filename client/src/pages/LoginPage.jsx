import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { ExternalLink, LogIn, RefreshCw } from 'lucide-react';
import api from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function LoginPage() {
  const { loginCustomer } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();
  const redirectTo = location.state?.from?.pathname || '/';

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [resending, setResending] = useState(false);
  const [resendInfo, setResendInfo] = useState(null);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setResendInfo(null);
    setSubmitting(true);
    try {
      const user = await loginCustomer(email, password);
      if (user.role === 'admin') {
        navigate('/admin/orders', { replace: true });
      } else {
        navigate(redirectTo, { replace: true });
      }
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleResendVerification = async () => {
    if (!email) return;
    setResending(true);
    setResendInfo(null);
    try {
      const { data } = await api.post('/auth/resend-verification', { email });
      const autoVerified = Boolean(data.data?.autoVerified);
      if (autoVerified) {
        setError('');
      }
      setResendInfo({
        message: data.message,
        autoVerified,
        previewUrl: data.data?.delivery?.previewUrl || null,
      });
    } catch (err) {
      setResendInfo({ message: err.message, autoVerified: false, previewUrl: null });
    } finally {
      setResending(false);
    }
  };

  const needsVerification = error.toLowerCase().includes('verify your email');
  const showDemoBox = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true';

  const handleDemoCustomerLogin = async () => {
    const demoEmail = 'customer@mojopizza.demo';
    const demoPass = 'Customer@Mojo2026!';
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
    setSubmitting(true);
    try {
      await loginCustomer(demoEmail, demoPass);
      navigate(redirectTo, { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] floral-pattern-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md ornate-card rounded-3xl p-8">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#FEE2E2] text-[#B91C1C] flex items-center justify-center mx-auto mb-3">
            <LogIn className="w-6 h-6" />
          </div>
          <h1 className="font-display text-3xl font-bold text-[#1F1715]">
            Welcome Back
          </h1>
          <p className="text-sm text-[#6B5B53] mt-1">
            Sign in to build custom pizzas &amp; track deliveries live
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-sm space-y-2">
              <p>{error}</p>
              {needsVerification && email && (
                <button
                  type="button"
                  disabled={resending}
                  onClick={handleResendVerification}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg bg-white text-[#B91C1C] text-xs font-semibold border border-[#FECACA] hover:bg-[#FFF5F5]"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  {resending ? 'Sending...' : 'Resend verification email'}
                </button>
              )}
            </div>
          )}

          {resendInfo && (
            <div
              className={`p-3 rounded-xl text-xs space-y-1.5 ${
                resendInfo.autoVerified
                  ? 'bg-[#DCFCE7] text-[#14532D]'
                  : 'bg-[#FEF3C7] text-[#78350F]'
              }`}
            >
              <p>{resendInfo.message}</p>
              {resendInfo.previewUrl && (
                <a
                  href={resendInfo.previewUrl}
                  target="_blank"
                  rel="noreferrer"
                  className="inline-flex items-center gap-1 font-semibold text-[#B91C1C] underline"
                >
                  Open Verification Email Preview
                  <ExternalLink className="w-3 h-3" />
                </a>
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
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53]">
                Password
              </label>
              <Link
                to="/forgot-password"
                className="text-xs font-semibold text-[#C2410C] hover:underline"
              >
                Forgot password?
              </Link>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="••••••••"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
            />
          </div>
          <button
            type="submit"
            disabled={submitting}
            className="w-full py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold shadow-sm disabled:opacity-60"
          >
            {submitting ? 'Signing In...' : 'Sign In'}
          </button>
        </form>

        {showDemoBox && (
          <div className="mt-5 rounded-2xl bg-[#FAF1E6] border border-[#EADCD0] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#9A3412]">
                Demo Customer Account
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#DCFCE7] text-[#15803D]">
                Pre-Verified
              </span>
            </div>
            <p className="text-xs text-[#4B3F39]">
              Email: <code>customer@mojopizza.demo</code>
              <br />
              Password: <code>Customer@Mojo2026!</code>
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={handleDemoCustomerLogin}
              className="w-full py-2.5 rounded-xl bg-[#1F1715] hover:bg-black text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              1-Click Sign In as Demo Customer
            </button>
          </div>
        )}

        <div className="mt-6 text-center text-sm text-[#6B5B53] space-y-2">
          <p>
            New to MOJO Pizza?{' '}
            <Link
              to="/register"
              className="text-[#B91C1C] font-semibold hover:underline"
            >
              Register now
            </Link>
          </p>
          <p className="text-xs">
            Store staff?{' '}
            <Link
              to="/admin/login"
              className="text-[#9A3412] font-semibold hover:underline"
            >
              Admin Portal Sign In
            </Link>
          </p>
        </div>
      </div>
    </div>
  );
}
