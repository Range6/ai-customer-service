"""数据初始化脚本：预置知识库文档向量化 + 演示账号。

用法（在 backend/ 目录下）:
    python -m scripts.seed_data
或:
    python scripts/seed_data.py
"""
import asyncio
import os
import sys

# 允许直接运行（python scripts/seed_data.py）
sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))


async def main() -> None:
    from app.services.seed_service import seed_if_empty

    print("开始初始化种子数据…")
    await seed_if_empty()
    print("种子数据初始化完成。")


if __name__ == "__main__":
    asyncio.run(main())
