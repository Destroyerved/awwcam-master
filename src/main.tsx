import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register Service Worker for offline app-shell if supported (production only)
if ('serviceWorker' in navigator) {
  const isDevOrLocalhost = Boolean(
    import.meta.env.DEV ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '[::1]' ||
    window.location.hostname === '127.0.0.1'
  );

  if (isDevOrLocalhost) {
    // In local dev, unregister service workers and purge caches to prevent stale shell caching
    navigator.serviceWorker.getRegistrations().then((registrations) => {
      for (const registration of registrations) {
        registration.unregister();
      }
    });
    if ('caches' in window) {
      caches.keys().then((keys) => {
        for (const key of keys) {
          caches.delete(key);
        }
      });
    }
  } else if (!window.location.hostname.includes('test')) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .catch((err) => {
          // Non-blocking offline warning
          console.debug('[PWA] Service worker registration ignored:', err);
        });
    });
  }
}
