import React, { createContext, useContext, useEffect, useState } from "react";
import { api, authStorage, User } from "../api/client";

interface AuthState {
  user: User | null;
  loading: boolean;
  login: (username: string, password: string) => Promise<void>;
  register: (payload: {
    username: string;
    password: string;
    nickname?: string;
    phone?: string;
    email?: string;
  }) => Promise<void>;
  logout: () => void;
  refreshUser: () => Promise<void>;
}

const AuthContext = createContext<AuthState>(null!);

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  // loading 用于首屏：刷新页面后先验证本地 token 是否仍有效，期间展示加载页
  const [loading, setLoading] = useState(true);

  // 应用启动时恢复登录态：本地有 token 就调 /auth/me 拉取用户信息
  useEffect(() => {
    const token = authStorage.getToken();
    if (token) {
      api
        .get<User>("/auth/me")
        .then((r) => setUser(r.data))
        .catch(() => authStorage.clear()) // token 失效则清掉，回到未登录态
        .finally(() => setLoading(false));
    } else {
      setLoading(false);
    }
  }, []);

  // 登录：后端返回 JWT + 用户信息，JWT 存 localStorage，用户信息进内存 state
  const login = async (username: string, password: string) => {
    const resp = await api.post("/auth/login", { username, password });
    authStorage.setToken(resp.data.access_token);
    setUser(resp.data.user);
  };

  // 注册：成功后自动登录（后端注册接口同样会签发 token）
  const register = async (payload: {
    username: string;
    password: string;
    nickname?: string;
    phone?: string;
    email?: string;
  }) => {
    const resp = await api.post("/auth/register", payload);
    authStorage.setToken(resp.data.access_token);
    setUser(resp.data.user);
  };

  // 退出：清掉本地 token 与内存用户
  const logout = () => {
    authStorage.clear();
    setUser(null);
  };

  // 主动刷新用户信息（如个人信息页修改资料后调用）
  const refreshUser = async () => {
    const resp = await api.get<User>("/auth/me");
    setUser(resp.data);
  };

  return (
    <AuthContext.Provider value={{ user, loading, login, register, logout, refreshUser }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  return useContext(AuthContext);
}
