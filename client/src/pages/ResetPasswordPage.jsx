import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, LockKeyhole } from 'lucide-react';
import api from '../services/api';

export default function ResetPasswordPage() {
  const { token } = useParams();
  const [password, setPassword] = useState('');
  const [confirm, setConfirm] = useState('');
  const [error, setError] = useState('');
  const [done, setDone] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    if (password !== confirm) {
      setError('Passwords do not match.');
      return;
    }
    setSubmitting(true);
    try {
      await api.post(`/auth/reset-password/${token}`, { password });
      setDone(true);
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
            <LockKeyhole className="w-6 h-6" />
          </div>
          <h1 className="font-display text-2xl font-bold text-[#1F1715]">
            Set New Password
          </h1>
        </div>

        {done ? (
          <div className="text-center space-y-4">
            <CheckCircle2 className="w-12 h-12 text-[#15803D] mx-auto" />
            <p className="text-sm text-[#14532D]">
              Your password has been updated.
            </p>
            <Link
              to="/login"
              className="inline-block px-6 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold"
            >
              Sign In Now
            </Link>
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
                New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold uppercase tracking-wider text-[#6B5B53] mb-1">
                Confirm New Password
              </label>
              <input
                type="password"
                required
                minLength={8}
                value={confirm}
                onChange={(e) => setConfirm(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl border border-[#EADCD0] bg-white"
              />
            </div>
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3 rounded-xl bg-[#B91C1C] hover:bg-[#991B1B] text-white font-semibold disabled:opacity-60"
            >
              {submitting ? 'Updating...' : 'Update Password'}
            </button>
          </form>
        )}
      </div>
    </div>
  );
}
