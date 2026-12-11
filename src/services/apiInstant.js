import axios from 'axios';
import { useAuthStore } from '../store/authStore';

const apiInstant = axios.create({
  baseURL: import.meta.env.VITE_BASE_URL || 'http://localhost:5000/api',
  headers: {
    'Content-Type': 'application/json',
  },
});

apiInstant.interceptors.request.use(
  (config) => {
    const token = useAuthStore.getState().accessToken;
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

apiInstant.interceptors.response.use(
  (response) => response,
  (error) => {
    const status = error?.response?.status;
    const requestUrl = error?.config?.url || '';

    if (status === 401 && !requestUrl.includes('/auth/login')) {
      useAuthStore.getState().logout();
    }

    const message =
      error?.response?.data?.message ||
      error?.message ||
      'Something went wrong';

    return Promise.reject(new Error(message));
  }
);

export default apiInstant;
