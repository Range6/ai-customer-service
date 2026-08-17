"""每日提问额度服务：查询 / 消费（并发安全）。"""
from datetime import date

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import DailyUsage


class QuotaExceededError(Exception):
    """当日额度已用尽。"""


async def get_usage_row(db: AsyncSession, user_id: int, usage_date: date) -> DailyUsage:
    result = await db.execute(
        select(DailyUsage).where(
            DailyUsage.user_id == user_id, DailyUsage.usage_date == usage_date
        )
    )
    row = result.scalars().first()
    if row is None:
        row = DailyUsage(user_id=user_id, usage_date=usage_date, used_count=0)
        db.add(row)
        await db.flush()
    return row


async def get_quota(db: AsyncSession, user_id: int) -> dict:
    """返回当日用量信息。"""
    row = await get_usage_row(db, user_id, date.today())
    used = row.used_count
    limit = settings.DAILY_QUOTA
    return {"used": used, "limit": limit, "remaining": max(0, limit - used)}


async def consume_quota(db: AsyncSession, user_id: int) -> None:
    """消费一次提问额度；超限抛 QuotaExceededError。

    使用行级锁（SELECT ... FOR UPDATE）防止并发超发。
    """
    usage_date = date.today()
    result = await db.execute(
        select(DailyUsage)
        .where(DailyUsage.user_id == user_id, DailyUsage.usage_date == usage_date)
        .with_for_update()
    )
    row = result.scalars().first()
    if row is None:
        row = DailyUsage(user_id=user_id, usage_date=usage_date, used_count=0)
        db.add(row)
        await db.flush()

    if row.used_count >= settings.DAILY_QUOTA:
        raise QuotaExceededError("今日提问额度已用完，请明天再来")

    row.used_count += 1
    await db.flush()
