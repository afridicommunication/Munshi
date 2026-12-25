import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { registerSW } from 'virtual:pwa-register';
import App from './App.tsx';
import './index.css';

// Register Workbox PWA Service Worker for full offline shell caching
registerSW({
  immediate: true,
  onRegisterError(err) {
    console.warn('PWA Service Worker registration notice:', err);
  },
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
