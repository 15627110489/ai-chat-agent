import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import 'highlight.js/styles/github-dark.css';
import 'katex/dist/katex.min.css';
import App from './App.tsx';
import './index.css';
import './tokens.css';
import './workbench.css';
import './rail.css';

// Default to clean Codex light-first theme (user can still switch to dark in Settings)
const savedTheme = localStorage.getItem('ai_chat_theme') || 'light';
document.documentElement.dataset.theme = savedTheme;

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>
);
