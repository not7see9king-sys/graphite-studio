import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import './index.css';
import { App } from './App';
import { initBloodGate } from './engine/bloodGate';

// The Blood rules gate loads beside the first paint; structure verdicts fall back to the
// TypeScript table until it is ready (and permanently, if it fails). Same rules - parity
// is a tested contract - so this fetch changes provenance, never the verdict.
void initBloodGate();

const rootEl = document.getElementById('root');
if (!rootEl) {
  throw new Error('Root element #root not found');
}

createRoot(rootEl).render(
  <StrictMode>
    <App />
  </StrictMode>
);
