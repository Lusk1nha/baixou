import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './app/App';
import { EntryGate } from './features/welcome';
import './styles/theme.css';

const root = document.getElementById('root');
if (root) {
  createRoot(root).render(
    <StrictMode>
      <EntryGate>
        <App />
      </EntryGate>
    </StrictMode>,
  );
}
