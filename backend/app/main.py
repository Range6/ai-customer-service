"""FastAPI 应用入口。"""
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from .config import settings
from .database import init_db
from .api import admin, auth, chat, knowledge, sessions

TAG_METADATA = [
    {"name": "认证", "description": "注册 / 登录 / 用户信息 / 每日额度"},
    {"name": "会话", "description": "会话管理 / 消息历史 / 反馈"},
    {"name": "问答", "description": "SSE 流式智能问答（RAG）"},
    {"name": "知识库", "description": "知识库 / 文档上传 / 向量化"},
    {"name": "管理后台", "description": "全量会话 / 反馈统计 / 趋势"},
]


@asynccontextmanager
async def lifespan(app: FastAPI):
    # 启动时初始化数据表与种子数据
    await init_db()
    from .services.seed_service import seed_if_empty
    await seed_if_empty()
    yield


app = FastAPI(
    title=settings.APP_NAME,
    description="基于 RAG 架构的企业级 AI 智能客服系统 API",
    version="1.0.0",
    lifespan=lifespan,
    openapi_tags=TAG_METADATA,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(auth.router)
app.include_router(sessions.router)
app.include_router(knowledge.router)
app.include_router(chat.router)
app.include_router(admin.router)


@app.get("/api/health", tags=["系统"], summary="健康检查")
async def health():
    return {"status": "ok", "app": settings.APP_NAME, "env": settings.APP_ENV}
