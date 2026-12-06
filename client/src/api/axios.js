import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL
});

const retryDelays = [1000, 2500, 5000, 10000];
const apiStatusEvent = 'chronos:api-status';

function notifyApiStatus(status) {
  if (typeof window !== 'undefined') {
    window.dispatchEvent(new CustomEvent(apiStatusEvent, { detail: { status } }));
  }
}

api.interceptors.request.use((config) => {
  const token = localStorage.getItem('token');
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

api.interceptors.response.use(
  (response) => {
    notifyApiStatus('recovered');
    return response;
  },
  async (error) => {
    if (error.response?.status === 401) {
      localStorage.removeItem('token');
      if (window.location.pathname !== '/login') {
        window.location.assign('/login');
      }
    }

    const config = error.config;
    const isNetworkError = !error.response && !axios.isCancel(error);
    const method = String(config?.method || 'get').toLowerCase();
    const retryCount = config?.__chronosNetworkRetries || 0;
    if (isNetworkError && config && ['get', 'head', 'options'].includes(method)) {
      if (retryCount < retryDelays.length) {
        config.__chronosNetworkRetries = retryCount + 1;
        notifyApiStatus('retrying');
        await new Promise((resolve) => setTimeout(resolve, retryDelays[retryCount]));
        return api.request(config);
      }
      notifyApiStatus('offline');
    } else if (isNetworkError) {
      notifyApiStatus('offline');
    }

    return Promise.reject(error);
  }
);

export default api;
