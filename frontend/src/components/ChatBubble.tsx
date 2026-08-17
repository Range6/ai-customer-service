import React from "react";
import { Bot, User } from "lucide-react";
import type { MessageItem } from "../api/client";
import SourceCard, { IntentBadge } from "./SourceCard";
import FeedbackBar from "./FeedbackBar";
import SuggestionChips from "./SuggestionChips";

/**
 * 单条消息气泡：区分用户/助手样式，助手消息附带意图标签、引用来源、
 * 点赞反馈和追问建议；streaming 时显示光标闪烁动画
 */
export default function ChatBubble({
  message,
  streaming = false,
  suggestions,
  onPickSuggestion,
  onFeedbackDone,
}: {
  message: MessageItem;
  streaming?: boolean;
  suggestions?: string[];
  onPickSuggestion?: (s: string) => void;
  onFeedbackDone?: (id: number, feedback: string, text: string) => void;
}) {
  const isUser = message.role === "user";

  return (
    <div className={`flex w-full gap-3 animate-fade-in-up ${isUser ? "justify-end" : "justify-start"}`}>
      {!isUser && (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-accent-500 shadow-card">
          <Bot className="h-5 w-5 text-white" />
        </div>
      )}

      <div className={`max-w-[78%] ${isUser ? "items-end" : "items-start"}`}>
        <div
          className={`rounded-2xl px-4 py-3 text-sm leading-relaxed shadow-card ${
            isUser
              ? "rounded-tr-md bg-gradient-to-br from-primary-600 to-accent-500 text-white"
              : "rounded-tl-md border border-slate-100 bg-white text-slate-800"
          }`}
        >
          {!isUser && message.intent && (
            <div className="mb-1.5">
              <IntentBadge intent={message.intent} />
            </div>
          )}
          <div className="whitespace-pre-wrap break-words">{message.content}</div>
          {streaming && (
            <span className="ml-0.5 inline-block h-4 w-0.5 translate-y-0.5 animate-pulse-soft rounded-full bg-primary-500" />
          )}
        </div>

        {!isUser && <SourceCard sources={message.sources || []} />}

        {!isUser && !streaming && message.id > 0 && (
          <FeedbackBar
            messageId={message.id}
            initial={message.feedback}
            onDone={(f, t) => onFeedbackDone?.(message.id, f, t)}
          />
        )}

        {!isUser && suggestions && suggestions.length > 0 && (
          <SuggestionChips suggestions={suggestions} onPick={(s) => onPickSuggestion?.(s)} />
        )}
      </div>

      {isUser && (
        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-slate-200">
          <User className="h-5 w-5 text-slate-500" />
        </div>
      )}
    </div>
  );
}
