import { useCallback, useEffect, useState } from "react";
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChevronLeft, ChevronRight, MessageSquare, ShieldAlert, ThumbsUp, Users } from "lucide-react";
import { api, AdminSessionsResp, AdminStats } from "../api/client";
import { PageLoading } from "../components/ui/Spinner";

// 意图 → 图表配色（与后端意图枚举一致）
const INTENT_COLORS: Record<string, string> = {
  product: "#6366F1",
  after_sales: "#F59E0B",
  complaint: "#EF4444",
  small_talk: "#94A3B8",
};

// 意图 → 中文显示名
const INTENT_LABELS: Record<string, string> = {
  product: "产品咨询",
  after_sales: "售后问题",
  complaint: "投诉",
  small_talk: "闲聊",
};

export default function AdminPage() {
  const [stats, setStats] = useState<AdminStats | null>(null);
  const [error, setError] = useState(""); // 403（非管理员）时展示错误页

  // 全量会话记录（分页）
  const [sessions, setSessions] = useState<AdminSessionsResp | null>(null);
  const [page, setPage] = useState(1);
  const [sessionsLoading, setSessionsLoading] = useState(false);

  // 拉取管理后台统计（用户/会话/消息量、意图分布、7日趋势等）
  const load = useCallback(async () => {
    try {
      const resp = await api.get<AdminStats>("/admin/stats");
      setStats(resp.data);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      setError(e.message);
    }
  }, []);

  // 拉取全量会话记录（分页）
  const loadSessions = useCallback(async (p: number) => {
    setSessionsLoading(true);
    try {
      const resp = await api.get<AdminSessionsResp>("/admin/sessions", {
        params: { page: p, page_size: 20 },
      });
      setSessions(resp.data);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
    } catch (e: any) {
      setError(e.message);
    } finally {
      setSessionsLoading(false);
    }
  }, []);

  // 首次加载 + 每 15 秒自动刷新（仪表盘实时性）
  useEffect(() => {
    load();
    loadSessions(1);
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load, loadSessions]);

  // 会话记录：翻页时按当前页加载
  useEffect(() => {
    loadSessions(page);
  }, [page, loadSessions]);

  if (error) {
    return (
      <div className="flex h-96 flex-col items-center justify-center rounded-2xl border border-red-100 bg-red-50 text-center">
        <ShieldAlert className="h-10 w-10 text-red-400" />
        <p className="mt-3 text-sm font-medium text-red-600">{error}</p>
        <p className="mt-1 text-xs text-red-400">该页面需要管理员权限（admin / admin123）</p>
      </div>
    );
  }
  if (!stats) return <PageLoading />;

  const kpis = [
    { label: "注册用户", value: stats.total_users, icon: Users, grad: "from-primary-600 to-accent-500" },
    { label: "总会话数", value: stats.total_sessions, icon: MessageSquare, grad: "from-sky-500 to-blue-500" },
    { label: "总问答量", value: stats.total_messages, icon: MessageSquare, grad: "from-emerald-500 to-teal-500" },
    { label: "今日提问", value: stats.today_questions, icon: MessageSquare, grad: "from-amber-500 to-orange-500" },
    { label: "好评率", value: `${(stats.like_rate * 100).toFixed(1)}%`, icon: ThumbsUp, grad: "from-pink-500 to-rose-500" },
  ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">管理后台</h1>
        <p className="mt-0.5 text-sm text-slate-400">全量会话记录 · 用户反馈统计 · 日均问答量趋势</p>
      </div>

      {/* KPI 卡片 */}
      <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
        {kpis.map((k) => (
          <div key={k.label} className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card transition-all hover:-translate-y-0.5 hover:shadow-card-hover">
            <div className={`mb-3 flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br text-white ${k.grad}`}>
              <k.icon className="h-4.5 w-4.5" />
            </div>
            <p className="text-2xl font-bold text-slate-900">{k.value}</p>
            <p className="mt-0.5 text-xs text-slate-400">{k.label}</p>
          </div>
        ))}
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        {/* 日均问答量折线图 */}
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card lg:col-span-2">
          <h3 className="mb-4 text-sm font-semibold text-slate-900">近 14 天日均问答量</h3>
          <ResponsiveContainer width="100%" height={260}>
            <AreaChart data={stats.daily_trend} margin={{ top: 5, right: 10, left: -20, bottom: 0 }}>
              <defs>
                <linearGradient id="trend" x1="0" y1="0" x2="0" y2="1">
                  <stop offset="0%" stopColor="#6366F1" stopOpacity={0.35} />
                  <stop offset="100%" stopColor="#6366F1" stopOpacity={0} />
                </linearGradient>
              </defs>
              <CartesianGrid strokeDasharray="3 3" stroke="#EEF2FF" />
              <XAxis
                dataKey="date"
                tickFormatter={(v: string) => v.slice(5)}
                tick={{ fontSize: 11, fill: "#94A3B8" }}
                axisLine={false}
                tickLine={false}
              />
              <YAxis tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} allowDecimals={false} />
              <Tooltip
                formatter={(v: number) => [`${v} 次`, "问答量"]}
                labelFormatter={(l: string) => `日期：${l}`}
                contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }}
              />
              <Area type="monotone" dataKey="count" stroke="#6366F1" strokeWidth={2.5} fill="url(#trend)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>

        {/* 意图分布 */}
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
          <h3 className="mb-4 text-sm font-semibold text-slate-900">意图分布</h3>
          <ResponsiveContainer width="100%" height={180}>
            <PieChart>
              <Pie
                data={stats.intent_distribution.map((d) => ({ ...d, name: INTENT_LABELS[d.intent] || d.intent }))}
                dataKey="count"
                nameKey="name"
                cx="50%"
                cy="50%"
                innerRadius={48}
                outerRadius={72}
                paddingAngle={3}
              >
                {stats.intent_distribution.map((d) => (
                  <Cell key={d.intent} fill={INTENT_COLORS[d.intent] || "#CBD5E1"} />
                ))}
              </Pie>
              <Tooltip formatter={(v: number, n: string) => [`${v} 条`, n]} contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }} />
            </PieChart>
          </ResponsiveContainer>
          <div className="mt-2 flex flex-wrap justify-center gap-2">
            {stats.intent_distribution.map((d) => (
              <span key={d.intent} className="flex items-center gap-1 text-xs text-slate-500">
                <span className="h-2 w-2 rounded-full" style={{ background: INTENT_COLORS[d.intent] || "#CBD5E1" }} />
                {INTENT_LABELS[d.intent] || d.intent}（{d.count}）
              </span>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        {/* 最近反馈 */}
        <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
          <h3 className="mb-3 text-sm font-semibold text-slate-900">最近用户反馈</h3>
          <div className="mb-4 flex items-center gap-4 text-xs text-slate-500">
            <span className="flex items-center gap-1">
              <ThumbsUp className="h-3.5 w-3.5 text-emerald-500" /> 点赞 {stats.like_count}
            </span>
            <span className="flex items-center gap-1">
              <ThumbsUp className="h-3.5 w-3.5 rotate-180 text-red-500" /> 点踩 {stats.dislike_count}
            </span>
            <span>好评率 {(stats.like_rate * 100).toFixed(1)}%</span>
          </div>
          <div className="scrollbar-thin max-h-72 space-y-2 overflow-y-auto pr-1">
            {stats.recent_feedbacks.length === 0 && (
              <p className="py-6 text-center text-sm text-slate-400">暂无反馈数据</p>
            )}
            {stats.recent_feedbacks.map((f) => (
              <div key={f.id} className="rounded-xl border border-slate-100 bg-slate-50/60 p-3">
                <div className="flex items-center justify-between">
                  <span
                    className={`badge border ${
                      f.feedback === "like" ? "border-emerald-200 bg-emerald-50 text-emerald-600" : "border-red-200 bg-red-50 text-red-600"
                    }`}
                  >
                    {f.feedback === "like" ? "👍 有帮助" : "👎 没帮助"}
                  </span>
                  <span className="text-xs text-slate-400">{new Date(f.created_at).toLocaleString("zh-CN")}</span>
                </div>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600">{f.content_preview}</p>
                {f.feedback_text && (
                  <p className="mt-1 rounded-lg bg-white px-2 py-1 text-xs text-amber-600">反馈：{f.feedback_text}</p>
                )}
              </div>
            ))}
          </div>
        </div>

        {/* 最近会话 + 意图柱状 */}
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
            <h3 className="mb-3 text-sm font-semibold text-slate-900">各意图问答量</h3>
            <ResponsiveContainer width="100%" height={150}>
              <BarChart data={stats.intent_distribution.map((d) => ({ name: INTENT_LABELS[d.intent] || d.intent, count: d.count }))}>
                <CartesianGrid strokeDasharray="3 3" stroke="#EEF2FF" vertical={false} />
                <XAxis dataKey="name" tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} />
                <YAxis tick={{ fontSize: 11, fill: "#94A3B8" }} axisLine={false} tickLine={false} allowDecimals={false} width={30} />
                <Tooltip contentStyle={{ borderRadius: 12, border: "1px solid #E2E8F0", fontSize: 12 }} />
                <Bar dataKey="count" radius={[6, 6, 0, 0]}>
                  {stats.intent_distribution.map((d) => (
                    <Cell key={d.intent} fill={INTENT_COLORS[d.intent] || "#CBD5E1"} />
                  ))}
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>

          <div className="rounded-2xl border border-slate-100 bg-white p-5 shadow-card">
            <div className="mb-3 flex items-center justify-between">
              <h3 className="text-sm font-semibold text-slate-900">全量会话记录</h3>
              <span className="text-xs text-slate-400">共 {sessions?.total ?? 0} 个会话</span>
            </div>
            <div className="space-y-2">
              {!sessionsLoading && (sessions?.items.length ?? 0) === 0 && (
                <p className="py-4 text-center text-sm text-slate-400">暂无会话数据</p>
              )}
              {(sessions?.items ?? []).map((s) => (
                <div key={s.id} className="flex items-center justify-between rounded-lg border border-slate-100 px-3 py-2">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-700">{s.title}</p>
                    <p className="text-xs text-slate-400">
                      用户：{s.username} · {s.message_count} 条消息
                    </p>
                  </div>
                  <span className="shrink-0 text-xs text-slate-400">
                    {new Date(s.created_at).toLocaleDateString("zh-CN")}
                  </span>
                </div>
              ))}
              {(sessions?.total ?? 0) > 0 && (
                <div className="flex items-center justify-between pt-1">
                  <button
                    onClick={() => setPage((p) => Math.max(1, p - 1))}
                    disabled={page <= 1 || sessionsLoading}
                    className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    <ChevronLeft className="h-3 w-3" /> 上一页
                  </button>
                  <span className="text-xs text-slate-400">
                    {page} / {Math.max(1, Math.ceil((sessions?.total ?? 0) / (sessions?.page_size ?? 20)))}
                  </span>
                  <button
                    onClick={() => setPage((p) => p + 1)}
                    disabled={page >= Math.ceil((sessions?.total ?? 0) / (sessions?.page_size ?? 20)) || sessionsLoading}
                    className="flex items-center gap-1 rounded-lg border border-slate-200 px-2 py-1 text-xs text-slate-600 transition-colors hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
                  >
                    下一页 <ChevronRight className="h-3 w-3" />
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
