import axios from "axios";

/** localStorage 中保存 JWT 的键名 */
const TOKEN_KEY = "ai_cs_token";

/**
 * 全局 axios 实例
 * - baseURL 走 Vite 代理（/api → 后端 8000），前端不直接暴露后端地址
 * - 60s 超时，覆盖上传大文档 / 流式回答等慢请求场景
 */
export const api = axios.create({
  baseURL: "/api",
  timeout: 60000,
});

// 请求拦截器：每次请求自动附带 JWT（登录后所有接口都靠它鉴权）
api.interceptors.request.use((config) => {
  const token = localStorage.getItem(TOKEN_KEY);
  if (token) {
    config.headers.Authorization = `Bearer ${token}`;
  }
  return config;
});

// 响应拦截器：统一处理错误
// - 401（token 失效/未登录）→ 清掉本地 token 并跳回登录页（登录页本身除外，避免死循环）
// - 其余错误 → 提取后端返回的 detail 提示语，包装成 Error 抛给调用方
api.interceptors.response.use(
  (resp) => resp,
  (error) => {
    const status = error?.response?.status;
    const detail = error?.response?.data?.detail;
    if (status === 401 && !window.location.pathname.startsWith("/login")) {
      localStorage.removeItem(TOKEN_KEY);
      window.location.href = "/login";
    }
    return Promise.reject(new Error(detail || error.message || "请求失败"));
  }
);

/** 登录凭证（JWT）的本地存取封装，集中管理避免散落各处的 localStorage 字符串 */
export const authStorage = {
  getToken: () => localStorage.getItem(TOKEN_KEY),
  setToken: (token: string) => localStorage.setItem(TOKEN_KEY, token),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};

// ===== 后端接口返回的数据类型定义（与 backend/app/schemas.py 对应） =====

/** 登录用户信息 */
export interface User {
  id: number;
  username: string;
  nickname: string;
  phone: string;
  email: string;
  role: string; // "user" 普通用户 / "admin" 管理员
  created_at: string;
}

/** 单条聊天消息 */
export interface MessageItem {
  id: number;
  role: "user" | "assistant";
  content: string;
  intent: string; // 意图标签（product / after_sales / complaint / small_talk）
  sources: SourceItem[] | null; // 引用来源（RAG 检索到的知识片段）
  feedback: string; // "like" / "dislike" / "none"
  feedback_text: string; // 不喜欢时的补充说明
  created_at: string;
}

/** RAG 引用来源（向量检索命中的知识片段） */
export interface SourceItem {
  document_id: number;
  doc_name: string;
  summary: string; // 片段摘要
  score: number; // 相关度分数 0~1
}

/** 会话列表项 */
export interface SessionItem {
  id: number;
  title: string;
  created_at: string;
  updated_at: string;
  message_count: number;
}

/** 知识库 */
export interface KnowledgeBaseItem {
  id: number;
  name: string;
  description: string;
  created_at: string;
  doc_count: number;
}

/** 知识库中的文档 */
export interface DocumentItem {
  id: number;
  kb_id: number;
  filename: string;
  file_type: string; // txt / md / pdf
  file_size: number;
  status: string; // pending / processing / ready / failed
  chunk_count: number; // 切分后的片段数
  error_msg: string;
  created_at: string;
}

/** 管理后台统计数据 */
export interface AdminStats {
  total_users: number;
  total_sessions: number;
  total_messages: number;
  today_questions: number;
  like_count: number;
  dislike_count: number;
  like_rate: number;
  daily_trend: { date: string; count: number }[];
  intent_distribution: { intent: string; count: number }[];
  recent_feedbacks: {
    id: number;
    session_id: number;
    content_preview: string;
    feedback: string;
    feedback_text: string;
    created_at: string;
  }[];
  recent_sessions: {
    id: number;
    title: string;
    username: string;
    created_at: string;
  }[];
}

/** 管理后台：全量会话记录项 */
export interface AdminSessionItem {
  id: number;
  title: string;
  username: string;
  message_count: number;
  created_at: string;
  updated_at: string;
}

/** 管理后台：全量会话记录分页响应 */
export interface AdminSessionsResp {
  total: number;
  page: number;
  page_size: number;
  items: AdminSessionItem[];
}
