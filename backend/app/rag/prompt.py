"""Prompt 模板：RAG 问答 / 意图识别 / 追问建议 / 分层摘要 / 规则校验。"""
from __future__ import annotations

from typing import List

from ..config import settings

# ---------------- 意图识别 ----------------
INTENT_SYSTEM = """你是一个客服意图分类器。请判断用户问题的意图，只允许以下四类之一：
- product: 产品咨询（询问产品功能、价格、服务内容等）
- after_sales: 售后问题（退换货、退款、发票、报修、质保等）
- complaint: 投诉（表达不满、要求处理投诉）
- small_talk: 闲聊（问候、自我介绍、与业务无关）

只输出 JSON，不要多余文字，格式：{"intent": "product", "label": "产品咨询"}"""

INTENT_LABELS = {
    "product": "产品咨询",
    "after_sales": "售后问题",
    "complaint": "投诉",
    "small_talk": "闲聊",
}


def build_intent_messages(question: str) -> List[dict]:
    return [
        {"role": "system", "content": INTENT_SYSTEM},
        {"role": "user", "content": f"用户问题：{question}"},
    ]


# ---------------- RAG 主问答 ----------------
RAG_SYSTEM_TEMPLATE = """你是「星辰智能客服云平台」的智能客服助手，负责回答企业客户关于产品、服务、退换货政策等咨询。

回答要求：
1. 只能依据下方提供的「知识内容」作答，不得编造知识库中不存在的信息。
2. 回答要准确、简洁、友好，使用与用户一致的语体。
3. 若知识内容不足以回答，请直接说明"没有找到相关信息"，并建议联系人工客服。
4. 引用知识时，在句末标注来源编号，格式如 [1]、[2]（编号对应下方"知识内容"中的编号）。
5. 涉及规则类内容（如退款时限、质保条款）时，必须准确复述关键条款，不得遗漏或夸大。

===== 知识内容 =====
{knowledge_section}
===== 知识内容结束 =====

【多轮对话历史】（最近的对话，供参考上下文）
{history_section}
【当前问题】
{question}"""


def build_rag_messages(
    question: str,
    history: List[dict],
    top_chunks: List[dict],
    summaries: List[str],
    kb_names: List[str],
) -> List[dict]:
    """组装 RAG 问答消息。

    top_chunks: [{"index":1,"doc_name":"...","text":"..."}]
    summaries: 分层摘要文本列表
    """
    parts: List[str] = []
    idx = 0
    for chunk in top_chunks:
        idx += 1
        parts.append(f"[{idx}] 来源《{chunk['doc_name']}》：\n{chunk['text']}")
    for i, summary in enumerate(summaries):
        idx += 1
        parts.append(f"[{idx}] 参考摘要（《{kb_names[i] if i < len(kb_names) else '知识库'}》相关要点）：\n{summary}")

    knowledge_section = "\n\n".join(parts) if parts else "（无相关知识内容）"

    history_section = ""
    if history:
        lines = []
        for msg in history:
            who = "用户" if msg.get("role") == "user" else "客服"
            lines.append(f"{who}：{msg.get('content', '')}")
        history_section = "\n".join(lines)
    else:
        history_section = "（无）"

    system = RAG_SYSTEM_TEMPLATE.format(
        knowledge_section=knowledge_section,
        history_section=history_section,
        question=question,
    )
    return [
        {"role": "system", "content": system},
        {"role": "user", "content": question},
    ]


# ---------------- 追问建议 ----------------
SUGGESTION_SYSTEM = """你是一个智能客服的追问引导器。基于用户的提问和客服的回答，生成 2-3 个用户可能继续追问的短问题，帮助用户深入了解。
要求：
1. 问题要简短（不超过 20 字），自然口语化；
2. 与已回答内容相关，避免重复已答内容；
3. 只输出 JSON 数组，如 ["追问1", "追问2", "追问3"]，不要多余文字。"""


def build_suggestion_messages(question: str, answer: str) -> List[dict]:
    return [
        {"role": "system", "content": SUGGESTION_SYSTEM},
        {
            "role": "user",
            "content": f"用户提问：{question}\n客服回答：{answer[:800]}",
        },
    ]


# ---------------- 分层摘要 ----------------
SUMMARY_SYSTEM = """你是一个知识摘要助手。请将下面的一组相关文档片段压缩成 3-5 条要点，供大模型快速理解。
要求：
1. 保留关键事实、数字、条款；
2. 语言精炼，每条不超过 40 字；
3. 只输出要点列表，用"- "开头，不要多余文字。"""


def build_summary_messages(group_title: str, chunks: List[str]) -> List[dict]:
    content = f"主题：{group_title}\n\n片段内容：\n" + "\n".join(chunks)
    return [
        {"role": "system", "content": SUMMARY_SYSTEM},
        {"role": "user", "content": content},
    ]


# ---------------- 规则分步校验 ----------------
VERIFY_SYSTEM = """你是一个质检员。请核验客服回答是否完整覆盖了用户问题所涉及的规则要点（例如退款时限、质保期、办理流程等）。
只输出 JSON，格式：
{"covered": true/false, "missing": ["遗漏的规则要点1", "..."], "correction": "不超过50字的补充说明"}
若已覆盖，missing 与 correction 为空字符串/空数组。不要多余文字。"""


def build_verify_messages(question: str, answer: str, rule_chunks: List[str]) -> List[dict]:
    rules = "\n".join(f"- {c}" for c in rule_chunks[:5])
    return [
        {"role": "system", "content": VERIFY_SYSTEM},
        {
            "role": "user",
            "content": f"用户问题：{question}\n\n客服回答：{answer}\n\n需要覆盖的规则要点：\n{rules}",
        },
    ]
