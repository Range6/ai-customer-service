"""知识库业务逻辑：知识库 CRUD、文档上传/解析/向量化/删除、启动种子。"""
from __future__ import annotations

import asyncio
import os
from pathlib import Path
from typing import List

from sqlalchemy import func, select
from sqlalchemy.ext.asyncio import AsyncSession

from ..config import settings
from ..database import AsyncSessionLocal
from ..models import KnowledgeBase, KnowledgeDocument
from ..rag.chunker import chunk_text, extract_priority
from ..rag.exceptions import AIProviderError, EmbeddingError
from ..rag.llm import llm_client
from ..rag.vector_store import vector_store
from ..schemas import KnowledgeBaseOut

ALLOWED_EXTENSIONS = {".txt", ".md", ".markdown", ".pdf"}
MAX_FILE_SIZE = 20 * 1024 * 1024  # 20MB


class KnowledgeError(Exception):
    def __init__(self, message: str, code: int = 400):
        super().__init__(message)
        self.message = message
        self.code = code


# ---------------- 知识库 CRUD ----------------
async def create_kb(db: AsyncSession, name: str, description: str = "") -> KnowledgeBase:
    exists = await db.scalar(select(KnowledgeBase).where(KnowledgeBase.name == name))
    if exists:
        raise KnowledgeError("知识库名称已存在")
    kb = KnowledgeBase(name=name.strip(), description=description.strip())
    db.add(kb)
    await db.commit()
    await db.refresh(kb)
    return kb


async def list_kbs(db: AsyncSession) -> List[KnowledgeBaseOut]:
    result = await db.execute(
        select(KnowledgeBase, func.count(KnowledgeDocument.id))
        .outerjoin(KnowledgeDocument, KnowledgeDocument.kb_id == KnowledgeBase.id)
        .group_by(KnowledgeBase.id)
        .order_by(KnowledgeBase.id.asc())
    )
    rows = result.all()
    outs = []
    for kb, doc_count in rows:
        out = KnowledgeBaseOut.model_validate(kb)
        out.doc_count = doc_count or 0
        outs.append(out)
    return outs


async def delete_kb(db: AsyncSession, kb_id: int) -> None:
    kb = await db.get(KnowledgeBase, kb_id)
    if not kb:
        raise KnowledgeError("知识库不存在", 404)
    doc_ids = (
        await db.execute(select(KnowledgeDocument.id).where(KnowledgeDocument.kb_id == kb_id))
    ).scalars().all()
    await vector_store.delete_by_kb(kb_id)
    for doc_id in doc_ids:
        await vector_store.delete_by_document(doc_id)
    await db.delete(kb)
    await db.commit()


# ---------------- 文档上传 / 处理 ----------------
async def create_document(
    db: AsyncSession, kb_id: int, filename: str, content: bytes
) -> KnowledgeDocument:
    ext = Path(filename).suffix.lower()
    if ext not in ALLOWED_EXTENSIONS:
        raise KnowledgeError(f"仅支持 {sorted(ALLOWED_EXTENSIONS)} 格式")
    if len(content) > MAX_FILE_SIZE:
        raise KnowledgeError("文件不能超过 20MB")
    if not (await db.get(KnowledgeBase, kb_id)):
        raise KnowledgeError("知识库不存在", 404)

    doc = KnowledgeDocument(
        kb_id=kb_id,
        filename=filename[:255],
        file_type=ext.lstrip("."),
        file_size=len(content),
        status="processing",
    )
    db.add(doc)
    await db.commit()
    await db.refresh(doc)
    return doc


async def process_document(db: AsyncSession, doc_id: int) -> KnowledgeDocument:
    """同步处理单个文档：解析 → 分块 → 嵌入 → 写入 Qdrant → 更新状态。"""
    doc = await db.get(KnowledgeDocument, doc_id)
    if not doc:
        raise KnowledgeError("文档不存在", 404)
    try:
        # 需要原始内容：对 seed 场景从磁盘读取，上传场景从内存路径（见 upload_document）
        content = _read_stored_content(doc)
        text = parse_document_text(content, doc.file_type)
        if not text.strip():
            raise KnowledgeError("文档内容为空，无法向量化")

        chunks = chunk_text(text)
        if not chunks:
            raise KnowledgeError("文档分块结果为空")

        priorities = [extract_priority(c) for c in chunks]
        vectors = await llm_client.embed(chunks)
        count = await vector_store.upsert_document_chunks(
            kb_id=doc.kb_id,
            document_id=doc.id,
            doc_name=doc.filename,
            chunks=chunks,
            vectors=vectors,
            priorities=priorities,
        )
        doc.status = "ready"
        doc.chunk_count = count
        doc.error_msg = ""
    except (AIProviderError, EmbeddingError) as e:
        doc.status = "failed"
        doc.error_msg = str(e)[:500]
    except Exception as e:  # 兜底：任何异常都标记失败，保证状态机完整
        doc.status = "failed"
        doc.error_msg = f"处理失败：{e}"[:500]
    finally:
        await db.commit()
        await db.refresh(doc)
    return doc


def _read_stored_content(doc: KnowledgeDocument) -> bytes:
    """读取文档原始内容。

    上传的文档临时保存到内存缓存；seed 文档直接读磁盘。实现上统一从
    data/uploads/{doc_id}.{ext} 读取（上传时落盘），便于后续扩展与排查。
    """
    path = _upload_path(doc.id, doc.file_type)
    if path.exists():
        return path.read_bytes()
    # 兜底：如果文件未落盘（异常情况），抛出
    raise KnowledgeError("文档原始文件缺失，请重新上传", 500)


def _upload_path(doc_id: int, ext: str) -> Path:
    return Path("data/uploads") / f"{doc_id}.{ext}"


def parse_document_text(content: bytes, file_type: str) -> str:
    """按类型解析文档文本。"""
    if file_type == "pdf":
        return _parse_pdf(content)
    # txt / md / markdown
    try:
        return content.decode("utf-8")
    except UnicodeDecodeError:
        return content.decode("gbk", errors="ignore")


def _parse_pdf(content: bytes) -> str:
    try:
        import fitz  # PyMuPDF
    except ImportError as e:
        raise KnowledgeError("未安装 PyMuPDF，无法解析 PDF 文档") from e
    pages: List[str] = []
    with fitz.open(stream=content, filetype="pdf") as pdf:
        for page in pdf:
            pages.append(page.get_text())
    return "\n".join(pages)


# ---------------- 异步任务调度 ----------------
async def _process_document_task(doc_id: int) -> None:
    """后台任务：使用独立会话处理文档，避免与请求会话生命周期耦合。"""
    async with AsyncSessionLocal() as db:
        try:
            await process_document(db, doc_id)
        except Exception as e:
            print(f"[knowledge] 后台处理文档 {doc_id} 失败: {e}")


def schedule_document_processing(doc_id: int) -> None:
    asyncio.create_task(_process_document_task(doc_id))


async def upload_document(
    db: AsyncSession, kb_id: int, filename: str, content: bytes
) -> KnowledgeDocument:
    doc = await create_document(db, kb_id, filename, content)
    # 落盘原始内容，供后台处理与追溯
    path = _upload_path(doc.id, doc.file_type)
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_bytes(content)
    schedule_document_processing(doc.id)
    return doc


async def delete_document(db: AsyncSession, doc_id: int) -> None:
    doc = await db.get(KnowledgeDocument, doc_id)
    if not doc:
        raise KnowledgeError("文档不存在", 404)
    await vector_store.delete_by_document(doc_id)
    path = _upload_path(doc.id, doc.file_type)
    if path.exists():
        path.unlink()
    await db.delete(doc)
    await db.commit()


async def list_documents(db: AsyncSession, kb_id: int) -> List[KnowledgeDocument]:
    result = await db.execute(
        select(KnowledgeDocument)
        .where(KnowledgeDocument.kb_id == kb_id)
        .order_by(KnowledgeDocument.created_at.desc())
    )
    return list(result.scalars().all())


async def seed_knowledge_if_empty() -> None:
    """启动时若没有知识库，则创建默认知识库并向量化预置示例文档。"""
    db: AsyncSession = AsyncSessionLocal()
    try:
        exists = await db.scalar(select(func.count(KnowledgeBase.id)))
        if exists:
            return
        kb = await create_kb(db, settings.SEED_KB_NAME, settings.SEED_KB_DESCRIPTION)
        doc_dir = Path(settings.SEED_DOC_DIR)
        if not doc_dir.exists():
            print(f"[seed] 预置文档目录不存在: {doc_dir}")
            return
        for path in sorted(doc_dir.iterdir()):
            if path.suffix.lower() in ALLOWED_EXTENSIONS:
                content = path.read_bytes()
                doc = await create_document(db, kb.id, path.name, content)
                # 落盘原始内容，供 process_document 读取（与上传流程一致）
                up = _upload_path(doc.id, doc.file_type)
                up.parent.mkdir(parents=True, exist_ok=True)
                up.write_bytes(content)
                print(f"[seed] 开始向量化预置文档: {path.name}")
                await process_document(db, doc.id)
                print(f"[seed] 完成: {path.name} -> {doc.status} ({doc.chunk_count} 块)")
    finally:
        await db.close()


def ensure_upload_dir() -> None:
    os.makedirs("data/uploads", exist_ok=True)
