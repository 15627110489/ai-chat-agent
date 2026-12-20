"""临时示例脚本。

由 AI Agent 按要求创建的占位文件，可随时删除。
"""


def greet(name: str = "world") -> str:
    """返回一句问候语。"""
    return f"Hello, {name}!"


if __name__ == "__main__":
    print(greet())
