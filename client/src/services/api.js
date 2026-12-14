import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'mojo_pizza_token';
const SLOW_THRESHOLD_MS = 3000;

const networkState = {
  activeRequests: 0,
  isColdSlow: false,
  serverStatus: 'idle', // 'idle' | 'ready' | 'unavailable'
  lastError: null,
  capabilities: null,
};

const listeners = new Set();
let slowTimer = null;
let warmUpPromise = null;

function notifyListeners() {
  const snapshot = getNetworkStatus();
  listeners.forEach((listener) => listener(snapshot));
}

export function getNetworkStatus() {
  return { ...networkState };
}

export function subscribeNetworkStatus(listener) {
  listeners.add(listener);
  listener(getNetworkStatus());
  return () => {
    listeners.delete(listener);
  };
}

function beginRequest() {
  networkState.activeRequests += 1;
  if (!slowTimer) {
    slowTimer = setTimeout(() => {
      slowTimer = null;
      if (networkState.activeRequests > 0) {
        networkState.isColdSlow = true;
        notifyListeners();
      }
    }, SLOW_THRESHOLD_MS);
  }
  notifyListeners();
}

function endRequest() {
  networkState.activeRequests = Math.max(0, networkState.activeRequests - 1);
  if (networkState.activeRequests === 0) {
    if (slowTimer) {
      clearTimeout(slowTimer);
      slowTimer = null;
    }
    networkState.isColdSlow = false;
  }
}

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 60000,
});

api.interceptors.request.use(
  (config) => {
    beginRequest();
    const token = localStorage.getItem(TOKEN_STORAGE_KEY);
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    endRequest();
    notifyListeners();
    return Promise.reject(error);
  }
);

api.interceptors.response.use(
  (response) => {
    endRequest();
    if (response?.data?.capabilities) {
      networkState.capabilities = response.data.capabilities;
    }
    networkState.serverStatus = 'ready';
    networkState.lastError = null;
    notifyListeners();
    return response;
  },
  (error) => {
    endRequest();
    const status = error?.response?.status ?? null;
    const message =
      error?.response?.data?.message ||
      error?.message ||
      'An unexpected network error occurred.';

    if (error?.response?.data?.capabilities) {
      networkState.capabilities = error.response.data.capabilities;
    }

    const isHealthDbDown =
      status === 503 && error?.response?.data?.db === 'disconnected';
    const isProxyGatewayError =
      (status === 502 || status === 503 || status === 504) &&
      typeof error?.response?.data?.success !== 'boolean';
    const isUnavailable =
      error?.code === 'ECONNABORTED' ||
      !error?.response ||
      isHealthDbDown ||
      isProxyGatewayError;

    if (isUnavailable) {
      networkState.serverStatus = 'unavailable';
      networkState.lastError = message;
    } else {
      networkState.serverStatus = 'ready';
      networkState.lastError = null;
    }
    notifyListeners();

    const normalized = new Error(message);
    normalized.status = status;
    normalized.data = error?.response?.data ?? null;
    return Promise.reject(normalized);
  }
);

export function warmUpServer({ force = false } = {}) {
  if (!force && warmUpPromise) {
    return warmUpPromise;
  }

  warmUpPromise = api
    .get('/health')
    .then((res) => res.data)
    .catch((err) => {
      if (err?.data?.capabilities) {
        networkState.capabilities = err.data.capabilities;
        notifyListeners();
      }
      return null;
    })
    .finally(() => {
      warmUpPromise = null;
    });

  return warmUpPromise;
}

export default api;
