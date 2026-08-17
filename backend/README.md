# 星辰智能客服 - 后端

基于 FastAPI + SQLAlchemy(异步) + MySQL + Qdrant + bge-large-zh-v1.5(TEI) 的 RAG 智能客服后端。

## 技术栈

- **框架**：FastAPI + Uvicorn（异步，原生支持 SSE 流式）
- **数据库**：MySQL 8.0（SQLAlchemy 2.0 异步 + aiomysql）
- **向量库**：Qdrant（cosine 距离，1024 维）
- **Embedding**：bge-large-zh-v1.5，经 TEI（text-embeddings-inference）提供 OpenAI 兼容接口
- **LLM**：OpenAI 兼容 API（通义千问 / DeepSeek / Kimi 等，通过环境变量切换）

## 快速开始

```bash
# 1. 安装依赖（uv 管理，基于 pyproject.toml；或 pip install -r requirements.txt）
uv sync

# 2. 配置环境变量（复制 .env.example 为 .env 并填写）
cp .env.example .env

# 3. 初始化数据库（docker-compose 启动 MySQL 时会自动执行 init_db.sql）
mysql -h127.0.0.1 -uai -p123456 < scripts/init_db.sql

# 4. 启动（自动完成预置示例文档向量化）
uv run uvicorn app.main:app --host 0.0.0.0 --port 8000 --reload
```

## API Key 配置

编辑 `backend/.env`：

```ini
# DeepSeek 示例
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_API_KEY=sk-xxxxxxxx
OPENAI_CHAT_MODEL=deepseek-chat

# 通义千问示例
# OPENAI_BASE_URL=https://dashscope.aliyuncs.com/compatible-mode/v1
# OPENAI_CHAT_MODEL=qwen-plus

# Embedding（默认走本地 TEI，端口 8081；TEI 不可用时回退到 API embedding）
# EMBEDDING_BASE_URL=http://127.0.0.1:8081
# EMBEDDING_MODEL=bge-large-zh-v1.5
# EMBEDDING_API_BASE_URL=<你的 embedding API 地址>
# EMBEDDING_API_KEY=<你的 Key；留空则复用 OPENAI_API_KEY>
# OPENAI_EMBEDDING_MODEL=text-embedding-v4
```

> 所有配置均可用环境变量覆盖，见 `app/config.py`。

## 目录结构

```
app/
├── main.py            # 入口：CORS、路由注册、启动初始化
├── config.py          # 全局配置（pydantic-settings）
├── database.py        # 异步引擎与会话
├── models.py          # ORM 模型（User/Session/Message/知识库/用量）
├── schemas.py         # Pydantic 请求/响应模型
├── security.py        # JWT / 密码哈希 / 用户依赖
├── api/               # 路由层：auth/sessions/chat/knowledge/admin
├── services/          # 业务层：认证/会话/额度/知识库/后台统计/种子
└── rag/               # AI 链路：llm/chunker/vector_store/intent/router/
                      #   context_manager/prompt/stream_service
scripts/
├── init_db.sql        # MySQL 建表脚本
└── seed_data.py       # 手动种子脚本
data/knowledge/        # 预置示例文档（启动自动向量化）
```

## 预置账号

| 账号 | 密码 | 角色 |
| --- | --- | --- |
| admin | admin123 | 管理员 |
| demo | demo123 | 普通用户 |

## 在线文档

启动后访问 `http://localhost:8000/docs`（Swagger UI）。
