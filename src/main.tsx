import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { App } from './app/App';
import { seedIfAsked } from './dev/seed';
import './styles/tokens.css';
import './styles/base.css';
import './styles/shell.css';
import './styles/theme-clean.css';

const root = document.getElementById('root');
if (!root) throw new Error('#root not found');

void seedIfAsked().then(() => createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
));
