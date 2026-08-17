"""多知识库路由：根据问题向量对各知识库打分，自动选择最相关的知识库。"""
from __future__ import annotations

from typing import List, Optional

from ..config import settings
from .vector_store import vector_store

MAX_ROUTED_KBS = 2          # 最多同时路由到的知识库数
ROUTE_SCORE_RATIO = 0.9     # 次优库最高分达到最优库该比例时一并选中


async def route_knowledge_bases(
    query_vector: List[float],
    all_kb_ids: List[int],
    kb_ids: Optional[List[int]] = None,
) -> List[int]:
    """返回实际使用的知识库 id 列表。

    - kb_ids 指定时直接使用；
    - 否则对每个知识库做检索打分，选最优（含次优并列）。
    """
    if kb_ids:
        return [k for k in kb_ids if k in all_kb_ids]

    if len(all_kb_ids) <= 1:
        return all_kb_ids

    kb_scores: dict[int, float] = {}
    for kb_id in all_kb_ids:
        try:
            hits = await vector_store.search(
                query_vector=query_vector,
                top_k=3,
                kb_ids=[kb_id],
                min_score=settings.SIMILARITY_THRESHOLD * 0.5,
            )
            kb_scores[kb_id] = max((h["score"] for h in hits), default=0.0)
        except Exception:
            kb_scores[kb_id] = 0.0

    ranked = sorted(kb_scores.items(), key=lambda x: x[1], reverse=True)
    if not ranked or ranked[0][1] <= 0:
        return all_kb_ids

    best_kb, best_score = ranked[0]
    selected = [best_kb]
    for kb_id, score in ranked[1:MAX_ROUTED_KBS]:
        if score >= best_score * ROUTE_SCORE_RATIO and score > 0:
            selected.append(kb_id)
    return selected
