import React, { useRef, useState } from "react";
import { SendHorizonal } from "lucide-react";

const MAX_LEN = 500; // 单条提问最大长度（与后端校验一致）

/** 消息输入框：多行自动增高、Enter 发送 / Shift+Enter 换行、字数统计 */
export default function MessageInput({
  disabled,
  onSend,
}: {
  disabled: boolean; // 流式回答中禁用输入与发送
  onSend: (text: string) => void;
}) {
  const [text, setText] = useState("");
  const ref = useRef<HTMLTextAreaElement>(null);

  // 根据内容动态调整输入框高度（上限 160px，超出出滚动条）
  const autoResize = () => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto"; // 先重置为 auto 再按 scrollHeight 设置，避免只增不减
    el.style.height = Math.min(el.scrollHeight, 160) + "px";
  };

  // 发送：非空且未禁用时才触发，发送后清空内容并重置高度
  const send = () => {
    const value = text.trim();
    if (!value || disabled) return;
    onSend(value);
    setText("");
    if (ref.current) {
      ref.current.style.height = "auto";
    }
  };

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-card transition-shadow focus-within:border-primary-300 focus-within:shadow-glow">
      <textarea
        ref={ref}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          autoResize();
        }}
        onKeyDown={(e) => {
          if (e.key === "Enter" && !e.shiftKey) {
            e.preventDefault();
            send();
          }
        }}
        disabled={disabled}
        maxLength={MAX_LEN}
        rows={1}
        placeholder={disabled ? "正在思考中…" : "请输入您的问题，例如：退换货怎么申请？"}
        className="max-h-40 w-full resize-none bg-transparent px-1 py-1 text-sm text-slate-800 outline-none placeholder:text-slate-400 disabled:cursor-not-allowed"
      />
      <div className="mt-1 flex items-center justify-between">
        <span className={`text-xs ${text.length > MAX_LEN * 0.9 ? "text-amber-500" : "text-slate-400"}`}>
          {text.length}/{MAX_LEN}
        </span>
        <button
          onClick={send}
          disabled={disabled || !text.trim()}
          className="btn-primary !px-3.5 !py-2 disabled:opacity-40"
          title="发送（Enter）"
        >
          <SendHorizonal className="h-4 w-4" />
          {disabled ? "回答中" : "发送"}
        </button>
      </div>
    </div>
  );
}
