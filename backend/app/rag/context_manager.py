"""大规模上下文保障机制（加分项，代码实现）。

背景：当检索命中片段较多时（Top-50），若全部塞入 Prompt 会导致：
1. 大模型注意力被大量低相关文本稀释，产生幻觉；
2. token 超限被截断，丢失关键规则。

本模块通过四步保障：
1. 规则优先级排序：对片段按「业务规则 > 标题/条款 > 普通」加权重排，规则类片段不会被长文淹没；
2. 分层摘要：高相关 Top-N 片段原文保留进 Prompt；其余片段按文档分组，由 LLM 压缩为要点（防稀释）；
3. Token 预算裁剪：按可配置预算裁剪低优先级内容，超限先裁摘要再裁低分片段；
4. 分步校验：回答生成后，对规则类片段做二次 LLM 校验，遗漏时追加纠正说明。
"""
from __future__ import annotations

import asyncio
from dataclasses import dataclass, field
from typing import List, Optional

from ..config import settings
from .llm import llm_client
from .prompt import build_summary_messages, build_verify_messages

_PRIORITY_WEIGHT = {"rule": 0.10, "heading": 0.05, "normal": 0.0}


@dataclass
class PreparedContext:
    top_chunks: List[dict] = field(default_factory=list)   # 高相关片段（原文进 Prompt）
    summaries: List[str] = field(default_factory=list)     # 分层摘要文本
    summary_kb_names: List[str] = field(default_factory=list)  # 各摘要对应的知识库名
    rule_chunks: List[str] = field(default_factory=list)   # 规则类片段（用于分步校验）
    total_tokens: int = 0
    dropped_count: int = 0                                 # 因预算被裁掉的片段数


def _priority_weight(chunk: dict) -> float:
    return _PRIORITY_WEIGHT.get(chunk.get("priority", "normal"), 0.0)


def _sort_hits(hits: List[dict]) -> List[dict]:
    """规则优先级 + 相似度加权排序（稳定性由 enumerate 保证）。"""
    ranked = sorted(
        enumerate(hits),
        key=lambda it: it[1].get("score", 0.0) + _priority_weight(it[1]),
        reverse=True,
    )
    return [chunk for _, chunk in ranked]


def _estimate_tokens(text: str) -> int:
    return max(1, int(len(text) / 1.5))


class ContextManager:
    """上下文组装与保障器。"""

    def __init__(self) -> None:
        self.top_context = settings.TOP_CONTEXT
        self.budget = settings.TOKEN_BUDGET
        self.summary_enabled = settings.CONTEXT_SUMMARY_ENABLED

    async def prepare(
        self,
        hits: List[dict],
        kb_names: Optional[List[str]] = None,
    ) -> PreparedContext:
        """将检索结果整理为 Prompt 可用的上下文。"""
        ctx = PreparedContext()
        if not hits:
            return ctx

        sorted_hits = _sort_hits(hits)

        # 1. 规则片段单独保留（供分步校验），同时参与主体组装
        ctx.rule_chunks = [
            h["text"] for h in sorted_hits if h.get("priority") == "rule"
        ][:5]

        # 2. 高相关片段原文保留
        ctx.top_chunks = []
        for i, h in enumerate(sorted_hits[: self.top_context]):
            ctx.top_chunks.append(
                {
                    "index": i + 1,
                    "doc_name": h.get("doc_name", ""),
                    "text": h.get("text", ""),
                    "score": h.get("score", 0.0),
                    "priority": h.get("priority", "normal"),
                }
            )

        # 3. 其余片段分层摘要
        rest = sorted_hits[self.top_context :]
        if rest and self.summary_enabled:
            ctx.summaries, ctx.summary_kb_names = await self._summarize_rest(rest)

        # 4. Token 预算裁剪
        self._apply_budget(ctx)

        # 估算总 token
        total = sum(_estimate_tokens(c["text"]) for c in ctx.top_chunks)
        total += sum(_estimate_tokens(s) for s in ctx.summaries)
        ctx.total_tokens = total
        return ctx

    async def _summarize_rest(self, rest: List[dict]) -> tuple[List[str], List[str]]:
        """按文档分组做分层摘要，组数受限；摘要失败时降级为原文拼接。"""
        groups: dict[str, List[str]] = {}
        for h in rest:
            doc_name = h.get("doc_name", "未命名文档")
            groups.setdefault(doc_name, []).append(h.get("text", ""))

        # 只保留片段数最多的前 N 组
        ordered = sorted(groups.items(), key=lambda kv: len(kv[1]), reverse=True)[
            : settings.CONTEXT_SUMMARY_TOPICS
        ]

        summaries: List[str] = []
        kb_names: List[str] = []
        for doc_name, texts in ordered:
            # 每组合并前 6 条片段，限制摘要输入长度
            merged = "\n".join(texts[:6])[:1500]
            kb_names.append(doc_name)
            try:
                text = await asyncio.wait_for(
                    llm_client.chat(
                        build_summary_messages(doc_name, [merged]),
                        temperature=0.2,
                        max_tokens=256,
                    ),
                    timeout=20,
                )
                summaries.append(text.strip() or f"{doc_name}：{merged[:100]}…")
            except Exception:
                # 降级：不丢信息，交给预算裁剪兜底
                summaries.append(f"{doc_name}：{merged[:200]}…")
        return summaries, kb_names

    def _apply_budget(self, ctx: PreparedContext) -> None:
        """按 token 预算裁剪：优先保留原文片段，再保留摘要。"""
        budget = self.budget
        tokens = sum(_estimate_tokens(c["text"]) for c in ctx.top_chunks)
        dropped = 0

        # 先裁摘要（从末尾低优先级开始）
        while ctx.summaries and tokens > budget:
            s = ctx.summaries.pop()
            ctx.summary_kb_names.pop()
            tokens -= _estimate_tokens(s)
            dropped += 1

        # 再裁低分原文片段
        while ctx.top_chunks and tokens > budget:
            c = ctx.top_chunks.pop()
            tokens -= _estimate_tokens(c["text"])
            dropped += 1

        ctx.dropped_count = dropped

    async def verify(self, question: str, answer: str, rule_chunks: List[str]) -> Optional[str]:
        """回答生成后分步校验：检查规则要点是否被覆盖，返回需追加的纠正说明。"""
        if not settings.VERIFY_RULES or not rule_chunks:
            return None
        try:
            text = await asyncio.wait_for(
                llm_client.chat(
                    build_verify_messages(question, answer, rule_chunks),
                    temperature=0.0,
                    max_tokens=200,
                ),
                timeout=20,
            )
            import json
            import re

            m = re.search(r"\{.*\}", text, re.DOTALL)
            if not m:
                return None
            data = json.loads(m.group(0))
            if not data.get("covered") and data.get("correction"):
                return f"（补充说明）{data['correction']}"
        except Exception:
            return None
        return None


context_manager = ContextManager()
