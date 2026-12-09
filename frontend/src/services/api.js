import axios from 'axios';
import useAuthStore from '../store/authStore';

// Base URL mengarah ke backend yang berjalan di port 5000
const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || '/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

// Interceptor untuk menyematkan token JWT pada setiap request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token'); // Ambil token dari local storage
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => {
    return Promise.reject(error);
  }
);

// Interceptor response: otomatis logout kasir jika akses ditutup oleh Admin atau sesi tidak valid
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error.response?.status;
    const code = error.response?.data?.code;
    const message = error.response?.data?.message;
    const requestUrl = error.config?.url || '';

    const isLoginRequest = requestUrl.includes('/auth/login');
    if (status === 401 && !isLoginRequest) {
      const shouldForceLogout =
        code === 'KASIR_CLOSED' ||
        code === 'ACCOUNT_NOT_FOUND' ||
        code === 'INVALID_TOKEN' ||
        localStorage.getItem('token');

      if (shouldForceLogout) {
        if (message) {
          sessionStorage.setItem('auth_logout_reason', message);
        }
        useAuthStore.getState().logout();
        if (window.location.pathname !== '/login') {
          window.location.replace('/login?tab=kasir');
        }
      }
    }

    return Promise.reject(error);
  }
);

export default api;
