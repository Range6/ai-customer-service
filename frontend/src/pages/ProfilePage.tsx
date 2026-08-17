import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Gauge, LogOut, Mail, Phone, Shield, User as UserIcon } from "lucide-react";
import { useAuth } from "../store/AuthContext";
import { api } from "../api/client";

export default function ProfilePage() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();
  // 每日提问额度：used 已用 / limit 上限 / remaining 剩余
  const [quota, setQuota] = useState<{ used: number; limit: number; remaining: number } | null>(null);

  // 拉取当前用户的当日额度
  const load = useCallback(async () => {
    try {
      const resp = await api.get("/auth/quota");
      setQuota(resp.data);
    } catch {
      /* 额度接口失败不影响页面，忽略 */
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  // 已用百分比（封顶 100%，供进度环 strokeDashoffset 计算）
  const pct = quota ? Math.min(100, (quota.used / quota.limit) * 100) : 0;
  // 进度环几何参数：圆环半径
  const R = 44;
  const CIRC = 2 * Math.PI * R; // 圆周长，用于计算虚线偏移量

  return (
    <div className="mx-auto max-w-2xl space-y-6">
      <div>
        <h1 className="text-xl font-semibold text-slate-900">个人中心</h1>
        <p className="mt-0.5 text-sm text-slate-400">账号信息与每日额度</p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        {/* 用户信息 */}
        <div className="rounded-2xl border border-slate-100 bg-white p-6 shadow-card">
          <div className="flex items-center gap-4">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-gradient-to-br from-primary-600 to-accent-500 text-white shadow-card">
              <UserIcon className="h-7 w-7" />
            </div>
            <div>
              <h2 className="text-lg font-semibold text-slate-900">{user?.nickname}</h2>
              <p className="text-sm text-slate-400">@{user?.username}</p>
            </div>
          </div>

          <div className="mt-6 space-y-3 text-sm">
            <div className="flex items-center gap-3 text-slate-600">
              <Mail className="h-4 w-4 text-slate-400" />
              <span>{user?.email || "未绑定邮箱"}</span>
            </div>
            <div className="flex items-center gap-3 text-slate-600">
              <Phone className="h-4 w-4 text-slate-400" />
              <span>{user?.phone || "未绑定手机号"}</span>
            </div>
            <div className="flex items-center gap-3 text-slate-600">
              <Shield className="h-4 w-4 text-slate-400" />
              <span className="badge border border-primary-100 bg-primary-50 text-primary-600">
                {user?.role === "admin" ? "管理员" : "普通用户"}
              </span>
            </div>
          </div>

          <button
            onClick={() => {
              logout();
              navigate("/login");
            }}
            className="btn-ghost mt-6 w-full !border-red-100 !text-red-500 hover:!bg-red-50"
          >
            <LogOut className="h-4 w-4" />
            退出登录
          </button>
        </div>

        {/* 每日额度 */}
        <div className="flex flex-col items-center justify-center rounded-2xl border border-slate-100 bg-white p-6 shadow-card">
          <h3 className="mb-4 flex items-center gap-2 text-sm font-semibold text-slate-900">
            <Gauge className="h-4 w-4 text-primary-500" />
            今日提问额度
          </h3>
          <div className="relative h-28 w-28">
            <svg viewBox="0 0 100 100" className="h-full w-full -rotate-90">
              <circle cx="50" cy="50" r={R} fill="none" stroke="#EEF2FF" strokeWidth="9" />
              <circle
                cx="50"
                cy="50"
                r={R}
                fill="none"
                stroke="url(#quotaGrad)"
                strokeWidth="9"
                strokeLinecap="round"
                strokeDasharray={CIRC}
                strokeDashoffset={CIRC * (1 - pct / 100)}
                className="transition-all duration-700"
              />
              <defs>
                <linearGradient id="quotaGrad" x1="0" y1="0" x2="1" y2="1">
                  <stop offset="0%" stopColor="#6366F1" />
                  <stop offset="100%" stopColor="#8B5CF6" />
                </linearGradient>
              </defs>
            </svg>
            <div className="absolute inset-0 flex flex-col items-center justify-center">
              <span className="text-xl font-bold text-slate-900">{quota?.used ?? "-"}</span>
              <span className="text-xs text-slate-400">/ {quota?.limit ?? "-"}</span>
            </div>
          </div>
          <p className="mt-3 text-sm text-slate-500">
            剩余 <span className="font-semibold text-primary-600">{quota?.remaining ?? "-"}</span> 次提问
          </p>
          <p className="mt-1 text-xs text-slate-300">每日 0 点自动重置</p>
        </div>
      </div>
    </div>
  );
}
