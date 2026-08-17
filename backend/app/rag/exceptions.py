"""AI 链路统一异常类型。"""


class AIProviderError(Exception):
    """LLM / Embedding 服务调用失败（超时、限流、网络错误等）。"""

    def __init__(self, message: str = "AI 服务暂时不可用，请稍后重试"):
        super().__init__(message)
        self.message = message


class EmbeddingError(AIProviderError):
    """向量化服务不可用。"""


class LLMTimeoutError(AIProviderError):
    """LLM 请求超时。"""
