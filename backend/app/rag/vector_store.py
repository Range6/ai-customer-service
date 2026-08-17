"""Qdrant 向量存储封装：collection 管理、写入、检索、按文档/知识库删除。

向量记录 payload 设计：
    {
      "kb_id": 1, "document_id": 3, "doc_name": "常见问题FAQ.md",
      "chunk_index": 2, "text": "...", "priority": "rule"
    }
"""
from __future__ import annotations

from typing import List, Optional

from qdrant_client import AsyncQdrantClient
from qdrant_client.models import (
    Distance,
    PointStruct,
    PayloadSchemaType,
    VectorParams,
)

from ..config import settings
from .exceptions import EmbeddingError

COLLECTION = settings.QDRANT_COLLECTION


class VectorStore:
    def __init__(self) -> None:
        self.client = AsyncQdrantClient(
            host=settings.QDRANT_HOST,
            port=settings.QDRANT_PORT,
        )
        self._collection_ready = False

    async def ensure_collection(self) -> None:
        """确保 collection 存在（按配置的向量维度与 cosine 距离创建）。"""
        if self._collection_ready:
            return
        collections = await self.client.get_collections()
        names = {c.name for c in collections.collections}
        if COLLECTION not in names:
            await self.client.create_collection(
                collection_name=COLLECTION,
                vectors_config=VectorParams(
                    size=settings.EMBEDDING_DIM, distance=Distance.COSINE
                ),
            )
        # 为 payload 字段建索引，便于按文档/知识库过滤删除
        await self.client.create_payload_index(
            collection_name=COLLECTION,
            field_name="document_id",
            field_schema=PayloadSchemaType.INTEGER,
        )
        await self.client.create_payload_index(
            collection_name=COLLECTION,
            field_name="kb_id",
            field_schema=PayloadSchemaType.INTEGER,
        )
        self._collection_ready = True

    async def upsert_document_chunks(
        self,
        kb_id: int,
        document_id: int,
        doc_name: str,
        chunks: List[str],
        vectors: List[List[float]],
        priorities: Optional[List[str]] = None,
    ) -> int:
        """写入单个文档的分块向量，返回写入数量。"""
        await self.ensure_collection()
        if len(chunks) != len(vectors):
            raise EmbeddingError("分块数量与向量数量不一致")
        points = []
        # 使用稳定 ID：基于 document_id 与 chunk_index 构造，避免重复写入
        base_id = document_id * 100000
        for i, (chunk, vec) in enumerate(zip(chunks, vectors)):
            priority = (priorities[i] if priorities else "normal") or "normal"
            points.append(
                PointStruct(
                    id=base_id + i,
                    vector=vec,
                    payload={
                        "kb_id": kb_id,
                        "document_id": document_id,
                        "doc_name": doc_name,
                        "chunk_index": i,
                        "text": chunk,
                        "priority": priority,
                    },
                )
            )
        await self.client.upsert(collection_name=COLLECTION, points=points)
        return len(points)

    async def search(
        self,
        query_vector: List[float],
        top_k: int = 8,
        kb_ids: Optional[List[int]] = None,
        min_score: Optional[float] = None,
    ) -> List[dict]:
        """向量检索，可按知识库集合过滤（qdrant-client 1.16 使用 query_points）。"""
        await self.ensure_collection()
        filter_query = None
        if kb_ids:
            from qdrant_client.models import FieldCondition, Filter, MatchAny

            filter_query = Filter(
                must=[
                    FieldCondition(
                        key="kb_id",
                        match=MatchAny(any=[int(k) for k in kb_ids]),
                    )
                ]
            )
        hits = await self.client.query_points(
            collection_name=COLLECTION,
            query=query_vector,
            limit=top_k,
            query_filter=filter_query,
            score_threshold=min_score,
        )
        results = []
        for hit in hits.points:
            payload = hit.payload or {}
            results.append(
                {
                    "document_id": payload.get("document_id"),
                    "kb_id": payload.get("kb_id"),
                    "doc_name": payload.get("doc_name", ""),
                    "chunk_index": payload.get("chunk_index", 0),
                    "text": payload.get("text", ""),
                    "priority": payload.get("priority", "normal"),
                    "score": float(hit.score),
                }
            )
        return results

    async def delete_by_document(self, document_id: int) -> None:
        """删除某文档的全部向量（文档删除时同步调用）。"""
        try:
            await self.ensure_collection()
        except Exception:
            return  # Qdrant 不可用时删除动作不阻塞数据库操作
        from qdrant_client.models import FieldCondition, Filter, MatchValue

        await self.client.delete(
            collection_name=COLLECTION,
            points_selector=Filter(
                must=[
                    FieldCondition(
                        key="document_id", match=MatchValue(value=document_id)
                    )
                ]
            ),
        )

    async def delete_by_kb(self, kb_id: int) -> None:
        """删除某知识库的全部向量。"""
        try:
            await self.ensure_collection()
        except Exception:
            return
        from qdrant_client.models import FieldCondition, Filter, MatchValue

        await self.client.delete(
            collection_name=COLLECTION,
            points_selector=Filter(
                must=[FieldCondition(key="kb_id", match=MatchValue(value=kb_id))]
            ),
        )

    async def count(self) -> int:
        try:
            info = await self.client.count(collection_name=COLLECTION, exact=True)
            return info.count
        except Exception:
            return 0


vector_store = VectorStore()
