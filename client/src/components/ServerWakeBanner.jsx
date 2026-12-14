import { useEffect, useState } from 'react';
import { AlertTriangle, Flame, RefreshCw } from 'lucide-react';
import {
  getNetworkStatus,
  subscribeNetworkStatus,
  warmUpServer,
} from '../services/api';

export default function ServerWakeBanner() {
  const [status, setStatus] = useState(getNetworkStatus);
  const [retrying, setRetrying] = useState(false);

  useEffect(() => {
    const unsubscribe = subscribeNetworkStatus(setStatus);
    warmUpServer();
    return unsubscribe;
  }, []);

  const handleRetry = async () => {
    setRetrying(true);
    await warmUpServer({ force: true });
    setRetrying(false);
  };

  if (status.isColdSlow) {
    return (
      <div
        role="status"
        aria-live="polite"
        className="bg-[#FEF3C7] border-b border-[#FCD34D] text-[#78350F] px-4 py-2.5 text-xs sm:text-sm"
      >
        <div className="max-w-6xl mx-auto flex items-center justify-center gap-2 text-center">
          <Flame className="w-4 h-4 text-[#C2410C] animate-pulse shrink-0" />
          <span>
            <strong>Waking up the kitchen server...</strong> Free hosting cold
            start takes ~30–45s on first visit. Your request will finish
            automatically.
          </span>
        </div>
      </div>
    );
  }

  if (status.serverStatus === 'unavailable') {
    return (
      <div
        role="alert"
        className="bg-[#FEE2E2] border-b border-[#FECACA] text-[#991B1B] px-4 py-2.5 text-xs sm:text-sm"
      >
        <div className="max-w-6xl mx-auto flex flex-wrap items-center justify-center gap-3 text-center">
          <span className="inline-flex items-center gap-1.5">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <span>
              Kitchen server is still starting or temporarily unreachable.
            </span>
          </span>
          <button
            type="button"
            disabled={retrying}
            onClick={handleRetry}
            className="inline-flex items-center gap-1.5 px-3 py-1 rounded-lg bg-white text-[#B91C1C] font-semibold border border-[#FECACA] hover:bg-[#FFF5F5] disabled:opacity-60"
          >
            <RefreshCw
              className={`w-3.5 h-3.5 ${retrying ? 'animate-spin' : ''}`}
            />
            {retrying ? 'Connecting...' : 'Retry Connection'}
          </button>
        </div>
      </div>
    );
  }

  return null;
}
