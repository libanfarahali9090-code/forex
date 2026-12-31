import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import App from './app/App';
import InstallApp from './components/InstallApp';
import { ToastProvider } from './components/ui';
import { AuthProvider, AuthShell } from './features/auth';
import './index.css';
import { configured } from './lib/supabase';

// Keeps the sign-in screen in the theme last used on this device.
try {
  if (localStorage.getItem('theme') === 'light') document.documentElement.dataset.theme = 'light';
} catch { /* preference only */ }

if ('serviceWorker' in navigator && import.meta.env.PROD) {
  window.addEventListener('load', () => { void navigator.serviceWorker.register('/sw.js').catch(() => {}); });
}

// Filters live in the URL, so URL updates must apply immediately (useTransitions={false}).
createRoot(document.getElementById('root')!).render(
  <StrictMode>
    {configured ? (
      <BrowserRouter useTransitions={false}>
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
    <InstallApp />
  </StrictMode>,
);
