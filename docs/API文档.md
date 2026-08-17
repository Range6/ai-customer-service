# API 文档

- 基础路径：`http://localhost:8000`
- 认证方式：`Authorization: Bearer <access_token>`（除注册/登录/健康检查外均需）
- 所有接口返回 JSON；流式问答为 SSE（`text/event-stream`）
- Swagger UI：`http://localhost:8000/docs`

---

## 1. 认证

### 1.1 注册

`POST /api/auth/register`

请求：

```json
{
  "username": "zhangsan",
  "password": "123456",
  "nickname": "张三",
  "phone": "13800000000",
  "email": "zhangsan@example.com"
}
```

响应（200）：

```json
{
  "access_token": "eyJhbGciOiJIUzI1NiIs...",
  "token_type": "bearer",
  "user": {
    "id": 3,
    "username": "zhangsan",
    "nickname": "张三",
    "phone": "13800000000",
    "email": "zhangsan@example.com",
    "role": "user",
    "created_at": "2026-08-12T10:00:00"
  }
}
```

> 说明：首个注册用户自动成为管理员。用户名/手机号/邮箱不可重复。

### 1.2 登录

`POST /api/auth/login`

支持**用户名 / 手机号 / 邮箱**任一作为 `username` 登录。

请求：

```json
{ "username": "demo", "password": "demo123" }
```

响应同上。错误：401 用户名或密码错误；403 账号被禁用。

### 1.3 当前用户信息

`GET /api/auth/me` → 用户对象（同注册响应中的 `user`）。

### 1.4 今日提问额度

`GET /api/auth/quota`

```json
{ "used": 3, "limit": 100, "remaining": 97 }
```

---

## 2. 会话

### 2.1 会话列表

`GET /api/sessions`

```json
[
  {
    "id": 1,
    "title": "退换货怎么申请？",
    "created_at": "2026-08-12T10:00:00",
    "updated_at": "2026-08-12T10:05:00",
    "message_count": 4
  }
]
```

按更新时间倒序。

### 2.2 创建会话

`POST /api/sessions`

```json
{ "title": "新会话" }
```

### 2.3 会话详情（完整对话记录）

`GET /api/sessions/{session_id}`

```json
{
  "id": 1,
  "title": "退换货怎么申请？",
  "created_at": "2026-08-12T10:00:00",
  "messages": [
    {
      "id": 1,
      "role": "user",
      "content": "退换货怎么申请？",
      "intent": "",
      "sources": null,
      "feedback": "",
      "feedback_text": "",
      "created_at": "2026-08-12T10:00:00"
    },
    {
      "id": 2,
      "role": "assistant",
      "content": "您好，退换货可通过「工单中心」申请…",
      "intent": "after_sales",
      "sources": [
        {
          "document_id": 3,
          "doc_name": "退换货政策.txt",
          "summary": "申请入口：登录官网或智能客服平台，进入\"工单中心\"…",
          "score": 0.83
        }
      ],
      "feedback": "",
      "feedback_text": "",
      "created_at": "2026-08-12T10:00:03"
    }
  ]
}
```

### 2.4 重命名会话

`PATCH /api/sessions/{session_id}`

```json
{ "title": "退换货咨询" }
```

### 2.5 删除会话

`DELETE /api/sessions/{session_id}` → `{ "detail": "已删除" }`

### 2.6 消息反馈（点赞/踩）

`POST /api/sessions/messages/{message_id}/feedback`

```json
{ "feedback": "dislike", "feedback_text": "答非所问" }
```

- `feedback`：`like` / `dislike` / `none`（none 表示取消反馈）
- `feedback_text`：选填，最多 500 字

响应为消息对象。

---

## 3. 智能问答（SSE 流式）

### 3.1 发起问答

`POST /api/chat/stream`

请求：

```json
{
  "session_id": null,
  "question": "退换货怎么申请？",
  "kb_ids": null
}
```

| 字段 | 说明 |
| --- | --- |
| `session_id` | 传入已有会话则续聊；`null` 自动新建会话 |
| `question` | 问题，≤ 500 字 |
| `kb_ids` | 指定知识库 id 列表（可选）；缺省时自动多知识库路由 |

错误响应：

- 400：问题为空 / 超过 500 字
- 429：今日额度用尽

### 3.2 SSE 事件协议

响应头：`Content-Type: text/event-stream`。每帧格式：

```
event: <事件名>
data: <JSON 字符串>

```

事件顺序（正常问答）：`intent → sources → delta* → done → suggestions`

| 事件 | data | 说明 |
| --- | --- | --- |
| `intent` | `{"intent":"after_sales","label":"售后问题"}` | 意图识别结果（product/after_sales/complaint/small_talk） |
| `sources` | `[{"document_id":3,"doc_name":"退换货政策.txt","summary":"…","score":0.83}]` | 引用来源列表 |
| `delta` | `{"content":"您好，"}` | 生成中的增量文本，逐字拼接渲染 |
| `suggestions` | `["退款多久到账？","需要什么材料？"]` | 回答结束后的追问建议（2-3 条） |
| `done` | `{"message_id":12,"usage":20,"fallback":false}` | 回答结束，`message_id` 用于反馈；`fallback=true` 表示命中兜底话术 |
| `error` | `{"detail":"AI 服务响应超时，请稍后重试"}` | 链路异常 |

**兜底话术**：检索最高相似度低于阈值（默认 0.55）时，不调用 LLM，直接返回标准兜底话术，绝不编造答案。

**前端消费示例**：

```javascript
const resp = await fetch("/api/chat/stream", {
  method: "POST",
  headers: { "Content-Type": "application/json", Authorization: `Bearer ${token}` },
  body: JSON.stringify({ session_id, question }),
});
const reader = resp.body.getReader();
const decoder = new TextDecoder();
let buf = "";
while (true) {
  const { done, value } = await reader.read();
  if (done) break;
  buf += decoder.decode(value, { stream: true });
  const blocks = buf.split("\n\n");
  buf = blocks.pop();
  for (const b of blocks) {
    const event = /^event: (.+)$/m.exec(b)?.[1];
    const data = /^data: (.+)$/m.exec(b)?.[1];
    console.log(event, JSON.parse(data));
  }
}
```

---

## 4. 知识库

### 4.1 知识库列表

`GET /api/knowledge/kbs`

```json
[
  {
    "id": 1,
    "name": "星辰科技官方知识库",
    "description": "预置示例知识库…",
    "created_at": "2026-08-12T09:00:00",
    "doc_count": 3
  }
]
```

### 4.2 创建知识库

`POST /api/knowledge/kbs`

```json
{ "name": "新产品FAQ库", "description": "2026 新品资料" }
```

### 4.3 删除知识库

`DELETE /api/knowledge/kbs/{kb_id}` → 同步清除该库全部向量数据。

### 4.4 文档列表

`GET /api/knowledge/kbs/{kb_id}/documents`

```json
[
  {
    "id": 3,
    "kb_id": 1,
    "filename": "退换货政策.txt",
    "file_type": "txt",
    "file_size": 2240,
    "status": "ready",
    "chunk_count": 8,
    "error_msg": "",
    "created_at": "2026-08-12T09:00:01"
  }
]
```

`status`：`processing`（处理中）/ `ready`（就绪）/ `failed`（失败，`error_msg` 记录原因）。

### 4.5 上传文档

`POST /api/knowledge/kbs/{kb_id}/documents`（`multipart/form-data`，字段名 `file`）

- 支持格式：`.txt` / `.md` / `.markdown` / `.pdf`
- 单文件 ≤ 20MB
- 上传后后台异步执行：解析 → 分块 → 向量化 → 写入 Qdrant，状态由 `processing` → `ready`

### 4.6 删除文档

`DELETE /api/knowledge/documents/{doc_id}` → 同步清除该文档全部向量。

---

## 5. 管理后台（管理员）

### 5.1 运营统计

`GET /api/admin/stats`

```json
{
  "total_users": 5,
  "total_sessions": 12,
  "total_messages": 60,
  "today_questions": 8,
  "like_count": 10,
  "dislike_count": 2,
  "like_rate": 0.833,
  "daily_trend": [ { "date": "2026-07-30", "count": 4 } ],
  "intent_distribution": [ { "intent": "product", "count": 30 } ],
  "recent_feedbacks": [ { "id": 10, "session_id": 2, "content_preview": "…", "feedback": "dislike", "feedback_text": "…", "created_at": "…" } ],
  "recent_sessions": [ { "id": 2, "title": "…", "username": "demo", "created_at": "…" } ]
}
```

- `daily_trend`：近 14 天每日问答量（按用户提问数）
- `intent_distribution`：各意图回答数量
- 权限：非管理员返回 403

### 5.2 全量会话记录（分页）

`GET /api/admin/sessions?page=1&page_size=20`

- `page`：页码，从 1 开始，默认 1
- `page_size`：每页条数，默认 20，上限 100
- 按 `updated_at` 倒序返回全部会话，含用户名与消息数

```json
{
  "total": 12,
  "page": 1,
  "page_size": 20,
  "items": [
    { "id": 12, "title": "…", "username": "demo", "message_count": 6, "created_at": "…", "updated_at": "…" }
  ]
}
```

- 权限：非管理员返回 403

---

## 6. 系统

`GET /api/health`

```json
{ "status": "ok", "app": "AI智能客服系统", "env": "development" }
```

## 7. 通用错误格式

```json
{ "detail": "错误描述" }
```

| 状态码 | 含义 |
| --- | --- |
| 400 | 参数校验失败 / 业务规则拒绝（如超过 500 字） |
| 401 | 未登录 / 凭证无效 |
| 403 | 无权限（如非管理员访问后台） |
| 404 | 资源不存在 |
| 429 | 今日提问额度用尽 |
| 500 | 服务端异常 |
