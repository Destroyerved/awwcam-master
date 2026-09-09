import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
  </React.StrictMode>
);

// Register Service Worker for offline app-shell if supported
if ('serviceWorker' in navigator && !window.location.hostname.includes('test')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker
      .register('/sw.js')
      .catch((err) => {
        // Non-blocking offline warning
        console.debug('[PWA] Service worker registration ignored:', err);
      });
  });
}
