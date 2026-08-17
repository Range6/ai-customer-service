import { useCallback, useEffect, useRef, useState } from "react";
import { Bot, Info } from "lucide-react";
import { api, MessageItem, SessionItem, SourceItem } from "../api/client";
import { streamChat } from "../api/sse";
import { useAuth } from "../store/AuthContext";
import { useToast } from "../components/ui/toast";
import ChatBubble from "../components/ChatBubble";
import MessageInput from "../components/MessageInput";
import Sidebar from "../components/Sidebar";

const DEFAULT_INTENT = { intent: "product", label: "产品咨询" };

export default function ChatPage() {
  const { user } = useAuth();
  const { showToast } = useToast();

  // ===== 核心状态 =====
  const [sessions, setSessions] = useState<SessionItem[]>([]); // 会话列表（侧边栏）
  const [currentId, setCurrentId] = useState<number | null>(null); // 当前会话 id；null = 新会话
  const [messages, setMessages] = useState<MessageItem[]>([]); // 当前会话消息列表
  const [quota, setQuota] = useState<{ used: number; limit: number; remaining: number } | null>(null); // 今日额度
  const [streaming, setStreaming] = useState(false); // 是否正在流式回答（用于禁用输入/切换）
  const [suggestionsByMsg, setSuggestionsByMsg] = useState<Record<number, string[]>>({}); // 追问建议：消息 id → 建议列表
  const scrollRef = useRef<HTMLDivElement>(null); // 消息区滚动容器，自动滚到底部
  const streamingRef = useRef(false); // streaming 的 ref 版，供回调内同步判断

  // 拉取会话列表（侧边栏）
  const loadSessions = useCallback(async () => {
    const resp = await api.get<SessionItem[]>("/sessions");
    setSessions(resp.data);
  }, []);

  // 拉取今日提问额度
  const loadQuota = useCallback(async () => {
    try {
      const resp = await api.get("/auth/quota");
      setQuota(resp.data);
    } catch {
      /* 额度获取失败不影响主流程 */
    }
  }, []);

  // 加载某个历史会话的完整消息
  const loadSessionDetail = useCallback(async (id: number) => {
    const resp = await api.get(`/sessions/${id}`);
    setCurrentId(id);
    setMessages(resp.data.messages || []);
    setSuggestionsByMsg({}); // 历史会话不保留建议
  }, []);

  // 同时刷新会话列表 + 额度
  const refreshAll = useCallback(async () => {
    await Promise.all([loadSessions(), loadQuota()]);
  }, [loadSessions, loadQuota]);

  // 首次进入页面加载数据
  useEffect(() => {
    refreshAll();
  }, [refreshAll]);

  // 消息变化或流式输出时，自动滚动到底部
  useEffect(() => {
    scrollRef.current?.scrollTo({ top: scrollRef.current.scrollHeight, behavior: "smooth" });
  }, [messages, streaming]);

  // 新建会话：清空当前状态（后端在发送第一条消息时才真正创建会话）
  const handleNew = () => {
    if (streaming) return;
    setCurrentId(null);
    setMessages([]);
    setSuggestionsByMsg({});
  };

  // 切换会话
  const handleSelect = async (id: number) => {
    if (streaming) return;
    await loadSessionDetail(id);
  };

  // 删除会话；若删的是当前会话则清空消息区
  const handleDelete = async (id: number) => {
    if (streaming) return;
    try {
      await api.delete(`/sessions/${id}`);
      if (currentId === id) {
        setCurrentId(null);
        setMessages([]);
        setSuggestionsByMsg({});
      }
      await loadSessions();
      showToast("会话已删除", "success");
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      showToast(e.message, "error");
    }
  };

  const handleSend = async (question: string) => {
    if (streaming) return;
    setStreaming(true);
    streamingRef.current = true;
    setSuggestionsByMsg({});

    // 本地先展示用户消息与空的助手消息
    const tempAssistantId = -Date.now();
    const userMsg: MessageItem = {
      id: 0,
      role: "user",
      content: question,
      intent: "",
      sources: [],
      feedback: "",
      feedback_text: "",
      created_at: new Date().toISOString(),
    };
    const assistantMsg: MessageItem = {
      id: tempAssistantId,
      role: "assistant",
      content: "",
      intent: "",
      sources: [],
      feedback: "",
      feedback_text: "",
      created_at: new Date().toISOString(),
    };
    setMessages((prev) => [...prev, userMsg, assistantMsg]);

    let latestIntent = DEFAULT_INTENT;
    let latestSources: SourceItem[] = [];
    let assistantId = tempAssistantId;

    try {
      await streamChat({ session_id: currentId, question }, (ev) => {
        if (ev.event === "intent") {
          latestIntent = ev.data;
        } else if (ev.event === "sources") {
          latestSources = ev.data || [];
        } else if (ev.event === "delta") {
          const content: string = ev.data?.content || "";
          setMessages((prev) => {
            const next = [...prev];
            const idx = next.length - 1;
            const last = next[idx];
            // 不可变更新：新建消息对象，避免 StrictMode 双调用 updater 时重复追加
            if (last && last.role === "assistant") {
              next[idx] = { ...last, content: last.content + content };
            }
            return next;
          });
        } else if (ev.event === "done") {
          if (ev.data?.message_id) {
            assistantId = ev.data.message_id;
          }
        } else if (ev.event === "suggestions") {
          const items: string[] = ev.data || [];
          setSuggestionsByMsg((prev) => ({ ...prev, [assistantId]: items }));
        } else if (ev.event === "error") {
          const detail: string = ev.data?.detail || "出错了，请稍后重试";
          setMessages((prev) => {
            const next = [...prev];
            const last = next[next.length - 1];
            if (last && last.role === "assistant" && !last.content) {
              last.content = `⚠️ ${detail}`;
            }
            return next;
          });
        }
      });

      // 流结束后，将临时消息修正：更新 intent/sources/id
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last && last.role === "assistant" && last.id === tempAssistantId) {
          last.id = assistantId;
          last.intent = latestIntent.intent || "";
          last.sources = latestSources;
        }
        return next;
      });
      await refreshAll();
    } catch (e: any) {
      showToast(e.message, "error");
      setMessages((prev) => {
        const next = [...prev];
        const last = next[next.length - 1];
        if (last && last.role === "assistant" && !last.content) {
          last.content = `⚠️ ${e.message}`;
        }
        return next;
      });
    } finally {
      setStreaming(false);
      streamingRef.current = false;
      await loadQuota();
    }
  };

  // 反馈提交后本地同步更新消息的 feedback 状态（已点👍/👎）
  const handleFeedbackDone = (id: number, feedback: string, _text: string) => {
    setMessages((prev) =>
      prev.map((m) => (m.id === id ? { ...m, feedback } : m))
    );
  };

  // 点击追问建议：直接作为新问题发送（流式进行中则忽略，避免并发）
  const handlePickSuggestion = (s: string) => {
    if (!streamingRef.current) {
      handleSend(s);
    }
  };

  return (
    <div className="flex h-[calc(100vh-88px)] gap-4">
      <Sidebar
        sessions={sessions}
        currentId={currentId}
        quota={quota}
        onSelect={handleSelect}
        onNew={handleNew}
        onDelete={handleDelete}
      />

      <div className="flex min-w-0 flex-1 flex-col rounded-2xl border border-white/60 bg-white/70 backdrop-blur-xl shadow-card">
        {/* 会话头部 */}
        <div className="flex items-center justify-between border-b border-slate-100 px-5 py-3">
          <div className="flex items-center gap-2">
            <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-gradient-to-br from-primary-600 to-accent-500">
              <Bot className="h-4 w-4 text-white" />
            </div>
            <div>
              <h2 className="text-sm font-semibold text-slate-900">
                {currentId ? "智能对话" : "新会话"}
              </h2>
              <p className="text-xs text-slate-400">基于企业知识库的 RAG 智能问答 · 流式输出</p>
            </div>
          </div>
          {user && (
            <div className="hidden items-center gap-2 text-xs text-slate-400 sm:flex">
              <Info className="h-3.5 w-3.5" />
              已接入知识库：星辰科技官方知识库
            </div>
          )}
        </div>

        {/* 消息区 */}
        <div ref={scrollRef} className="scrollbar-thin flex-1 space-y-4 overflow-y-auto px-5 py-4">
          {messages.length === 0 && (
            <div className="flex h-full flex-col items-center justify-center text-center">
              <div className="mb-4 flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-accent-500 shadow-glow">
                <Bot className="h-8 w-8 text-white" />
              </div>
              <h3 className="text-lg font-semibold text-slate-800">您好，我是星辰智能客服</h3>
              <p className="mt-1.5 max-w-sm text-sm text-slate-400">
                可以咨询产品功能、套餐价格、退换货政策等问题。试试问：<br />「退换货怎么申请？」或「产品有哪些套餐？」
              </p>
            </div>
          )}

          {messages.map((m) => (
            <ChatBubble
              key={m.id}
              message={m}
              streaming={streaming && m.role === "assistant" && m.id < 0}
              suggestions={suggestionsByMsg[m.id]}
              onPickSuggestion={handlePickSuggestion}
              onFeedbackDone={handleFeedbackDone}
            />
          ))}
        </div>

        {/* 输入区 */}
        <div className="px-5 pb-4">
          <MessageInput disabled={streaming} onSend={handleSend} />
          <p className="mt-2 text-center text-xs text-slate-300">
            单次提问不超过 500 字 · 今日剩余额度 {quota?.remaining ?? "-"} 次
          </p>
        </div>
      </div>
    </div>
  );
}
