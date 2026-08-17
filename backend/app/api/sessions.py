"""会话接口：列表 / 创建 / 详情 / 重命名 / 删除 / 消息反馈。"""
from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models import Message, User
from ..schemas import (
    FeedbackIn,
    MessageOut,
    SessionCreate,
    SessionDetailOut,
    SessionOut,
)
from ..security import get_current_user
from ..services.session_service import (
    SessionError,
    create_session,
    delete_session,
    get_session_detail,
    list_sessions,
    rename_session,
    submit_feedback,
)

router = APIRouter(prefix="/api/sessions", tags=["会话"])


@router.get("", response_model=list[SessionOut], summary="会话列表")
async def list_sessions_api(user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)):
    return await list_sessions(db, user.id)


@router.post("", response_model=SessionOut, summary="创建会话")
async def create_session_api(
    payload: SessionCreate, user: User = Depends(get_current_user), db: AsyncSession = Depends(get_db)
):
    session = await create_session(db, user.id, payload.title)
    out = SessionOut.model_validate(session)
    out.message_count = 0
    return out


@router.get("/{session_id}", response_model=SessionDetailOut, summary="会话详情（完整对话记录）")
async def session_detail(
    session_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        return await get_session_detail(db, user.id, session_id)
    except SessionError as e:
        raise HTTPException(status_code=e.code, detail=e.message)


@router.patch("/{session_id}", response_model=SessionOut, summary="重命名会话")
async def rename_session_api(
    session_id: int,
    payload: SessionCreate,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        session = await rename_session(db, user.id, session_id, payload.title or "")
    except SessionError as e:
        raise HTTPException(status_code=e.code, detail=e.message)
    out = SessionOut.model_validate(session)
    out.message_count = 0
    return out


@router.delete("/{session_id}", summary="删除会话")
async def delete_session_api(
    session_id: int,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        await delete_session(db, user.id, session_id)
    except SessionError as e:
        raise HTTPException(status_code=e.code, detail=e.message)
    return {"detail": "已删除"}


@router.post("/messages/{message_id}/feedback", response_model=MessageOut, summary="对 AI 回答点赞/踩")
async def message_feedback(
    message_id: int,
    payload: FeedbackIn,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    try:
        message = await submit_feedback(
            db, user.id, message_id, payload.feedback, payload.feedback_text or ""
        )
    except SessionError as e:
        raise HTTPException(status_code=e.code, detail=e.message)
    return MessageOut.model_validate(message)
