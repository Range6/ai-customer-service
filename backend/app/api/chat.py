"""智能问答接口：SSE 流式返回。"""
from fastapi import APIRouter, Depends, HTTPException
from fastapi.responses import StreamingResponse
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..database import get_db
from ..models import User
from ..rag.stream_service import sse, stream_answer
from ..schemas import ChatRequest
from ..security import get_current_user
from ..services.quota_service import QuotaExceededError, consume_quota

router = APIRouter(prefix="/api/chat", tags=["问答"])


@router.post("/stream", summary="流式问答（SSE）")
async def chat_stream(
    payload: ChatRequest,
    user: User = Depends(get_current_user),
    db: AsyncSession = Depends(get_db),
):
    question = payload.question.strip()
    # 业务规则：单次提问不超过 500 字
    if not question:
        raise HTTPException(status_code=400, detail="问题不能为空")
    if len(question) > settings.MAX_QUESTION_LEN:
        raise HTTPException(
            status_code=400,
            detail=f"单次提问不能超过 {settings.MAX_QUESTION_LEN} 字（当前 {len(question)} 字）",
        )

    # 每日提问限额校验 + 消费
    try:
        await consume_quota(db, user.id)
    except QuotaExceededError as e:
        raise HTTPException(status_code=429, detail=str(e))

    async def event_generator():
        async for event in stream_answer(
            db, user.id, payload.session_id, question, payload.kb_ids
        ):
            yield event
        # 兜底：极端情况下确保结束标记
        yield sse("done", {"message_id": None, "usage": 0})

    return StreamingResponse(
        event_generator(),
        media_type="text/event-stream",
        headers={
            "Cache-Control": "no-cache",
            "Connection": "keep-alive",
            "X-Accel-Buffering": "no",
        },
    )
