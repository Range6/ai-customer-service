"""RAG 问答编排：检索 → 上下文压缩 → LLM 流式 → SSE 事件流 → 追问建议。

SSE 事件协议：
    event: intent       data: {"intent":"product","label":"产品咨询"}
    event: sources      data: [{"document_id":1,"doc_name":"FAQ.md","summary":"…","score":0.83}]
    event: delta        data: {"content":"您好，"}
    event: suggestions  data: ["追问1","追问2"]
    event: done         data: {"message_id":12,"usage":3}
    event: error        data: {"detail":"…"}
"""
from __future__ import annotations

import json
import logging
import traceback
from datetime import datetime
from typing import AsyncIterator, List, Optional

logger = logging.getLogger("rag.stream_service")

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..models import ChatSession, KnowledgeBase, Message
from ..services.quota_service import QuotaExceededError
from .context_manager import context_manager
from .exceptions import AIProviderError
from .intent import classify_intent
from .llm import llm_client
from .prompt import build_rag_messages, build_suggestion_messages
from .router import route_knowledge_bases
from .vector_store import vector_store


def sse(event: str, data: object) -> str:
    return f"event: {event}\ndata: {json.dumps(data, ensure_ascii=False)}\n\n"


async def _get_all_kb_ids(db: AsyncSession) -> List[int]:
    rows = (await db.execute(select(KnowledgeBase.id))).scalars().all()
    return list(rows)


async def _get_history(db: AsyncSession, session_id: int) -> List[dict]:
    """取最近 HISTORY_TURNS 轮对话历史（一问一答为一轮）。"""
    result = await db.execute(
        select(Message)
        .where(Message.session_id == session_id, Message.role.in_(["user", "assistant"]))
        .order_by(Message.id.desc())
        .limit(settings.HISTORY_TURNS * 2)
    )
    messages = list(result.scalars().all())
    messages.reverse()
    return [{"role": m.role, "content": m.content} for m in messages]


def _sources_payload(top_chunks: List[dict]) -> List[dict]:
    return [
        {
            "document_id": c.get("document_id"),
            "doc_name": c.get("doc_name", ""),
            "summary": (c.get("text", "")[:80] + ("…" if len(c.get("text", "")) > 80 else "")),
            "score": round(c.get("score", 0.0), 3),
        }
        for c in top_chunks
    ]


async def stream_answer(
    db: AsyncSession,
    user_id: int,
    session_id: Optional[int],
    question: str,
    kb_ids: Optional[List[int]] = None,
) -> AsyncIterator[str]:
    """核心问答编排，产出 SSE 事件流。"""
    # ---------- 会话准备 ----------
    session = None
    if session_id:
        session = await db.get(ChatSession, session_id)
        if not session or session.user_id != user_id:
            yield sse("error", {"detail": "会话不存在或无权访问"})
            return
    if session is None:
        session = ChatSession(user_id=user_id, title=question[:20])
        db.add(session)
        await db.flush()

    # 保存用户消息
    user_msg = Message(session_id=session.id, role="user", content=question)
    db.add(user_msg)
    await db.flush()

    # ---------- 意图识别（加分项） ----------
    intent_info = {"intent": "product", "label": "产品咨询"}
    if settings.INTENT_ENABLED:
        try:
            intent_info = await classify_intent(question)
        except Exception:
            pass
        yield sse("intent", intent_info)

    answer_parts: List[str] = []
    sources: List[dict] = []
    usage = 0
    message_id = None

    try:
        # ---------- 向量化问题 ----------
        query_vector = (await llm_client.embed([question]))[0]

        # ---------- 多知识库路由（加分项） ----------
        all_kb_ids = await _get_all_kb_ids(db)
        selected_kb_ids = await route_knowledge_bases(query_vector, all_kb_ids, kb_ids)

        # ---------- 向量检索 ----------
        hits = await vector_store.search(
            query_vector=query_vector,
            top_k=settings.RETRIEVE_TOP_K,
            kb_ids=selected_kb_ids,
        )

        # ---------- 兜底话术：检索不到时不编造 ----------
        best_score = max((h["score"] for h in hits), default=0.0)
        if not hits or best_score < settings.SIMILARITY_THRESHOLD:
            fallback = settings.FALLBACK_TEXT
            answer_parts.append(fallback)
            yield sse("delta", {"content": fallback})
            message_id = await _save_assistant(db, session.id, fallback, intent_info, [], usage)
            yield sse("done", {"message_id": message_id, "usage": usage, "fallback": True})
            return

        # ---------- 上下文保障：规则优先级 + 分层摘要 + 预算 ----------
        ctx = await context_manager.prepare(hits)
        sources = _sources_payload(ctx.top_chunks)
        yield sse("sources", sources)

        # ---------- 组装 Prompt 并流式调用 LLM ----------
        history = await _get_history(db, session.id)
        messages = build_rag_messages(
            question=question,
            history=history,
            top_chunks=ctx.top_chunks,
            summaries=ctx.summaries,
            kb_names=ctx.summary_kb_names,
        )

        async for delta in llm_client.chat_stream(messages):
            usage += 1
            answer_parts.append(delta)
            yield sse("delta", {"content": delta})

        answer = "".join(answer_parts)

        # ---------- 分步校验（加分项）：规则覆盖检查 ----------
        correction = await context_manager.verify(question, answer, ctx.rule_chunks)
        if correction:
            answer_parts.append("\n" + correction)
            yield sse("delta", {"content": "\n" + correction})

        final_answer = "".join(answer_parts)
        message_id = await _save_assistant(
            db, session.id, final_answer, intent_info, sources, usage
        )
        yield sse("done", {"message_id": message_id, "usage": usage, "fallback": False})

        # ---------- 追问建议（加分项） ----------
        try:
            suggestion_text = await llm_client.chat(
                build_suggestion_messages(question, final_answer[:800]),
                temperature=0.6,
                max_tokens=120,
            )
            suggestions = _parse_suggestions(suggestion_text)
            if suggestions:
                yield sse("suggestions", suggestions)
        except Exception:
            pass

    except QuotaExceededError as e:
        logger.error("每日额度超限: %s", e)
        yield sse("error", {"detail": str(e)})
    except AIProviderError as e:
        logger.error("AI 服务异常: %s", e.message)
        yield sse("error", {"detail": e.message})
    except Exception as e:
        logger.error("SSE 链路异常 %s: %s\n%s", type(e).__name__, e, traceback.format_exc())
        yield sse("error", {"detail": f"系统繁忙，请稍后重试（{type(e).__name__}）"})
    finally:
        # 更新会话活跃时间
        session.updated_at = datetime.now()
        await db.commit()


def _parse_suggestions(text: str) -> List[str]:
    import re

    m = re.search(r"\[.*\]", text, re.DOTALL)
    if not m:
        return []
    try:
        items = json.loads(m.group(0))
        if isinstance(items, list):
            return [str(i).strip()[:30] for i in items if str(i).strip()][:3]
    except json.JSONDecodeError:
        pass
    return []


async def _save_assistant(
    db: AsyncSession,
    session_id: int,
    content: str,
    intent_info: dict,
    sources: List[dict],
    usage: int,
) -> int:
    msg = Message(
        session_id=session_id,
        role="assistant",
        content=content,
        intent=intent_info.get("intent", ""),
        sources=sources,
    )
    db.add(msg)
    await db.flush()
    return msg.id
