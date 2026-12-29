import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { initBloodGate } from './engine/bloodGate';

// The Blood rules gate loads beside the first paint; structure verdicts fall back to the
// TypeScript table until it is ready (and permanently, if it fails). Same rules - parity
// is a tested contract - so this fetch changes provenance, never the verdict.
void initBloodGate();

// Register the offline-capable PWA Service Worker on web builds only (never inside Tauri).
if (
  typeof window !== 'undefined' &&
  !('__TAURI_INTERNALS__' in window) &&
  'serviceWorker' in navigator &&
  (window.location.protocol === 'https:' ||
    window.location.hostname === 'localhost' ||
    window.location.hostname === '127.0.0.1')
) {
  window.addEventListener('load', () => {
    void navigator.serviceWorker.register('./sw.js').catch(() => {});
  });
}

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
