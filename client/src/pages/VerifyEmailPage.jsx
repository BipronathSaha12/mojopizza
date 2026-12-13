import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import { CheckCircle2, XCircle } from 'lucide-react';
import api from '../services/api';

export default function VerifyEmailPage() {
  const { token } = useParams();
  const [status, setStatus] = useState('verifying');
  const [message, setMessage] = useState('Verifying your email address...');

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const { data } = await api.get(`/auth/verify/${token}`);
        if (active) {
          setStatus('success');
          setMessage(data.message || 'Email verified successfully.');
        }
      } catch (err) {
        if (active) {
          setStatus('error');
          setMessage(err.message);
        }
      }
    })();
    return () => {
      active = false;
    };
  }, [token]);

  return (
    <div className="min-h-[70vh] floral-pattern-bg flex items-center justify-center px-4 py-12">
      <div className="w-full max-w-md ornate-card rounded-3xl p-8 text-center space-y-4">
        {status === 'verifying' && (
          <div className="animate-spin rounded-full h-10 w-10 border-4 border-[#B91C1C] border-t-transparent mx-auto" />
        )}
        {status === 'success' && (
          <CheckCircle2 className="w-12 h-12 text-[#15803D] mx-auto" />
        )}
        {status === 'error' && (
          <XCircle className="w-12 h-12 text-[#B91C1C] mx-auto" />
        )}
        <h1 className="font-display text-2xl font-bold text-[#1F1715]">
          Email Verification
        </h1>
        <p className="text-sm text-[#6B5B53]">{message}</p>
        <div className="pt-2">
          <Link
            to="/login"
            className="inline-block px-6 py-2.5 rounded-xl bg-[#B91C1C] text-white text-sm font-semibold"
          >
            Continue to Sign In
          </Link>
        </div>
      </div>
    </div>
  );
}
