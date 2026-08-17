"""Pydantic 请求 / 响应模型。"""
from __future__ import annotations

from datetime import datetime
from typing import List, Optional

from pydantic import BaseModel, ConfigDict, Field, field_validator


# ---------- 认证 ----------
class RegisterRequest(BaseModel):
    username: str = Field(..., min_length=2, max_length=32, description="登录名")
    password: str = Field(..., min_length=6, max_length=64)
    nickname: Optional[str] = Field(default="", max_length=32)
    phone: Optional[str] = Field(default="", max_length=32)
    email: Optional[str] = Field(default="", max_length=128)


class LoginRequest(BaseModel):
    username: str = Field(..., description="用户名 / 手机号 / 邮箱")
    password: str = Field(...)


class TokenResponse(BaseModel):
    access_token: str
    token_type: str = "bearer"
    user: "UserOut"


class UserOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    username: str
    nickname: str
    phone: str
    email: str
    role: str
    created_at: datetime


class QuotaOut(BaseModel):
    used: int
    limit: int
    remaining: int


# ---------- 会话 ----------
class SessionCreate(BaseModel):
    title: Optional[str] = Field(default="新会话", max_length=200)


class SessionOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    title: str
    created_at: datetime
    updated_at: datetime
    message_count: int = 0


class SessionDetailOut(BaseModel):
    id: int
    title: str
    created_at: datetime
    messages: List["MessageOut"]


# ---------- 消息 / 反馈 ----------
class MessageOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    role: str
    content: str
    intent: str
    sources: Optional[List] = None
    feedback: str
    feedback_text: str
    created_at: datetime


class FeedbackIn(BaseModel):
    # none 表示取消已有反馈
    feedback: str = Field(..., pattern="^(like|dislike|none)$")
    feedback_text: Optional[str] = Field(default="", max_length=500)


# ---------- 知识库 ----------
class KnowledgeBaseCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=64)
    description: Optional[str] = Field(default="", max_length=500)


class KnowledgeBaseOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    name: str
    description: str
    created_at: datetime
    doc_count: int = 0


class DocumentOut(BaseModel):
    model_config = ConfigDict(from_attributes=True)

    id: int
    kb_id: int
    filename: str
    file_type: str
    file_size: int
    status: str
    chunk_count: int
    error_msg: str
    created_at: datetime


class DocumentUploadResult(BaseModel):
    document: DocumentOut


# ---------- 问答 ----------
class ChatRequest(BaseModel):
    session_id: Optional[int] = None
    question: str = Field(..., max_length=1000)
    kb_ids: Optional[List[int]] = Field(default=None, description="指定知识库，空则自动路由")


# ---------- 管理后台 ----------
class AdminStats(BaseModel):
    total_users: int
    total_sessions: int
    total_messages: int
    today_questions: int
    like_count: int
    dislike_count: int
    like_rate: float
    daily_trend: List[dict]
    intent_distribution: List[dict]
    recent_feedbacks: List[dict]
    recent_sessions: List[dict]


class DailyTrendPoint(BaseModel):
    date: str
    count: int


RegisterRequest.model_rebuild()
SessionDetailOut.model_rebuild()
