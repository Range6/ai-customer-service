"""文本分块：按标题/段落切分 + 字符窗口重叠，兼顾语义完整与检索粒度。"""
from __future__ import annotations

import re
from typing import List

# 标题正则：markdown 的 # 与纯文本中常见的 "一、/1. 标题" 等
_HEADING_RE = re.compile(r"^(#{1,6}\s|第[一二三四五六七八九十百]+[章节部分]\s|[\d一二三四五六七八九十]+[、.．]\s*\S)")


def split_blocks(text: str) -> List[str]:
    """先按标题切分成逻辑块，再合并小段，保证每个候选块尽量是语义单元。"""
    lines = text.splitlines()
    blocks: List[str] = []
    current: List[str] = []

    def flush():
        nonlocal current
        if current:
            block = "\n".join(current).strip()
            if block:
                blocks.append(block)
            current = []

    for line in lines:
        stripped = line.strip()
        if not stripped:
            flush()
            continue
        if _HEADING_RE.match(stripped):
            flush()
            current.append(stripped)
        else:
            current.append(line)
    flush()
    return blocks or [text.strip()]


def chunk_text(
    text: str,
    chunk_size: int = 400,
    overlap: int = 80,
) -> List[str]:
    """将文本切分为带重叠的片段。

    策略：
    1. 先按标题/空行切成逻辑块（尽量不切断语义单元）；
    2. 超过 chunk_size 的大块再按窗口切分并加入 overlap；
    3. 返回去掉首尾空白的片段列表。
    """
    text = (text or "").strip()
    if not text:
        return []

    blocks = split_blocks(text)
    chunks: List[str] = []

    for block in blocks:
        if len(block) <= chunk_size:
            chunks.append(block)
            continue
        # 大块按窗口切分，保留重叠
        start = 0
        while start < len(block):
            end = start + chunk_size
            piece = block[start:end]
            if piece.strip():
                chunks.append(piece.strip())
            if end >= len(block):
                break
            start = end - overlap
    return chunks


# 规则类强特征词：命中即视为业务规则片段（如退款/换货/质保条款）
_RULE_HINTS = (
    "无理由退款", "退货", "换货", "质保", "保价", "退款",
    "政策", "条款", "申请条件", "时限", "期限",
    "工作日", "自然日", "日内", "严禁", "不得", "必须",
)


def extract_priority(text: str) -> str:
    """从片段文本中识别业务规则优先级标记（用于上下文保障机制排序）。

    判定顺序：规则特征词 > 标题特征 > 普通。特征词取强信号（条款/时限类词），
    避免被"重要""必须"等弱信号误判（如 FAQ 中提到"关键规则可加重要标注"）。
    """
    if any(hint in text for hint in _RULE_HINTS):
        return "rule"
    if "【" in text or "##" in text or "一、" in text:
        return "heading"
    return "normal"
