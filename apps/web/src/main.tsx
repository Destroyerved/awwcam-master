import React from 'react';
import ReactDOM from 'react-dom/client';
import App from './App';
import { PwaPrompts } from './pwa/PwaPrompts';
import { initNativeShell } from './native/nativeShell';
import './styles/fonts.css';
import './styles/index.css';

ReactDOM.createRoot(document.getElementById('root')!).render(
  <React.StrictMode>
    <App />
    <PwaPrompts />
  </React.StrictMode>
);

void initNativeShell();

// In local dev, drop service workers and caches left by production builds so the shell is never stale.
// Production registration happens in <PwaPrompts /> via vite-plugin-pwa.
if (import.meta.env.DEV && 'serviceWorker' in navigator) {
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
}
