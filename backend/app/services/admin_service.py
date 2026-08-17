"""管理后台统计业务逻辑：全量会话 / 反馈统计 / 日均问答量。"""
from datetime import date, datetime, timedelta

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import ChatSession, Message, User

DAILY_TREND_DAYS = 14
DEFAULT_PAGE_SIZE = 20
MAX_PAGE_SIZE = 100


async def list_all_sessions(
    db: AsyncSession, page: int = 1, page_size: int = DEFAULT_PAGE_SIZE
) -> dict:
    """全量会话记录（分页）：含会话标题、用户名、消息数、创建/更新时间。"""
    page = max(1, page)
    page_size = min(max(1, page_size), MAX_PAGE_SIZE)

    total = await db.scalar(select(func.count(ChatSession.id))) or 0
    rows = await db.execute(
        select(ChatSession, User.username, func.count(Message.id))
        .join(User, User.id == ChatSession.user_id)
        .outerjoin(Message, Message.session_id == ChatSession.id)
        .group_by(ChatSession.id)
        .order_by(ChatSession.updated_at.desc())
        .offset((page - 1) * page_size)
        .limit(page_size)
    )
    items = [
        {
            "id": s.id,
            "title": s.title,
            "username": username,
            "message_count": message_count,
            "created_at": s.created_at.isoformat(),
            "updated_at": s.updated_at.isoformat(),
        }
        for s, username, message_count in rows.all()
    ]
    return {
        "total": total,
        "page": page,
        "page_size": page_size,
        "items": items,
    }


async def get_admin_stats(db: AsyncSession) -> dict:
    total_users = await db.scalar(select(func.count(User.id))) or 0
    total_sessions = await db.scalar(select(func.count(ChatSession.id))) or 0
    total_messages = await db.scalar(select(func.count(Message.id))) or 0

    today = date.today()
    today_start = datetime(today.year, today.month, today.day)
    today_questions = await db.scalar(
        select(func.count(Message.id)).where(
            Message.role == "user", Message.created_at >= today_start
        )
    ) or 0

    like_count = (
        await db.scalar(
            select(func.count(Message.id)).where(Message.feedback == "like")
        )
        or 0
    )
    dislike_count = (
        await db.scalar(
            select(func.count(Message.id)).where(Message.feedback == "dislike")
        )
        or 0
    )
    feedback_total = like_count + dislike_count
    like_rate = round(like_count / feedback_total, 3) if feedback_total else 0.0

    # 日均问答量折线（近 14 天，按用户提问数统计）
    start_date = today - timedelta(days=DAILY_TREND_DAYS - 1)
    rows = await db.execute(
        select(func.date(Message.created_at), func.count(Message.id))
        .where(Message.role == "user", func.date(Message.created_at) >= start_date)
        .group_by(func.date(Message.created_at))
    )
    count_map = {str(day): cnt for day, cnt in rows.all()}
    daily_trend = []
    for i in range(DAILY_TREND_DAYS):
        d = start_date + timedelta(days=i)
        daily_trend.append({"date": d.isoformat(), "count": count_map.get(d.isoformat(), 0)})

    # 意图分布
    rows = await db.execute(
        select(Message.intent, func.count(Message.id))
        .where(Message.role == "assistant", Message.intent != "")
        .group_by(Message.intent)
    )
    intent_distribution = [
        {"intent": intent or "unknown", "count": cnt} for intent, cnt in rows.all()
    ]

    # 最近反馈
    rows = await db.execute(
        select(Message).where(Message.feedback != "").order_by(Message.created_at.desc()).limit(20)
    )
    recent_feedbacks = [
        {
            "id": m.id,
            "session_id": m.session_id,
            "content_preview": m.content[:120],
            "feedback": m.feedback,
            "feedback_text": m.feedback_text,
            "created_at": m.created_at.isoformat(),
        }
        for m in rows.scalars().all()
    ]

    # 最近会话（含用户名）
    rows = await db.execute(
        select(ChatSession, User.username)
        .join(User, User.id == ChatSession.user_id)
        .order_by(ChatSession.created_at.desc())
        .limit(10)
    )
    recent_sessions = [
        {
            "id": s.id,
            "title": s.title,
            "username": username,
            "created_at": s.created_at.isoformat(),
        }
        for s, username in rows.all()
    ]

    return {
        "total_users": total_users,
        "total_sessions": total_sessions,
        "total_messages": total_messages,
        "today_questions": today_questions,
        "like_count": like_count,
        "dislike_count": dislike_count,
        "like_rate": like_rate,
        "daily_trend": daily_trend,
        "intent_distribution": intent_distribution,
        "recent_feedbacks": recent_feedbacks,
        "recent_sessions": recent_sessions,
    }
