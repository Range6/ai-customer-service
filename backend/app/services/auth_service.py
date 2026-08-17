"""认证业务逻辑：注册 / 登录 / 当前用户。"""
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import User
from ..schemas import RegisterRequest
from ..security import hash_password, verify_password
from ..config import settings


class AuthError(Exception):
    """认证相关业务异常。"""

    def __init__(self, message: str, code: int = 400):
        super().__init__(message)
        self.message = message
        self.code = code


async def get_user_by_identifier(db: AsyncSession, identifier: str) -> User | None:
    """支持用户名 / 手机号 / 邮箱 三种登录方式。"""
    stmt = select(User).where(
        (User.username == identifier)
        | (User.phone == identifier)
        | (User.email == identifier)
    )
    result = await db.execute(stmt)
    return result.scalars().first()


async def register(db: AsyncSession, payload: RegisterRequest) -> User:
    if await get_user_by_identifier(db, payload.username):
        raise AuthError("用户名已被注册")
    if payload.phone and await get_user_by_identifier(db, payload.phone):
        raise AuthError("手机号已被注册")
    if payload.email and await get_user_by_identifier(db, payload.email):
        raise AuthError("邮箱已被注册")

    # 首个注册用户自动成为管理员（便于演示管理后台）
    total = await db.scalar(select(func.count(User.id)))
    role = "admin" if total == 0 else "user"

    user = User(
        username=payload.username,
        password_hash=hash_password(payload.password),
        nickname=payload.nickname or payload.username,
        phone=payload.phone or "",
        email=payload.email or "",
        role=role,
        status=1,
    )
    db.add(user)
    await db.commit()
    await db.refresh(user)
    return user


async def login(db: AsyncSession, identifier: str, password: str) -> User:
    user = await get_user_by_identifier(db, identifier)
    if not user or not verify_password(password, user.password_hash):
        raise AuthError("用户名或密码错误", 401)
    if user.status != 1:
        raise AuthError("账号已被禁用", 403)
    return user


def ensure_admin_exists_check(total_users: int) -> None:
    """占位：避免误用，实际逻辑在 register 中处理。"""
    _ = settings.APP_NAME  # noqa
