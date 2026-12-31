"""对话导出工具。

把对话消息列表转换为 Markdown 文本，便于导出/归档聊天记录。
纯标准库实现，不依赖第三方库。
"""

from __future__ import annotations

from dataclasses import dataclass
from datetime import datetime, timezone

_ROLE_LABELS = {
    "system": "System",
    "user": "User",
    "assistant": "Assistant",
    "tool": "Tool",
}


@dataclass(frozen=True)
class Message:
    """一条对话消息。"""

    role: str
    content: str
    created_at: datetime | None = None

    def label(self) -> str:
        return _ROLE_LABELS.get(self.role, self.role.capitalize() or "Message")


def _format_time(value: datetime | None) -> str:
    if value is None:
        return ""
    if value.tzinfo is None:
        value = value.replace(tzinfo=timezone.utc)
    return value.astimezone(timezone.utc).strftime("%Y-%m-%d %H:%M:%S UTC")


def messages_to_markdown(
    messages: list[Message],
    *,
    title: str = "Conversation",
    include_timestamps: bool = True,
) -> str:
    """把消息列表渲染为 Markdown。

    Args:
        messages: 对话消息列表。
        title: 文档一级标题。
        include_timestamps: 是否在每条消息标题后附上时间。

    Returns:
        Markdown 字符串。
    """
    lines: list[str] = [f"# {title}", ""]

    for index, message in enumerate(messages, start=1):
        heading = f"## {index}. {message.label()}"
        if include_timestamps:
            stamp = _format_time(message.created_at)
            if stamp:
                heading += f" ({stamp})"
        lines.append(heading)
        lines.append("")
        lines.append(message.content.strip() or "_（空消息）_")
        lines.append("")

    return "\n".join(lines).rstrip() + "\n"


def main() -> None:
    now = datetime.now(timezone.utc)
    sample = [
        Message(role="user", content="你好，帮我总结一下这段文本。", created_at=now),
        Message(role="assistant", content="好的，请把文本发给我。", created_at=now),
    ]
    print(messages_to_markdown(sample, title="示例对话"))


if __name__ == "__main__":
    main()
