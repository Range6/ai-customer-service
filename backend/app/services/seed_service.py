"""启动种子：预置知识库文档向量化 + 演示账号。"""
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..database import AsyncSessionLocal
from ..models import User
from ..security import hash_password
from .knowledge_service import ensure_upload_dir, seed_knowledge_if_empty

DEMO_ACCOUNTS = [
    {"username": "admin", "password": "admin123", "nickname": "系统管理员", "role": "admin"},
    {"username": "demo", "password": "demo123", "nickname": "演示用户", "role": "user"},
]


async def seed_demo_accounts() -> None:
    """创建演示账号（不存在时）。"""
    db: AsyncSession = AsyncSessionLocal()
    try:
        for acc in DEMO_ACCOUNTS:
            exists = await db.scalar(select(User).where(User.username == acc["username"]))
            if exists:
                continue
            user = User(
                username=acc["username"],
                password_hash=hash_password(acc["password"]),
                nickname=acc["nickname"],
                phone="",
                email="",
                role=acc["role"],
                status=1,
            )
            db.add(user)
        await db.commit()
    finally:
        await db.close()


async def seed_if_empty() -> None:
    """应用启动时调用：初始化上传目录、知识库与文档、演示账号。"""
    ensure_upload_dir()
    await seed_knowledge_if_empty()
    await seed_demo_accounts()
    print(f"[seed] 初始化完成（环境: {settings.APP_ENV}）")
