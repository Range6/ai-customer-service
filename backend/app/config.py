"""全局配置：从环境变量 / .env 读取，全部可覆盖。"""
from functools import lru_cache
from typing import List

from pydantic_settings import BaseSettings, SettingsConfigDict


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=".env", env_file_encoding="utf-8", extra="ignore")

    # 应用
    APP_NAME: str = "AI智能客服系统"
    APP_ENV: str = "development"
    APP_DEBUG: bool = True
    APP_PORT: int = 8000
    JWT_SECRET: str = "please-change-me-to-a-long-random-string"
    JWT_ALGORITHM: str = "HS256"
    JWT_EXPIRE_MINUTES: int = 1440

    # MySQL
    DB_HOST: str = "127.0.0.1"
    DB_PORT: int = 3306
    DB_USER: str = "ai"
    DB_PASSWORD: str = "123456"
    DB_NAME: str = "ai_customer_service"
    DB_POOL_SIZE: int = 10
    DB_MAX_OVERFLOW: int = 20

    # Qdrant
    QDRANT_HOST: str = "127.0.0.1"
    QDRANT_PORT: int = 6333
    QDRANT_COLLECTION: str = "knowledge_chunks"

    # Embedding (TEI, OpenAI 兼容接口)
    EMBEDDING_BASE_URL: str = "http://127.0.0.1:8081"
    EMBEDDING_MODEL: str = "bge-large-zh-v1.5"
    EMBEDDING_DIM: int = 1024

    # LLM (OpenAI 兼容 API)
    OPENAI_BASE_URL: str = "https://api.deepseek.com"
    OPENAI_API_KEY: str = ""
    OPENAI_CHAT_MODEL: str = "deepseek-v4-flash"
    # Embedding 回退 API（TEI 不可用时使用；可配置任意 OpenAI 兼容的 embedding 服务，
    # 地址 / Key / 模型填自己的 API 即可；EMBEDDING_API_KEY 缺省时复用对话模型的 Key）
    EMBEDDING_API_BASE_URL: str = ""
    EMBEDDING_API_KEY: str = ""
    OPENAI_EMBEDDING_MODEL: str = "text-embedding-v4"

    # 业务规则
    DAILY_QUOTA: int = 100          # 每用户每日提问上限
    MAX_QUESTION_LEN: int = 500     # 单次提问最大字数
    HISTORY_TURNS: int = 10         # 多轮对话携带的历史轮数
    RETRIEVE_TOP_K: int = 50        # 向量检索 Top-K
    TOP_CONTEXT: int = 5            # 高相关片段数（原文进 Prompt）
    SIMILARITY_THRESHOLD: float = 0.55  # 相似度阈值，低于视为未命中
    TOKEN_BUDGET: int = 3000        # 上下文 token 预算
    LLM_TIMEOUT: int = 60           # LLM 请求超时（秒）
    LLM_MAX_RETRIES: int = 2        # LLM 重试次数
    CONTEXT_SUMMARY_TOPICS: int = 4 # 分层摘要分组数上限

    # 加分项开关
    INTENT_ENABLED: bool = True         # 意图识别
    CONTEXT_SUMMARY_ENABLED: bool = True  # 分层摘要（大规模上下文保障）
    VERIFY_RULES: bool = True           # 回答后规则分步校验
    FALLBACK_TEXT: str = "抱歉，我暂时没有在知识库中找到与您问题相关的信息。您可以换个问法，或联系人工客服获取进一步帮助（工作时间：周一至周五 9:00-18:00）。"

    # 管理后台
    ADMIN_DEFAULT_PASSWORD: str = "admin123"

    # CORS
    CORS_ORIGINS: str = "http://localhost:5173,http://127.0.0.1:5173"

    # 预置数据
    SEED_DOC_DIR: str = "data/knowledge"
    SEED_KB_NAME: str = "星辰科技官方知识库"
    SEED_KB_DESCRIPTION: str = "预置示例知识库：公司产品介绍、常见问题FAQ、退换货政策"

    @property
    def cors_origins_list(self) -> List[str]:
        return [o.strip() for o in self.CORS_ORIGINS.split(",") if o.strip()]

    @property
    def database_url(self) -> str:
        return (
            f"mysql+aiomysql://{self.DB_USER}:{self.DB_PASSWORD}"
            f"@{self.DB_HOST}:{self.DB_PORT}/{self.DB_NAME}?charset=utf8mb4"
        )


@lru_cache
def get_settings() -> Settings:
    return Settings()


settings = get_settings()
