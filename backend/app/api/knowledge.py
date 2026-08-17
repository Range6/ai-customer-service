"""知识库接口：多知识库管理、文档上传/列表/删除。"""
from fastapi import APIRouter, Depends, File, HTTPException, UploadFile
from sqlalchemy.ext.asyncio import AsyncSession

from ..database import get_db
from ..models import KnowledgeDocument
from ..schemas import (
    DocumentOut,
    KnowledgeBaseCreate,
    KnowledgeBaseOut,
)
from ..services.knowledge_service import (
    KnowledgeError,
    create_kb,
    delete_document,
    delete_kb,
    list_documents,
    list_kbs,
    upload_document,
)

router = APIRouter(prefix="/api/knowledge", tags=["知识库"])


@router.get("/kbs", response_model=list[KnowledgeBaseOut], summary="知识库列表")
async def kbs_list(db: AsyncSession = Depends(get_db)):
    return await list_kbs(db)


@router.post("/kbs", response_model=KnowledgeBaseOut, summary="创建知识库")
async def kbs_create(payload: KnowledgeBaseCreate, db: AsyncSession = Depends(get_db)):
    try:
        return await create_kb(db, payload.name, payload.description)
    except KnowledgeError as e:
        raise HTTPException(status_code=e.code, detail=e.message)


@router.delete("/kbs/{kb_id}", summary="删除知识库（同步清除向量）")
async def kbs_delete(kb_id: int, db: AsyncSession = Depends(get_db)):
    try:
        await delete_kb(db, kb_id)
    except KnowledgeError as e:
        raise HTTPException(status_code=e.code, detail=e.message)
    return {"detail": "知识库已删除"}


@router.get("/kbs/{kb_id}/documents", response_model=list[DocumentOut], summary="知识库文档列表")
async def documents_list(kb_id: int, db: AsyncSession = Depends(get_db)):
    docs = await list_documents(db, kb_id)
    return [DocumentOut.model_validate(d) for d in docs]


@router.post("/kbs/{kb_id}/documents", response_model=DocumentOut, summary="上传文档（txt/md/pdf）")
async def documents_upload(
    kb_id: int,
    file: UploadFile = File(...),
    db: AsyncSession = Depends(get_db),
):
    content = await file.read()
    if not content:
        raise HTTPException(status_code=400, detail="文件内容为空")
    try:
        doc = await upload_document(db, kb_id, file.filename or "unnamed", content)
    except KnowledgeError as e:
        raise HTTPException(status_code=e.code, detail=e.message)
    return DocumentOut.model_validate(doc)


@router.delete("/documents/{doc_id}", summary="删除文档（同步清除向量）")
async def documents_delete(doc_id: int, db: AsyncSession = Depends(get_db)):
    try:
        await delete_document(db, doc_id)
    except KnowledgeError as e:
        raise HTTPException(status_code=e.code, detail=e.message)
    return {"detail": "文档已删除"}
