"""管理后台接口（需管理员权限）。"""
from fastapi import APIRouter, Depends, Query
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models import User
from ..security import get_current_admin
from ..services.admin_service import get_admin_stats, list_all_sessions

router = APIRouter(prefix="/api/admin", tags=["管理后台"])


@router.get("/stats", summary="全量运营统计")
async def admin_stats(
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    return await get_admin_stats(db)


@router.get("/sessions", summary="全量会话记录（分页）")
async def admin_sessions(
    page: int = Query(1, ge=1, description="页码，从 1 开始"),
    page_size: int = Query(20, ge=1, le=100, description="每页条数，默认 20，上限 100"),
    admin: User = Depends(get_current_admin),
    db: AsyncSession = Depends(get_db),
):
    return await list_all_sessions(db, page=page, page_size=page_size)
