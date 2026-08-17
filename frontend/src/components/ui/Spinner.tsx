import { Loader2 } from "lucide-react";

/** 通用加载图标（可传 className 覆盖尺寸） */
export function Spinner({ className = "" }: { className?: string }) {
  return <Loader2 className={`h-5 w-5 animate-spin text-primary-500 ${className}`} />;
}

/** 整页加载态：用于路由守卫恢复登录态、页面初始拉取数据时 */
export function PageLoading() {
  return (
    <div className="flex min-h-screen items-center justify-center">
      <div className="flex items-center gap-3 text-slate-500">
        <Spinner className="h-6 w-6" />
        <span className="text-sm">加载中…</span>
      </div>
    </div>
  );
}
