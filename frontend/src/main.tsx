import React from 'react';
import ReactDOM from 'react-dom/client';
import { initWasmMain } from './lib/wasmRuntime';
import { initWasm } from './lib/wasm';
import { flushSubmissionQueue } from './lib/offlineQueue';
import './index.css';
import '@/effects/effects.css';

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    flushSubmissionQueue().catch(() => {});
  });
  setTimeout(() => {
    flushSubmissionQueue().catch(() => {});
  }, 1500);

  if (import.meta.env.PROD && 'serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      navigator.serviceWorker
        .register('/sw.js')
        .then(() => {
          navigator.serviceWorker.addEventListener('message', (event) => {
            if (event.data?.type === 'FLUSH_SUBMISSION_QUEUE') {
              flushSubmissionQueue().catch(() => {});
            }
          });
        })
        .catch(() => {});
    });
  }
}

async function bootstrap() {
  // Start Worker WASM warm-up in parallel while main runtime initializes streaming WASM
  void initWasm();
  await initWasmMain();
  const { App } = await import('./App');
  ReactDOM.createRoot(document.getElementById('root')!).render(
    <React.StrictMode>
      <App />
    </React.StrictMode>
  );
}

void bootstrap();
