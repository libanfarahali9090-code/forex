import { CheckCircle2, Download, X } from 'lucide-react';
import { useEffect, useState } from 'react';
import { install, manualSteps, useInstalled } from '../lib/install';
import { Button } from './ui';

const OPEN = 'open-install';
export const askToInstall = () => window.dispatchEvent(new Event(OPEN));

function dismissed() {
  try { return sessionStorage.getItem('install-dismissed') === '1'; } catch { return false; }
}

/** Invites the visitor to install the app. Shown once per visit until the app is installed. */
export default function InstallApp() {
  const installed = useInstalled();
  const [open, setOpen] = useState(() => !dismissed());
  const [help, setHelp] = useState('');

  useEffect(() => {
    const show = () => setOpen(true);
    window.addEventListener(OPEN, show);
    return () => window.removeEventListener(OPEN, show);
  }, []);

  if (installed || !open) return null;

  function close() {
    setOpen(false);
    setHelp('');
    try { sessionStorage.setItem('install-dismissed', '1'); } catch { /* preference only */ }
  }

  return (
    <section aria-label="Download the app"
      className="fixed inset-x-3 bottom-[calc(0.75rem+env(safe-area-inset-bottom))] z-50 mx-auto max-h-[85dvh] max-w-sm overflow-y-auto rounded-2xl border border-line bg-card p-5 shadow-2xl sm:right-5 sm:left-auto sm:mx-0 print:hidden">
      <button type="button" onClick={close} aria-label="Close" className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-lg text-muted hover:text-text">
        <X className="size-4.5" aria-hidden />
      </button>
      <div className="flex items-center gap-3 pr-8">
        <img src="/icon-192.png" alt="" className="size-14 rounded-2xl" />
        <div>
          <h2 className="text-base font-semibold">Download the app</h2>
          <p className="text-sm text-muted">Forex Command</p>
        </div>
      </div>
      <ul className="my-4 grid gap-2 text-sm">
        {['Opens from your home screen or desktop', 'Full screen, with no browser bars', 'Always up to date, nothing to reinstall'].map((text) => (
          <li key={text} className="flex items-center gap-2"><CheckCircle2 className="size-4 shrink-0 text-accent" aria-hidden />{text}</li>
        ))}
      </ul>
      {help && <p role="status" className="mb-3 rounded-lg bg-accent/12 p-3 text-sm">{help}</p>}
      <div className="grid gap-2">
        <Button onClick={async () => { if (!(await install())) setHelp(manualSteps()); }}>
          <Download className="size-4" aria-hidden /> Download app
        </Button>
        <button type="button" onClick={close} className="py-2 text-sm text-muted hover:text-text">Continue in browser</button>
      </div>
    </section>
  );
}
