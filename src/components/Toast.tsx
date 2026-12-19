import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react';

type Action = { label: string; onClick: () => void };
type Toast = { id: number; text: string; tone: 'info' | 'error'; action?: Action };
type Show = (text: string, tone?: Toast['tone'], action?: Action) => void;
const ToastCtx = createContext<Show>(() => {});

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);
  const next = useRef(1);
  const dismiss = (id: number) => setToasts((t) => t.filter((x) => x.id !== id));
  const show = useCallback<Show>((text, tone = 'info', action) => {
    const id = next.current++;
    setToasts((t) => [...t.filter((x) => x.text !== text).slice(-1), { id, text, tone, action }]);
    setTimeout(() => dismiss(id), action ? 5000 : tone === 'error' ? 5000 : 2200);
  }, []);
  return (
    <ToastCtx.Provider value={show}>
      {children}
      <div className="toasts" aria-live="polite">
        {toasts.map((t) => (
          <div key={t.id} className={`toast toast-${t.tone}`}>
            <span>{t.text}</span>
            {t.action && (
              <button className="toast-action" onClick={() => { t.action!.onClick(); dismiss(t.id); }}>
                {t.action.label}
              </button>
            )}
          </div>
        ))}
      </div>
    </ToastCtx.Provider>
  );
}

export const useToast = () => useContext(ToastCtx);
