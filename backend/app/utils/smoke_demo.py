"""临时示例脚本（smoke demo）。

用途：验证本地 Python 环境可用，可随时删除。
"""

from __future__ import annotations

import sys


def greet(name: str = "ai-chat-agent") -> str:
    """返回一句问候语。"""
    return f"Hello, {name}! Python {sys.version_info.major}.{sys.version_info.minor} is ready."


if __name__ == "__main__":
    target = sys.argv[1] if len(sys.argv) > 1 else "ai-chat-agent"
    print(greet(target))
