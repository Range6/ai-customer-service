"""认证接口：注册 / 登录 / 当前用户 / 每日额度。"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models import User
from ..schemas import LoginRequest, QuotaOut, RegisterRequest, TokenResponse, UserOut
from ..security import create_access_token, get_current_user
from ..services.auth_service import AuthError, login, register
from ..services.quota_service import get_quota

router = APIRouter(prefix="/api/auth", tags=["认证"])


@router.post("/register", response_model=TokenResponse, summary="用户注册")
async def register_api(payload: RegisterRequest, db: AsyncSession = Depends(get_db)):
    try:
        user = await register(db, payload)
    except AuthError as e:
        raise HTTPException(status_code=e.code, detail=e.message)
    token = create_access_token(user.id, user.role)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.post("/login", response_model=TokenResponse, summary="用户登录（用户名/手机号/邮箱）")
async def login_api(payload: LoginRequest, db: AsyncSession = Depends(get_db)):
    try:
        user = await login(db, payload.username, payload.password)
    except AuthError as e:
        raise HTTPException(status_code=e.code, detail=e.message)
    token = create_access_token(user.id, user.role)
    return TokenResponse(access_token=token, user=UserOut.model_validate(user))


@router.get("/me", response_model=UserOut, summary="获取当前用户信息")
async def me(user: User = Depends(get_current_user)):
    return UserOut.model_validate(user)


@router.get("/quota", response_model=QuotaOut, summary="获取今日提问额度")
async def quota(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await get_quota(db, user.id)
