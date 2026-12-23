"use client";

import {
  createContext,
  useCallback,
  useContext,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import { Check, CheckCircle2, Info, Loader2, X, XCircle } from "lucide-react";

type ToastTone = "success" | "error" | "info" | "saving";

type ToastItem = {
  id: number;
  message: string;
  tone: ToastTone;
  /** Save-progress toast (from `saving`), drawn as a solid colored pill. */
  status?: boolean;
};

export type ToastApi = ((message: string, tone?: Exclude<ToastTone, "saving">) => void) & {
  saving: (message?: string) => number;
  settle: (id: number, message: string, tone?: Exclude<ToastTone, "saving">) => void;
  dismiss: (id: number) => void;
};

type ToastContextValue = {
  toast: ToastApi;
};

const ToastContext = createContext<ToastContextValue | null>(null);

const TONE_STYLES: Record<
  ToastTone,
  { wrap: string; icon: typeof CheckCircle2 }
> = {
  success: {
    wrap: "border-mid-green/25 bg-white text-dark-primary",
    icon: CheckCircle2,
  },
  error: {
    wrap: "border-red-200 bg-white text-red-900",
    icon: XCircle,
  },
  info: {
    wrap: "border-dark-primary/10 bg-white text-dark-primary",
    icon: Info,
  },
  saving: {
    wrap: "border-dark-primary/10 bg-white text-dark-primary",
    icon: Loader2,
  },
};

const STATUS_STYLES: Record<ToastTone, string> = {
  saving: "border-dark-primary/15 bg-white text-dark-primary",
  success: "border-emerald-700 bg-emerald-600 text-white",
  error: "border-red-200 bg-white text-red-900",
  info: "border-dark-primary/15 bg-white text-dark-primary",
};

function StatusToast({ item }: { item: ToastItem }) {
  const Icon = item.tone === "error" ? XCircle : CheckCircle2;
  return (
    <div
      className={`toast-pop flex w-fit max-w-full items-center gap-2.5 self-end rounded-lg border px-4 py-2.5 shadow-[0_8px_24px_rgba(11,43,38,0.14)] transition-colors duration-200 ${STATUS_STYLES[item.tone]}`}
      role="status"
    >
      {item.tone === "saving" ? (
        <Loader2 className="h-5 w-5 shrink-0 animate-spin text-mid-green" strokeWidth={2} />
      ) : (
        <Icon
          className={`h-5 w-5 shrink-0 ${
            item.tone === "error"
              ? "text-red-600"
              : item.tone === "success"
                ? "text-white"
                : "text-emerald-700"
          }`}
          strokeWidth={2}
        />
      )}
      <p className="min-w-0 text-base font-medium leading-snug">{item.message}</p>
    </div>
  );
}

const TOAST_MS = 2000;

export function ToastProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<ToastItem[]>([]);
  const timers = useRef(new Map<number, number>());
  const nextId = useRef(1);

  const clearTimer = useCallback((id: number) => {
    const timer = timers.current.get(id);
    if (timer != null) {
      window.clearTimeout(timer);
      timers.current.delete(id);
    }
  }, []);

  const dismiss = useCallback(
    (id: number) => {
      clearTimer(id);
      setItems((current) => current.filter((item) => item.id !== id));
    },
    [clearTimer]
  );

  const scheduleDismiss = useCallback(
    (id: number) => {
      clearTimer(id);
      const timer = window.setTimeout(() => {
        timers.current.delete(id);
        setItems((current) => current.filter((item) => item.id !== id));
      }, TOAST_MS);
      timers.current.set(id, timer);
    },
    [clearTimer]
  );

  const push = useCallback(
    (message: string, tone: ToastTone, persist: boolean) => {
      const id = nextId.current++;
      const status = tone === "saving";
      setItems((current) => {
        // A new save replaces finished save pills; in-flight ones stay.
        const kept = status
          ? current.filter((item) => !item.status || item.tone === "saving")
          : current;
        return [...kept.slice(-4), { id, message, tone, status }];
      });
      if (!persist) scheduleDismiss(id);
      return id;
    },
    [scheduleDismiss]
  );

  const toast = useMemo(() => {
    const api = ((message: string, tone: Exclude<ToastTone, "saving"> = "success") => {
      push(message, tone, false);
    }) as ToastApi;

    api.saving = (message = "Saving…") => push(message, "saving", true);

    api.settle = (id, message, tone = "success") => {
      setItems((current) => {
        if (!current.some((item) => item.id === id)) {
          return [...current.slice(-4), { id, message, tone, status: true }];
        }
        return current.map((item) => (item.id === id ? { ...item, message, tone } : item));
      });
      scheduleDismiss(id);
    };

    api.dismiss = dismiss;

    return api;
  }, [push, scheduleDismiss, dismiss]);

  const value = useMemo(() => ({ toast }), [toast]);

  return (
    <ToastContext.Provider value={value}>
      {children}
      <div
        className="pointer-events-none fixed right-4 top-16 z-[120] flex w-[min(22rem,calc(100vw-2rem))] flex-col gap-2"
        aria-live="polite"
      >
        {items.map((item) => {
          if (item.status) return <StatusToast key={item.id} item={item} />;
          const style = TONE_STYLES[item.tone];
          const Icon = style.icon;
          return (
            <div
              key={item.id}
              className={`pointer-events-auto flex items-start gap-2.5 rounded-xl border px-3.5 py-3 shadow-[0_12px_40px_rgba(11,43,38,0.18)] ${style.wrap}`}
              role="status"
            >
              <Icon
                className={`mt-0.5 h-4 w-4 shrink-0 ${
                  item.tone === "error"
                    ? "text-red-600"
                    : "text-mid-green"
                } ${item.tone === "saving" ? "animate-spin" : ""}`}
                strokeWidth={1.7}
              />
              <p className="min-w-0 flex-1 text-sm leading-snug">{item.message}</p>
              <button
                type="button"
                onClick={() => dismiss(item.id)}
                className="rounded-md p-0.5 text-mid-green hover:bg-dark-primary/5 hover:text-dark-primary"
                aria-label="Dismiss"
              >
                <X className="h-3.5 w-3.5" strokeWidth={1.7} />
              </button>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  const context = useContext(ToastContext);
  if (!context) {
    throw new Error("useToast must be used within ToastProvider");
  }
  return context;
}
