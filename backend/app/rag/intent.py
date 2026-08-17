"""意图识别：LLM 调用前先分类（产品咨询/售后问题/闲聊/投诉）。"""
from __future__ import annotations

import json
import re
from typing import Optional

from .llm import llm_client
from .prompt import INTENT_LABELS, build_intent_messages

# 关键词快速分类（降低 LLM 调用成本）
_KEYWORD_RULES = [
    ("after_sales", ["退货", "退款", "退换", "换货", "发票", "质保", "保修", "维修", "退款政策", "七天无理由"]),
    ("complaint", ["投诉", "不满", "差评", "太过分", "垃圾", "气死"]),
    ("small_talk", ["你好", "您好", "hello", "hi", "你是谁", "谢谢", "再见", "在吗", "哈哈", "能聊", "介绍下你自己"]),
    ("product", ["价格", "多少钱", "套餐", "功能", "产品", "怎么用", "开通", "试用", "支持", "版本", "有什么"]),
]


def _keyword_classify(question: str) -> Optional[str]:
    q = question.lower()
    for intent, keywords in _KEYWORD_RULES:
        for kw in keywords:
            if kw.lower() in q:
                return intent
    return None


def parse_intent_response(text: str) -> dict:
    """解析 LLM 返回的 JSON，兼容被包裹在 ```json 中的情况。"""
    m = re.search(r"\{.*\}", text, re.DOTALL)
    if not m:
        return {"intent": "product", "label": INTENT_LABELS["product"]}
    try:
        data = json.loads(m.group(0))
    except json.JSONDecodeError:
        return {"intent": "product", "label": INTENT_LABELS["product"]}
    intent = data.get("intent", "product")
    if intent not in INTENT_LABELS:
        intent = "product"
    return {"intent": intent, "label": INTENT_LABELS[intent]}


async def classify_intent(question: str) -> dict:
    """识别用户问题意图。LLM 不可用时降级为关键词规则。"""
    kw = _keyword_classify(question)
    if kw:
        return {"intent": kw, "label": INTENT_LABELS[kw]}

    try:
        text = await llm_client.chat(
            build_intent_messages(question), temperature=0.0, max_tokens=50
        )
        result = parse_intent_response(text)
    except Exception:
        result = {"intent": "product", "label": INTENT_LABELS["product"]}

    # 关键词再兜底：LLM 判断可能与明确关键词冲突时以关键词优先
    kw = _keyword_classify(question)
    if kw and result["intent"] != kw:
        return {"intent": kw, "label": INTENT_LABELS[kw]}
    return result
