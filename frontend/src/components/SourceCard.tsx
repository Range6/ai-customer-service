import { useState } from "react";
import { BookOpen, ChevronDown, ChevronUp } from "lucide-react";
import type { SourceItem } from "../api/client";

const INTENT_COLORS: Record<string, string> = {
  product: "bg-blue-50 text-blue-600 border-blue-200",
  after_sales: "bg-amber-50 text-amber-600 border-amber-200",
  complaint: "bg-red-50 text-red-600 border-red-200",
  small_talk: "bg-slate-100 text-slate-500 border-slate-200",
};

/** 意图标签徽章：把后端意图枚举映射为中文 + 配色 */
export function IntentBadge({ intent }: { intent: string }) {
  const labels: Record<string, string> = {
    product: "产品咨询",
    after_sales: "售后问题",
    complaint: "投诉",
    small_talk: "闲聊",
  };
  if (!intent) return null;
  return (
    <span className={`badge border ${INTENT_COLORS[intent] || INTENT_COLORS.product}`}>
      {labels[intent] || intent}
    </span>
  );
}

/** 引用来源卡片：默认收起，点击展开显示 RAG 检索命中的知识片段（文档名 + 相关度 + 摘要） */
export default function SourceCard({ sources }: { sources: SourceItem[] }) {
  const [open, setOpen] = useState(false);
  if (!sources || sources.length === 0) return null;

  return (
    <div className="mt-2 w-fit max-w-full">
      <button
        onClick={() => setOpen(!open)}
        className="flex items-center gap-1.5 rounded-lg border border-primary-100 bg-primary-50/70 px-2.5 py-1 text-xs text-primary-600 hover:bg-primary-50 transition-colors cursor-pointer"
      >
        <BookOpen className="h-3.5 w-3.5" />
        引用来源（{sources.length}）
        {open ? <ChevronUp className="h-3 w-3" /> : <ChevronDown className="h-3 w-3" />}
      </button>

      {open && (
        <div className="mt-2 space-y-1.5 rounded-xl border border-slate-100 bg-white p-3 shadow-card animate-fade-in">
          {sources.map((s, i) => (
            <div key={i} className="flex items-start gap-2 text-xs">
              <span className="mt-0.5 flex h-4 w-4 shrink-0 items-center justify-center rounded bg-primary-100 text-[10px] font-semibold text-primary-600">
                {i + 1}
              </span>
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <span className="font-medium text-slate-700">{s.doc_name}</span>
                  <span className="text-slate-400">相关度 {(s.score * 100).toFixed(0)}%</span>
                </div>
                <p className="mt-0.5 text-slate-500">{s.summary}</p>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
