"""LLM / Embedding 客户端封装（OpenAI 兼容接口，支持超时与重试）。"""
from __future__ import annotations

import asyncio
import json
from typing import AsyncIterator, List

import httpx
from openai import AsyncOpenAI, APIError, APITimeoutError, RateLimitError

from ..config import settings
from .exceptions import AIProviderError, EmbeddingError, LLMTimeoutError

SYSTEM_PROMPT = "你是一个严谨的企业智能客服助手。请基于给定的知识内容回答，不要编造。"


def _estimate_tokens(text: str) -> int:
    """粗略估计 token 数：中英文混合场景按字符数/1.5 估算。"""
    return max(1, int(len(text) / 1.5))


class LLMClient:
    """统一的 LLM + Embedding 客户端。"""

    def __init__(self) -> None:
        self.chat_client = AsyncOpenAI(
            base_url=settings.OPENAI_BASE_URL,
            api_key=settings.OPENAI_API_KEY or "not-required",
            timeout=settings.LLM_TIMEOUT,
            max_retries=settings.LLM_MAX_RETRIES,
        )
        # Embedding 回退：TEI 不可用时走自己的 API（任意 OpenAI 兼容 embedding 服务）
        # 地址 / Key / 模型在 EMBEDDING_API_BASE_URL / EMBEDDING_API_KEY / OPENAI_EMBEDDING_MODEL 配置
        self.embed_api_client = AsyncOpenAI(
            base_url=settings.EMBEDDING_API_BASE_URL or "https://api.openai.com/v1",
            api_key=settings.EMBEDDING_API_KEY or settings.OPENAI_API_KEY or "not-required",
            timeout=settings.LLM_TIMEOUT,
            max_retries=settings.LLM_MAX_RETRIES,
        )
        # TEI 提供 OpenAI 兼容的 /embeddings 接口
        self.embed_http = httpx.AsyncClient(
            base_url=settings.EMBEDDING_BASE_URL,
            timeout=60.0,
        )

    # ---------------- Chat ----------------
    async def chat(
        self,
        messages: List[dict],
        temperature: float = 0.3,
        max_tokens: int = 1024,
    ) -> str:
        """非流式调用，返回完整文本。"""
        try:
            resp = await self.chat_client.chat.completions.create(
                model=settings.OPENAI_CHAT_MODEL,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
            )
            return resp.choices[0].message.content or ""
        except APITimeoutError as e:
            raise LLMTimeoutError("AI 服务响应超时，请稍后重试") from e
        except RateLimitError as e:
            raise AIProviderError("AI 服务限流，请稍后重试") from e
        except APIError as e:
            raise AIProviderError(f"AI 服务调用失败：{e}") from e
        except Exception as e:
            raise AIProviderError(f"AI 服务调用异常：{e}") from e

    async def chat_stream(
        self,
        messages: List[dict],
        temperature: float = 0.3,
        max_tokens: int = 2048,
    ) -> AsyncIterator[str]:
        """流式调用，逐段产出增量文本。"""
        try:
            stream = await self.chat_client.chat.completions.create(
                model=settings.OPENAI_CHAT_MODEL,
                messages=messages,
                temperature=temperature,
                max_tokens=max_tokens,
                stream=True,
            )
            async for chunk in stream:
                if not chunk.choices:
                    continue
                delta = chunk.choices[0].delta
                if delta and delta.content:
                    yield delta.content
        except APITimeoutError as e:
            raise LLMTimeoutError("AI 服务响应超时，请稍后重试") from e
        except RateLimitError as e:
            raise AIProviderError("AI 服务限流，请稍后重试") from e
        except APIError as e:
            raise AIProviderError(f"AI 服务调用失败：{e}") from e
        except Exception as e:
            raise AIProviderError(f"AI 服务调用异常：{e}") from e

    # ---------------- Embedding ----------------
    async def embed(self, texts: List[str]) -> List[List[float]]:
        """批量向量化。优先 TEI（本地 bge-large-zh-v1.5），失败可回退 API embedding。"""
        if not texts:
            return []
        try:
            return await self._embed_via_tei(texts)
        except EmbeddingError:
            return await self._embed_via_api(texts)

    async def _embed_via_tei(self, texts: List[str]) -> List[List[float]]:
        payload = {"input": texts, "model": settings.EMBEDDING_MODEL}
        try:
            resp = await self.embed_http.post("/embeddings", json=payload)
            resp.raise_for_status()
            data = resp.json()
            embeddings = sorted(data.get("data", []), key=lambda x: x.get("index", 0))
            vectors = [item["embedding"] for item in embeddings]
            if len(vectors) != len(texts):
                raise EmbeddingError("Embedding 返回数量与输入不一致")
            return vectors
        except httpx.HTTPError as e:
            raise EmbeddingError(
                f"向量化服务不可用（{settings.EMBEDDING_BASE_URL}），请确认 TEI 容器已启动。详情：{e}"
            ) from e
        except (KeyError, ValueError) as e:
            raise EmbeddingError(f"向量化服务返回格式异常：{e}") from e

    async def _embed_via_api(self, texts: List[str]) -> List[List[float]]:
        """回退到 OpenAI 兼容 API 的 embedding 接口（使用配置的 EMBEDDING_API_BASE_URL / OPENAI_EMBEDDING_MODEL）。"""
        if not settings.EMBEDDING_API_BASE_URL:
            raise EmbeddingError(
                "未配置 Embedding 回退 API：请在 .env 中设置 EMBEDDING_API_BASE_URL / EMBEDDING_API_KEY"
            )
        try:
            resp = await self.embed_api_client.embeddings.create(
                model=settings.OPENAI_EMBEDDING_MODEL,
                input=texts,
            )
            vectors = [item.embedding for item in resp.data]
            if len(vectors) != len(texts):
                raise EmbeddingError("API Embedding 返回数量与输入不一致")
            return vectors
        except Exception as e:
            raise EmbeddingError(f"API Embedding 调用失败：{e}") from e

    async def aclose(self) -> None:
        await self.embed_http.aclose()


# 全局单例
llm_client = LLMClient()
