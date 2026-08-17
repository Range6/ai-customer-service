# 星辰智能客服 - 前端

基于 React 18 + TypeScript + Vite + Tailwind CSS 的单页应用。

## 功能

- 登录 / 注册（用户名、手机号、邮箱均可登录）
- 智能对话：SSE 流式逐字渲染、意图标签、引用来源、点赞/踩反馈、追问建议、会话历史
- 知识库管理：多知识库、txt/md/pdf 上传、状态跟踪、删除
- 管理后台：KPI、日均问答量折线图、意图分布、反馈统计、全量会话
- 个人中心：账号信息、每日额度进度环

## 快速开始

```bash
npm install
npm run dev        # http://localhost:5173
```

开发环境通过 Vite 代理将 `/api` 转发到 `http://127.0.0.1:8000`（见 `vite.config.ts`）。

## 构建

```bash
npm run build      # 产物输出到 dist/
npm run preview
```

## 目录结构

```
src/
├── api/          # axios 客户端与 SSE 流式客户端
├── components/   # 布局、消息气泡、输入框、图表等组件
├── pages/        # 登录/对话/知识库/管理后台/个人中心
└── store/        # 全局状态（AuthContext）
```

## 说明

- 前端不直接调用任何 LLM API，所有 AI 能力经后端 `/api` 提供。
- 演示账号：`admin / admin123`（管理员）、`demo / demo123`（用户）。
