import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App';
import { ToastProvider } from './components/ui';
import { AuthProvider, AuthShell } from './features/auth';
import './index.css';
import { configured } from './lib/supabase';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configured ? (
      <BrowserRouter>
        <ToastProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </ToastProvider>
      </BrowserRouter>
    ) : (
      <AuthShell title="Setup required">
        <p className="text-sm text-muted">
          Set VITE_SUPABASE_URL and VITE_SUPABASE_PUBLISHABLE_KEY, then restart. See docs/SETUP.md.
        </p>
      </AuthShell>
    )}
  </StrictMode>,
);
