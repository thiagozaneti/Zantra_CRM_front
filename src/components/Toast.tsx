import { useState, useEffect, createContext, useContext, ReactNode, useCallback } from 'react';
import FatCowIcon from './FatCowIcon';
import Notice, { type NoticeTone } from './Notice';

interface Toast {
  id: string;
  type: NoticeTone;
  message: string;
}

interface ToastContextType {
  showToast: (type: NoticeTone, message: string) => void;
}

const ToastContext = createContext<ToastContextType | undefined>(undefined);

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) throw new Error('useToast must be used within ToastProvider');
  return context;
}

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((type: NoticeTone, message: string) => {
    const id = Math.random().toString(36).substring(7);
    setToasts((prev) => [...prev.slice(-2), { id, type, message }]);
  }, []);

  const removeToast = useCallback((id: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== id));
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="pointer-events-none fixed inset-x-3 top-3 z-[100] space-y-2 sm:left-auto sm:right-4 sm:top-4 sm:w-full sm:max-w-sm">
        {toasts.map((toast) => (
          <ToastItem key={toast.id} toast={toast} onRemove={removeToast} />
        ))}
      </div>
    </ToastContext.Provider>
  );
}

function ToastItem({ toast, onRemove }: { toast: Toast; onRemove: (id: string) => void }) {
  useEffect(() => {
    const timer = setTimeout(() => onRemove(toast.id), toast.type === 'error' || toast.type === 'warning' ? 10000 : 6000);
    return () => clearTimeout(timer);
  }, [toast.id, onRemove]);

  return (
    <Notice tone={toast.type} className="pointer-events-auto" action={
      <button type="button" onClick={() => onRemove(toast.id)} className="shrink-0 rounded p-1 hover:bg-black/5" aria-label="Fechar notificação">
        <FatCowIcon name="cross" size={16} />
      </button>
    }>{toast.message}</Notice>
  );
}
