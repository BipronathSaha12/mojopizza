import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export default function AdminLoginPage() {
  const { loginAdmin } = useAuth();
  const navigate = useNavigate();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSubmitting(true);
    try {
      await loginAdmin(email, password);
      navigate('/admin/orders', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  const showDemoBox = import.meta.env.DEV || import.meta.env.VITE_DEMO_MODE === 'true';

  const handleDemoAdminLogin = async () => {
    const demoEmail = 'admin@pizzaburgwari.com';
    const demoPass = 'Admin@Wari2026!';
    setEmail(demoEmail);
    setPassword(demoPass);
    setError('');
    setSubmitting(true);
    try {
      await loginAdmin(demoEmail, demoPass);
      navigate('/admin/orders', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-[75vh] floral-pattern-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md ornate-card rounded-3xl p-8 border-2 border-[#B91C1C]/20">
        <div className="text-center mb-6">
          <div className="w-12 h-12 rounded-2xl bg-[#1F1715] text-amber-300 flex items-center justify-center mx-auto mb-3">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <span className="text-[11px] font-bold uppercase tracking-widest text-[#B91C1C]">
            Isolated Staff Access
          </span>
          <h1 className="font-display text-3xl font-bold text-[#1F1715] mt-1">
            Admin Portal Sign In
          </h1>
          <p className="text-sm text-[#6B5B53] mt-1">
            MOJO Pizza - 2X Toppings Kitchen &amp; Inventory Console
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          {error && (
            <div className="p-3 rounded-xl bg-[#FEE2E2] text-[#991B1B] text-sm">
              {error}
            </div>
          )}
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
              Admin Email
            </label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="admin@pizzaburgwari.com"
              className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white focus:outline-none focus:ring-2 focus:ring-[#B91C1C]/30"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
              Admin Password
            </label>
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
            className="w-full py-3 rounded-xl bg-[#1F1715] hover:bg-black text-white font-semibold shadow-sm disabled:opacity-60"
          >
            {submitting ? 'Verifying Admin...' : 'Access Admin Console'}
          </button>
        </form>

        {showDemoBox && (
          <div className="mt-5 rounded-2xl bg-[#FAF1E6] border border-[#EADCD0] p-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wider text-[#B91C1C]">
                Demo Admin Account
              </span>
              <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-[#FEE2E2] text-[#B91C1C]">
                Kitchen &amp; Stock
              </span>
            </div>
            <p className="text-xs text-[#4B3F39]">
              Email: <code>admin@pizzaburgwari.com</code>
              <br />
              Password: <code>Admin@Wari2026!</code>
            </p>
            <button
              type="button"
              disabled={submitting}
              onClick={handleDemoAdminLogin}
              className="w-full py-2.5 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white text-xs font-semibold transition-colors disabled:opacity-50"
            >
              1-Click Sign In as Demo Admin
            </button>
          </div>
        )}

        <p className="mt-6 text-center text-xs text-[#6B5B53]">
          Customer ordering?{' '}
          <Link to="/login" className="text-[#B91C1C] font-semibold hover:underline">
            Return to Customer Sign In
          </Link>
        </p>
      </div>
    </div>
  );
}
