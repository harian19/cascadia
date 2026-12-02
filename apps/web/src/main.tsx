import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { HashRouter } from 'react-router-dom';
import { App } from './App.tsx';
import '@fontsource/shrikhand';
import '@fontsource-variable/rubik';
import './theme/tokens.css';
import './theme/base.css';
import './theme/components.css';
import { VibeSwitcher } from './ui/VibeSwitcher.tsx';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <HashRouter>
      <App />
      <VibeSwitcher />
    </HashRouter>
  </StrictMode>,
);
