import React, { createContext, useCallback, useContext, useState } from "react";
import { CheckCircle2, Info, XCircle } from "lucide-react";

// 轻提示类型：成功 / 错误 / 普通信息
type ToastType = "success" | "error" | "info";

interface Toast {
  id: number;
  message: string;
  type: ToastType;
}

interface ToastState {
  showToast: (message: string, type?: ToastType) => void;
}

// 全局 Toast 上下文：任意组件用 useToast() 弹轻提示，免去层层传 props
const ToastContext = createContext<ToastState>(null!);

const STYLES: Record<ToastType, { icon: React.ReactNode; cls: string }> = {
  success: { icon: <CheckCircle2 className="h-4 w-4" />, cls: "border-emerald-200 bg-emerald-50 text-emerald-700" },
  error: { icon: <XCircle className="h-4 w-4" />, cls: "border-red-200 bg-red-50 text-red-600" },
  info: { icon: <Info className="h-4 w-4" />, cls: "border-blue-200 bg-blue-50 text-blue-600" },
};

export function ToastProvider({ children }: { children: React.ReactNode }) {
  const [toasts, setToasts] = useState<Toast[]>([]);

  const showToast = useCallback((message: string, type: ToastType = "info") => {
    const id = Date.now() + Math.random();
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3200);
  }, []);

  return (
    <ToastContext.Provider value={{ showToast }}>
      {children}
      <div className="pointer-events-none fixed right-5 top-5 z-[100] flex flex-col gap-2">
        {toasts.map((t) => {
          const s = STYLES[t.type];
          return (
            <div
              key={t.id}
              className={`pointer-events-auto flex items-center gap-2 rounded-xl border px-4 py-3 text-sm shadow-card animate-fade-in-up ${s.cls}`}
            >
              {s.icon}
              <span className="max-w-xs">{t.message}</span>
            </div>
          );
        })}
      </div>
    </ToastContext.Provider>
  );
}

export function useToast() {
  return useContext(ToastContext);
}
