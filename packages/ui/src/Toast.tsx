import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { cx } from './cx';

export type ToastTone = 'info' | 'success' | 'error';

export interface ToastInput {
  tone?: ToastTone;
  title: string;
  description?: string;
  action?: { label: string; onClick: () => void };
  /** Milliseconds before it hides itself. Errors stay longer. 0 keeps it until dismissed. */
  duration?: number;
}

interface ToastEntry extends ToastInput {
  id: number;
  tone: ToastTone;
}

interface ToastApi {
  notify: (toast: ToastInput) => number;
  dismiss: (id: number) => void;
}

const ToastContext = createContext<ToastApi | null>(null);

export function useToast(): ToastApi {
  const ctx = useContext(ToastContext);
  if (!ctx) throw new Error('useToast needs a <ToastProvider> above it.');
  return ctx;
}

/**
 * Holds notices and renders two live regions: polite for information, assertive for errors.
 * The regions exist from the first render so screen readers pick up later messages.
 */
export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<ToastEntry[]>([]);
  const next = useRef(1);
  const timers = useRef(new Map<number, ReturnType<typeof setTimeout>>());

  const dismiss = useCallback((id: number) => {
    clearTimeout(timers.current.get(id));
    timers.current.delete(id);
    setToasts((all) => all.filter((t) => t.id !== id));
  }, []);

  const notify = useCallback(
    (input: ToastInput) => {
      const id = next.current++;
      const tone = input.tone ?? 'info';
      setToasts((all) => [...all.slice(-4), { ...input, tone, id }]);
      const duration = input.duration ?? (tone === 'error' ? 12_000 : 6_000);
      if (duration > 0) timers.current.set(id, setTimeout(() => dismiss(id), duration));
      return id;
    },
    [dismiss],
  );

  useEffect(() => {
    const all = timers.current;
    return () => all.forEach((t) => clearTimeout(t));
  }, []);

  const api = useMemo(() => ({ notify, dismiss }), [notify, dismiss]);
  const render = (list: ToastEntry[]) =>
    list.map((t) => (
      <div key={t.id} className={cx('ys-toast', `ys-toast--${t.tone}`)}>
        <div className="ys-toast__body">
          <p className="ys-toast__title">{t.title}</p>
          {t.description ? <p className="ys-toast__text">{t.description}</p> : null}
        </div>
        {t.action ? (
          <button
            type="button"
            className="ys-toast__action"
            onClick={() => {
              t.action!.onClick();
              dismiss(t.id);
            }}
          >
            {t.action.label}
          </button>
        ) : null}
        <button type="button" className="ys-toast__close" aria-label="Dismiss notice" onClick={() => dismiss(t.id)}>
          <span aria-hidden="true">×</span>
        </button>
      </div>
    ));

  return (
    <ToastContext.Provider value={api}>
      {children}
      <div className="ys-toasts">
        <div role="status" aria-live="polite" className="ys-toasts__region">
          {render(toasts.filter((t) => t.tone !== 'error'))}
        </div>
        <div role="alert" aria-live="assertive" className="ys-toasts__region">
          {render(toasts.filter((t) => t.tone === 'error'))}
        </div>
      </div>
    </ToastContext.Provider>
  );
}
