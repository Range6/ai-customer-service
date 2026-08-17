"""会话与消息业务逻辑：创建 / 列表 / 详情 / 删除 / 反馈。"""
from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..models import ChatSession, Message
from ..schemas import MessageOut, SessionDetailOut, SessionOut


class SessionError(Exception):
    def __init__(self, message: str, code: int = 404):
        super().__init__(message)
        self.message = message
        self.code = code


async def create_session(db: AsyncSession, user_id: int, title: str = "新会话") -> ChatSession:
    session = ChatSession(user_id=user_id, title=title)
    db.add(session)
    await db.commit()
    await db.refresh(session)
    return session


async def list_sessions(db: AsyncSession, user_id: int) -> list[SessionOut]:
    result = await db.execute(
        select(ChatSession)
        .where(ChatSession.user_id == user_id)
        .order_by(ChatSession.updated_at.desc())
    )
    sessions = result.scalars().all()
    outs = []
    for s in sessions:
        msg_count = await db.scalar(
            select(func.count()).select_from(Message).where(Message.session_id == s.id)
        )
        out = SessionOut.model_validate(s)
        out.message_count = msg_count or 0
        outs.append(out)
    return outs


async def get_session(db: AsyncSession, user_id: int, session_id: int) -> ChatSession:
    session = await db.get(ChatSession, session_id)
    if not session or session.user_id != user_id:
        raise SessionError("会话不存在")
    return session


async def get_session_detail(db: AsyncSession, user_id: int, session_id: int) -> SessionDetailOut:
    session = await get_session(db, user_id, session_id)
    result = await db.execute(
        select(Message)
        .where(Message.session_id == session.id)
        .order_by(Message.id.asc())
    )
    messages = result.scalars().all()
    return SessionDetailOut(
        id=session.id,
        title=session.title,
        created_at=session.created_at,
        messages=[MessageOut.model_validate(m) for m in messages],
    )


async def delete_session(db: AsyncSession, user_id: int, session_id: int) -> None:
    session = await get_session(db, user_id, session_id)
    await db.delete(session)
    await db.commit()


async def rename_session(db: AsyncSession, user_id: int, session_id: int, title: str) -> ChatSession:
    session = await get_session(db, user_id, session_id)
    if title.strip():
        session.title = title.strip()[:200]
        await db.commit()
        await db.refresh(session)
    return session


async def submit_feedback(
    db: AsyncSession, user_id: int, message_id: int, feedback: str, feedback_text: str = ""
) -> Message:
    message = await db.get(Message, message_id)
    if not message:
        raise SessionError("消息不存在")
    # 校验消息归属：通过 message -> session -> user
    session = await db.get(ChatSession, message.session_id)
    if not session or session.user_id != user_id:
        raise SessionError("无权操作该消息", 403)

    if feedback == "none":
        message.feedback = ""
        message.feedback_text = ""
    else:
        message.feedback = feedback
        message.feedback_text = (feedback_text or "")[:500]
    await db.commit()
    await db.refresh(message)
    return message
