import { LoaderCircle, type LucideIcon } from 'lucide-react';
import {
  createContext, useCallback, useContext, useEffect, useId, useRef, useState,
  type ButtonHTMLAttributes, type InputHTMLAttributes, type ReactNode, type SelectHTMLAttributes,
} from 'react';

type Variant = 'primary' | 'secondary' | 'danger';
const variants: Record<Variant, string> = {
  primary: 'bg-accent-btn text-on-accent border-transparent hover:brightness-110',
  secondary: 'bg-transparent text-text border-line hover:bg-bg-2',
  danger: 'bg-transparent text-danger border-line hover:bg-bg-2',
};

export function Button({
  variant = 'primary', busy, className = '', children, disabled, ...props
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; busy?: boolean }) {
  return (
    <button
      type="button"
      {...props}
      disabled={disabled || busy}
      className={`inline-flex h-11 items-center justify-center gap-2 rounded-md border px-4 text-sm font-medium transition disabled:cursor-not-allowed disabled:opacity-50 md:h-9 ${variants[variant]} ${className}`}
    >
      {busy && <LoaderCircle className="size-4 animate-spin" aria-hidden />}
      {children}
    </button>
  );
}

const control =
  'h-11 w-full min-w-0 rounded-md border border-line bg-bg-2 px-3 text-base text-text placeholder:text-muted disabled:opacity-60 md:h-9 md:text-sm';

export function Input({ label, hint, ...props }: InputHTMLAttributes<HTMLInputElement> & { label: string; hint?: string }) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <input id={id} {...props} className={control} />
      {hint && <p className="text-xs text-muted">{hint}</p>}
    </div>
  );
}

export function Select({ label, children, ...props }: SelectHTMLAttributes<HTMLSelectElement> & { label: string }) {
  const id = useId();
  return (
    <div className="grid min-w-0 gap-1.5">
      <label htmlFor={id} className="text-sm font-medium">{label}</label>
      <select id={id} {...props} className={control}>{children}</select>
    </div>
  );
}

export const Card = ({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) => (
  <section className={`min-w-0 rounded-xl border border-line bg-card p-4 shadow-card md:p-5 ${className}`}>
    {title && <h2 className="mb-4 text-sm font-semibold">{title}</h2>}
    {children}
  </section>
);

export const PageHeader = ({ title, action }: { title: string; action?: ReactNode }) => (
  <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
    <h1 className="text-xl font-semibold tracking-tight">{title}</h1>
    {action}
  </div>
);

const tones = {
  accent: 'bg-accent/12 text-accent',
  info: 'bg-info/12 text-info',
  success: 'bg-success/12 text-success',
  warn: 'bg-warn/15 text-warn',
  danger: 'bg-danger/12 text-danger',
};

export const StatTile = ({ label, value, icon: Icon, tone = 'accent' }: { label: string; value: ReactNode; icon: LucideIcon; tone?: keyof typeof tones }) => (
  <Card className="flex items-center justify-between gap-2">
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="mt-1 text-xl font-semibold tabular-nums sm:text-2xl">{value}</p>
    </div>
    <span aria-hidden className={`flex size-8 shrink-0 items-center justify-center rounded-lg sm:size-10 ${tones[tone]}`}>
      <Icon className="size-4 sm:size-5" />
    </span>
  </Card>
);

export const Spinner = () => (
  <div role="status" className="flex justify-center p-8 text-muted">
    <LoaderCircle className="size-6 animate-spin" aria-hidden />
    <span className="sr-only">Loading</span>
  </div>
);

export const Empty = ({ children }: { children: ReactNode }) => (
  <p className="py-8 text-center text-sm text-muted">{children}</p>
);

export const ErrorNote = ({ children }: { children: ReactNode }) =>
  children ? <p role="alert" className="text-sm text-danger">{children}</p> : null;

export function Badge({ status }: { status: 'active' | 'pending' | 'suspended' }) {
  const color = status === 'active' ? 'text-success' : status === 'suspended' ? 'text-danger' : 'text-muted';
  return <span className={`rounded border border-line px-2 py-0.5 text-xs font-medium capitalize ${color}`}>{status}</span>;
}

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { ref.current?.showModal(); }, []);
  return (
    <dialog
      ref={ref}
      onCancel={(e) => { e.preventDefault(); onClose(); }}
      aria-label={title}
      className="w-[min(28rem,calc(100vw-2rem))] rounded-lg border border-line bg-card p-5"
    >
      <h2 className="mb-4 text-base font-semibold">{title}</h2>
      {children}
    </dialog>
  );
}

const ToastContext = createContext<(message: string) => void>(() => {});
export const useToast = () => useContext(ToastContext);

export function ToastProvider({ children }: { children: ReactNode }) {
  const [message, setMessage] = useState('');
  const timer = useRef<number>(undefined);
  const show = useCallback((text: string) => {
    setMessage(text);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => setMessage(''), 3500);
  }, []);
  return (
    <ToastContext.Provider value={show}>
      {children}
      <div aria-live="polite" className="pointer-events-none fixed inset-x-0 bottom-20 z-20 md:bottom-4 flex justify-center px-4">
        {message && <div className="rounded-md border border-line bg-card px-4 py-2 text-sm shadow-lg">{message}</div>}
      </div>
    </ToastContext.Provider>
  );
}
