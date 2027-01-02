import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './App';
import { installDevErrorReporter } from './core/api/devErrorReporter';
import './index.css';
import './core/styles/tokens.css';

installDevErrorReporter();

const rootEl = document.getElementById('root');
if (rootEl) {
  createRoot(rootEl).render(
    <StrictMode>
      <App />
    </StrictMode>,
  );
}
