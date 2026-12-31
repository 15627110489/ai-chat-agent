"""文本统计工具。

提供简单的文本统计函数（字符数、词数、行数、中文字符数），
可作为对话输入长度提示的轻量辅助工具，不依赖第三方库。
"""

from __future__ import annotations

import re
from dataclasses import asdict, dataclass

_CJK_PATTERN = re.compile(r"[\u4e00-\u9fff\u3400-\u4dbf]")
_WORD_PATTERN = re.compile(r"[A-Za-z0-9_]+")


@dataclass(frozen=True)
class TextStats:
    """文本统计结果。"""

    chars: int
    chars_no_whitespace: int
    words: int
    cjk_chars: int
    lines: int

    def to_dict(self) -> dict[str, int]:
        return asdict(self)


def analyze_text(text: str) -> TextStats:
    """统计给定文本的基本信息。

    Args:
        text: 待统计的文本。

    Returns:
        TextStats 统计结果。
    """
    if not isinstance(text, str):
        raise TypeError("text must be a str")

    return TextStats(
        chars=len(text),
        chars_no_whitespace=len(re.sub(r"\s+", "", text)),
        words=len(_WORD_PATTERN.findall(text)),
        cjk_chars=len(_CJK_PATTERN.findall(text)),
        lines=len(text.splitlines()) if text else 0,
    )


def main() -> None:
    sample = "Hello, 你好！This is a demo text.\nSecond line."
    stats = analyze_text(sample)
    print(f"text: {sample!r}")
    for key, value in stats.to_dict().items():
        print(f"  {key}: {value}")


if __name__ == "__main__":
    main()
