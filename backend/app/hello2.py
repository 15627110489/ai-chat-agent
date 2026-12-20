"""临时示例脚本（第二个）。

由 AI Agent 按要求创建的占位文件，可随时删除。
"""

from typing import Iterable


def sum_numbers(numbers: Iterable[float]) -> float:
    """对任意可迭代数字序列求和。"""
    return float(sum(numbers))


def main() -> None:
    data = [1, 2, 3, 4, 5]
    print(f"sum({data}) = {sum_numbers(data)}")


if __name__ == "__main__":
    main()
