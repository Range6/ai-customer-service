import React from "react";
import { NavLink, Outlet, useNavigate } from "react-router-dom";
import {
  Bot,
  ChartBar,
  Database,
  LogOut,
  MessageSquare,
  User as UserIcon,
} from "lucide-react";
import { useAuth } from "../store/AuthContext";

// 顶部导航配置：end=true 表示该路由需精确匹配（首页）；adminOnly 的项仅管理员可见
const NAV_ITEMS = [
  { to: "/", label: "智能对话", icon: MessageSquare, end: true },
  { to: "/knowledge", label: "知识库", icon: Database },
  { to: "/admin", label: "管理后台", icon: ChartBar, adminOnly: true },
  { to: "/profile", label: "个人中心", icon: UserIcon },
];

export default function Layout() {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  return (
    <div className="flex min-h-screen flex-col bg-gradient-to-br from-slate-50 via-white to-indigo-50/60">
      {/* 顶部导航 */}
      <header className="fixed inset-x-0 top-0 z-40 border-b border-white/60 bg-white/70 backdrop-blur-xl">
        <div className="mx-auto flex h-14 max-w-7xl items-center justify-between px-4">
          <NavLink to="/" className="flex items-center gap-2.5">
            <div className="flex h-8 w-8 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-accent-500 shadow-glow">
              <Bot className="h-4.5 w-4.5 text-white" />
            </div>
            <span className="text-[15px] font-semibold tracking-wide text-slate-900">
              星辰智能客服
            </span>
          </NavLink>

          <nav className="flex items-center gap-1">
            {NAV_ITEMS.filter((i) => !i.adminOnly || user?.role === "admin").map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                className={({ isActive }) =>
                  `flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-sm transition-all ${
                    isActive
                      ? "bg-gradient-to-r from-primary-600 to-accent-500 text-white shadow-card"
                      : "text-slate-600 hover:bg-primary-50 hover:text-primary-600"
                  }`
                }
              >
                <item.icon className="h-4 w-4" />
                {item.label}
              </NavLink>
            ))}
          </nav>

          <div className="flex items-center gap-3">
            <span className="hidden text-sm text-slate-500 sm:block">{user?.nickname}</span>
            <button
              onClick={() => {
                logout();
                navigate("/login");
              }}
              className="flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-3 py-1.5 text-sm text-slate-600 hover:border-red-200 hover:text-red-500 transition-colors cursor-pointer"
              title="退出登录"
            >
              <LogOut className="h-4 w-4" />
              退出
            </button>
          </div>
        </div>
      </header>

      {/* 主内容区：pt-14 避免被导航遮挡 */}
      <main className="mx-auto w-full max-w-7xl flex-1 px-4 pt-[72px] pb-8">
        <Outlet />
      </main>
    </div>
  );
}
