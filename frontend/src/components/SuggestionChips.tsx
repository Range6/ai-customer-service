import { Sparkles } from "lucide-react";

/** 追问建议标签：显示后端生成的"猜你想问"，点击即作为新问题发送 */
export default function SuggestionChips({
  suggestions,
  onPick,
}: {
  suggestions: string[];
  onPick: (s: string) => void;
}) {
  if (!suggestions || suggestions.length === 0) return null;
  return (
    <div className="mt-2.5 flex flex-wrap items-center gap-2 animate-fade-in">
      <span className="flex items-center gap-1 text-xs text-slate-400">
        <Sparkles className="h-3.5 w-3.5 text-accent-500" />
        猜你想问
      </span>
      {suggestions.map((s, i) => (
        <button
          key={i}
          onClick={() => onPick(s)}
          className="rounded-full border border-primary-200 bg-white px-3 py-1 text-xs text-primary-600 shadow-sm transition-all hover:border-primary-400 hover:bg-primary-50 hover:shadow-card cursor-pointer"
        >
          {s}
        </button>
      ))}
    </div>
  );
}
