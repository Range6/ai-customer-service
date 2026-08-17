import React from "react";
import { BrowserRouter, Navigate, Route, Routes } from "react-router-dom";
import { AuthProvider, useAuth } from "./store/AuthContext";
import { ToastProvider } from "./components/ui/toast";
import Layout from "./components/Layout";
import { PageLoading } from "./components/ui/Spinner";
import LoginPage from "./pages/LoginPage";
import ChatPage from "./pages/ChatPage";
import KnowledgePage from "./pages/KnowledgePage";
import AdminPage from "./pages/AdminPage";
import ProfilePage from "./pages/ProfilePage";

/**
 * 路由守卫：包裹需要登录才能访问的页面
 * - 正在恢复登录态 → 展示加载页（避免闪一下登录页）
 * - 未登录 → 重定向到 /login
 * - 已登录 → 正常渲染子页面
 */
function Protected({ children }: { children: React.ReactNode }) {
  const { user, loading } = useAuth();
  if (loading) return <PageLoading />;
  if (!user) return <Navigate to="/login" replace />;
  return <>{children}</>;
}

export default function App() {
  return (
    <AuthProvider>
      <ToastProvider>
        <BrowserRouter>
          <Routes>
            {/* 公开页：登录 */}
            <Route path="/login" element={<LoginPage />} />
            {/* 受保护页：共享 Layout（顶部导航），仅登录后可访问 */}
            <Route
              element={
                <Protected>
                  <Layout />
                </Protected>
              }
            >
              <Route path="/" element={<ChatPage />} /> {/* 智能对话 */}
              <Route path="/knowledge" element={<KnowledgePage />} /> {/* 知识库管理 */}
              <Route path="/admin" element={<AdminPage />} /> {/* 管理后台（管理员） */}
              <Route path="/profile" element={<ProfilePage />} /> {/* 个人中心 */}
              </Route>
              {/* 兜底：未知路径回首页 */}
              <Route path="*" element={<Navigate to="/" replace />} />
          </Routes>
        </BrowserRouter>
      </ToastProvider>
    </AuthProvider>
  );
}
