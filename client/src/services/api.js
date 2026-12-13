import axios from 'axios';

export const TOKEN_STORAGE_KEY = 'mojo_pizza_token';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
  timeout: 15000,
});

api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_STORAGE_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => response,
  (error) => {
    const message =
      error?.response?.data?.message ||
      error?.message ||
      'An unexpected network error occurred.';
    const normalized = new Error(message);
    normalized.status = error?.response?.status ?? null;
    normalized.data = error?.response?.data ?? null;
    return Promise.reject(normalized);
  }
);

export default api;
