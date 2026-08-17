import { Gauge, MessageSquarePlus, Trash2 } from "lucide-react";
import type { SessionItem } from "../api/client";

/**
 * 会话侧边栏：新建会话按钮 + 历史会话列表 + 今日额度进度条
 * 纯展示组件，所有状态与操作都通过 props 从 ChatPage 传入
 */
export default function Sidebar({
  sessions,
  currentId,
  quota,
  onSelect,
  onNew,
  onDelete,
}: {
  sessions: SessionItem[];
  currentId: number | null;
  quota: { used: number; limit: number; remaining: number } | null;
  onSelect: (id: number) => void;
  onNew: () => void;
  onDelete: (id: number) => void;
}) {
  // 额度已用百分比（封顶 100%，用于进度条宽度）
  const pct = quota ? Math.min(100, (quota.used / quota.limit) * 100) : 0;

  return (
    <aside className="flex h-full w-64 shrink-0 flex-col rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-card">
      <div className="p-3">
        <button onClick={onNew} className="btn-primary w-full">
          <MessageSquarePlus className="h-4 w-4" />
          新建会话
        </button>
      </div>

      <div className="scrollbar-thin flex-1 overflow-y-auto px-2 pb-2">
        {sessions.length === 0 && (
          <p className="px-3 py-6 text-center text-xs text-slate-400">暂无会话，点击上方新建</p>
        )}
        {sessions.map((s) => (
          <div
            key={s.id}
            onClick={() => onSelect(s.id)}
            className={`group mb-1 flex cursor-pointer items-center justify-between rounded-xl px-3 py-2.5 text-sm transition-all ${
              currentId === s.id
                ? "bg-gradient-to-r from-primary-600/10 to-accent-500/10 text-primary-700 ring-1 ring-primary-200"
                : "text-slate-600 hover:bg-slate-100/80"
            }`}
          >
            <div className="min-w-0 flex-1">
              <p className="truncate font-medium">{s.title}</p>
              <p className="mt-0.5 text-xs text-slate-400">{s.message_count} 条消息</p>
            </div>
            <button
              onClick={(e) => {
                e.stopPropagation();
                onDelete(s.id);
              }}
              className="rounded-lg p-1 text-slate-300 opacity-0 transition-all hover:bg-red-50 hover:text-red-500 group-hover:opacity-100 cursor-pointer"
              title="删除会话"
            >
              <Trash2 className="h-3.5 w-3.5" />
            </button>
          </div>
        ))}
      </div>

      {quota && (
        <div className="border-t border-slate-100 p-3">
          <div className="mb-1.5 flex items-center justify-between text-xs">
            <span className="flex items-center gap-1 text-slate-500">
              <Gauge className="h-3.5 w-3.5" />
              今日提问额度
            </span>
            <span className="font-medium text-primary-600">
              {quota.used}/{quota.limit}
            </span>
          </div>
          <div className="h-1.5 overflow-hidden rounded-full bg-slate-100">
            <div
              className="h-full rounded-full bg-gradient-to-r from-primary-500 to-accent-500 transition-all"
              style={{ width: `${pct}%` }}
            />
          </div>
        </div>
      )}
    </aside>
  );
}
