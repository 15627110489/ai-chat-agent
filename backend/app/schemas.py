"""Pydantic v2 request/response schemas for V1 + M1-M4 and secret masking helpers."""

from __future__ import annotations

import json
from typing import Any, Literal

from pydantic import BaseModel, Field, field_validator

ProviderType = Literal[
    "openai",
    "anthropic",
    "gemini",
    "ollama",
    "openai_compatible",
    "codex_sdk",
]
MessageRole = Literal["user", "assistant", "system"]
PluginType = Literal["openapi", "mcp_stdio", "mcp_sse", "local_python"]


def mask_api_key(api_key: str | None) -> str:
    """Mask API key for safe client display while preserving env:VAR references."""
    if not api_key:
        return ""
    stripped = api_key.strip()
    if not stripped:
        return ""
    if stripped.startswith("env:"):
        return stripped
    if len(stripped) > 8:
        return f"{stripped[:3]}****{stripped[-4:]}"
    return "****"


def _validate_base_url(value: str | None) -> str:
    if value is None:
        return ""
    cleaned = value.strip()
    if not cleaned:
        return ""
    if not (cleaned.startswith("http://") or cleaned.startswith("https://")):
        raise ValueError("base_url must start with http:// or https://")
    return cleaned.rstrip("/")


def _clean_string_list(items: list[str]) -> list[str]:
    seen: set[str] = set()
    result: list[str] = []
    for item in items:
        trimmed = item.strip()
        if trimmed and trimmed not in seen:
            seen.add(trimmed)
            result.append(trimmed)
    return result


def _parse_json(raw: Any, default: Any) -> Any:
    if raw is None:
        return default
    if not isinstance(raw, str):
        return raw
    try:
        return json.loads(raw)
    except json.JSONDecodeError:
        return default


# -------------------- Provider Schemas --------------------


class ProviderCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    provider_type: ProviderType
    base_url: str = ""
    api_key: str = ""
    models: list[str] = Field(default_factory=list)
    supports_tools: bool = True
    is_enabled: bool = True

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("name must not be empty")
        return cleaned

    @field_validator("base_url")
    @classmethod
    def validate_base_url(cls, v: str) -> str:
        return _validate_base_url(v)

    @field_validator("models")
    @classmethod
    def validate_models(cls, v: list[str]) -> list[str]:
        return _clean_string_list(v)


class ProviderUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    provider_type: ProviderType | None = None
    base_url: str | None = None
    api_key: str | None = None
    models: list[str] | None = None
    supports_tools: bool | None = None
    is_enabled: bool | None = None

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("name must not be empty")
        return cleaned

    @field_validator("base_url")
    @classmethod
    def validate_base_url(cls, v: str | None) -> str | None:
        if v is None:
            return None
        return _validate_base_url(v)

    @field_validator("models")
    @classmethod
    def validate_models(cls, v: list[str] | None) -> list[str] | None:
        if v is None:
            return None
        return _clean_string_list(v)


class ProviderResponse(BaseModel):
    id: str
    name: str
    provider_type: ProviderType
    base_url: str
    api_key: str
    has_api_key: bool
    models: list[str]
    supports_tools: bool
    is_enabled: bool
    created_at: str
    updated_at: str

    @classmethod
    def from_row(cls, row: dict[str, Any]) -> ProviderResponse:
        raw_key = row.get("api_key") or ""
        return cls(
            id=row["id"],
            name=row["name"],
            provider_type=row["provider_type"],
            base_url=row.get("base_url") or "",
            api_key=mask_api_key(raw_key),
            has_api_key=bool(raw_key.strip()),
            models=_parse_json(row.get("models_json"), []),
            supports_tools=bool(row["supports_tools"]),
            is_enabled=bool(row["is_enabled"]),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )


class ProviderTestRequest(BaseModel):
    model: str | None = None


class ProviderTestResponse(BaseModel):
    ok: bool
    latency_ms: int
    model: str
    error: str | None = None


class ProviderFetchModelsResponse(BaseModel):
    models: list[str]


class CodexStatusResponse(BaseModel):
    available: bool
    binary_path: str = ""
    version: str = ""
    authenticated: bool = False
    account_type: str = "none"
    plan_type: str = ""
    models: list[str] = Field(default_factory=list)
    error: str | None = None


# -------------------- Project Schemas (M1 & M3) --------------------


class ProjectCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: str = Field(default="", max_length=500)
    system_prompt: str = ""
    workspace_path: str = ""
    color: str = "default"

    @field_validator("name")
    @classmethod
    def validate_name(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("name must not be empty")
        return cleaned


class ProjectUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=500)
    system_prompt: str | None = None
    workspace_path: str | None = None
    color: str | None = None


class ProjectResponse(BaseModel):
    id: str
    name: str
    description: str
    system_prompt: str
    workspace_path: str = ""
    color: str = "default"
    created_at: str
    updated_at: str


# -------------------- Preset / Custom GPT Schemas (M1 & M3) --------------------


class PresetCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    description: str = Field(default="", max_length=500)
    system_prompt: str = Field(..., min_length=1)
    default_temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    provider_id: str | None = None
    model: str | None = None
    starter_prompts: list[str] = Field(default_factory=list)
    enabled_tools: list[str] = Field(default_factory=list)

    @field_validator("name", "system_prompt")
    @classmethod
    def validate_non_empty(cls, v: str) -> str:
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("field must not be empty")
        return cleaned


class PresetUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=500)
    system_prompt: str | None = Field(default=None, min_length=1)
    default_temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    provider_id: str | None = None
    model: str | None = None
    starter_prompts: list[str] | None = None
    enabled_tools: list[str] | None = None

    @field_validator("name", "system_prompt")
    @classmethod
    def validate_optional_non_empty(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("field must not be empty")
        return cleaned


class PresetResponse(BaseModel):
    id: str
    name: str
    description: str
    system_prompt: str
    default_temperature: float
    provider_id: str | None = None
    model: str | None = None
    starter_prompts: list[str] = Field(default_factory=list)
    enabled_tools: list[str] = Field(default_factory=list)
    created_at: str
    updated_at: str

    @classmethod
    def from_row(cls, row: dict[str, Any]) -> PresetResponse:
        return cls(
            id=row["id"],
            name=row["name"],
            description=row.get("description") or "",
            system_prompt=row["system_prompt"],
            default_temperature=float(row["default_temperature"]),
            provider_id=row.get("provider_id"),
            model=row.get("model"),
            starter_prompts=_parse_json(row.get("starter_prompts_json"), []),
            enabled_tools=_parse_json(row.get("enabled_tools_json"), []),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )


# -------------------- Attachment Schemas (M1 & M3) --------------------


class AttachmentResponse(BaseModel):
    id: str
    session_id: str | None = None
    project_id: str | None = None
    preset_id: str | None = None
    filename: str
    mime_type: str
    size_bytes: int
    url: str
    extracted_text: str = ""
    is_image: bool = False
    created_at: str

    @classmethod
    def from_row(cls, row: dict[str, Any]) -> AttachmentResponse:
        return cls(
            id=row["id"],
            session_id=row.get("session_id"),
            project_id=row.get("project_id"),
            preset_id=row.get("preset_id"),
            filename=row["filename"],
            mime_type=row["mime_type"],
            size_bytes=int(row.get("size_bytes") or 0),
            url=f"/api/attachments/{row['id']}/file",
            extracted_text=row.get("extracted_text") or "",
            is_image=bool(row.get("is_image")),
            created_at=row["created_at"],
        )


# -------------------- Session & Chat Schemas --------------------


class SessionCreate(BaseModel):
    title: str = Field(default="新对话", min_length=1, max_length=200)
    provider_id: str | None = None
    model: str | None = None
    system_prompt: str = ""
    temperature: float = Field(default=0.7, ge=0.0, le=2.0)
    project_id: str | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str) -> str:
        cleaned = v.strip()
        return cleaned or "新对话"


class SessionUpdate(BaseModel):
    title: str | None = Field(default=None, min_length=1, max_length=200)
    provider_id: str | None = None
    model: str | None = None
    system_prompt: str | None = None
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    project_id: str | None = None
    is_pinned: bool | None = None
    is_archived: bool | None = None
    active_leaf_id: str | None = None

    @field_validator("title")
    @classmethod
    def validate_title(cls, v: str | None) -> str | None:
        if v is None:
            return None
        cleaned = v.strip()
        if not cleaned:
            raise ValueError("title must not be empty")
        return cleaned


class MessageResponse(BaseModel):
    id: str
    session_id: str
    parent_id: str | None = None
    role: MessageRole
    content: str
    reasoning_content: str | None = None
    provider_id: str | None = None
    model: str | None = None
    attachments: list[dict[str, Any]] = Field(default_factory=list)
    tool_calls: list[dict[str, Any]] = Field(default_factory=list)
    usage: dict[str, Any] = Field(default_factory=dict)
    created_at: str

    @classmethod
    def from_row(cls, row: dict[str, Any]) -> MessageResponse:
        return cls(
            id=row["id"],
            session_id=row["session_id"],
            parent_id=row.get("parent_id"),
            role=row["role"],
            content=row["content"],
            reasoning_content=row.get("reasoning_content"),
            provider_id=row.get("provider_id"),
            model=row.get("model"),
            attachments=_parse_json(row.get("attachments_json"), []),
            tool_calls=_parse_json(row.get("tool_calls_json"), []),
            usage=_parse_json(row.get("usage_json"), {}),
            created_at=row["created_at"],
        )


class SessionSummary(BaseModel):
    id: str
    title: str
    provider_id: str | None = None
    model: str | None = None
    system_prompt: str
    temperature: float
    project_id: str | None = None
    is_pinned: bool = False
    is_archived: bool = False
    active_leaf_id: str | None = None
    compacted_summary: str = ""
    goals: list[dict[str, Any]] = Field(default_factory=list)
    codex_thread_id: str | None = None
    message_count: int = 0
    created_at: str
    updated_at: str

    @classmethod
    def from_row(cls, row: dict[str, Any]) -> SessionSummary:
        return cls(
            id=row["id"],
            title=row["title"],
            provider_id=row.get("provider_id"),
            model=row.get("model"),
            system_prompt=row.get("system_prompt") or "",
            temperature=float(row["temperature"]),
            project_id=row.get("project_id"),
            is_pinned=bool(row.get("is_pinned", 0)),
            is_archived=bool(row.get("is_archived", 0)),
            active_leaf_id=row.get("active_leaf_id"),
            compacted_summary=row.get("compacted_summary") or "",
            goals=_parse_json(row.get("goals_json"), []),
            codex_thread_id=row.get("codex_thread_id"),
            message_count=int(row.get("message_count") or 0),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )


class SessionDetail(SessionSummary):
    messages: list[MessageResponse] = Field(default_factory=list)


class ChatRequest(BaseModel):
    content: str | None = None
    provider_id: str | None = None
    model: str | None = None
    temperature: float | None = Field(default=None, ge=0.0, le=2.0)
    truncate_from_message_id: str | None = None
    parent_message_id: str | None = None
    branch_mode: bool = False
    attachment_ids: list[str] = Field(default_factory=list)
    enabled_tools: list[str] = Field(default_factory=list)
    preset_id: str | None = None
    is_temporary: bool = False
    approval_mode: Literal["ask", "auto", "read_only"] = "ask"
    reasoning_effort: Literal["low", "medium", "high"] | None = None
    study_mode: bool = False
    canvas_mode: bool = False
    think_longer: bool = False


class ToolConfirmRequest(BaseModel):
    approved: bool


# -------------------- Memory Schemas (M3) --------------------


class MemoryCreate(BaseModel):
    content: str = Field(..., min_length=1, max_length=1000)
    category: str = Field(default="general", max_length=50)
    project_id: str | None = None
    source_session_id: str | None = None
    is_enabled: bool = True


class MemoryUpdate(BaseModel):
    content: str | None = Field(default=None, min_length=1, max_length=1000)
    category: str | None = Field(default=None, max_length=50)
    project_id: str | None = None
    is_enabled: bool | None = None


class MemoryResponse(BaseModel):
    id: str
    content: str
    category: str
    project_id: str | None = None
    source_session_id: str | None = None
    is_enabled: bool
    created_at: str
    updated_at: str

    @classmethod
    def from_row(cls, row: dict[str, Any]) -> MemoryResponse:
        return cls(
            id=row["id"],
            content=row["content"],
            category=row.get("category") or "general",
            project_id=row.get("project_id"),
            source_session_id=row.get("source_session_id"),
            is_enabled=bool(row.get("is_enabled", 1)),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )


# -------------------- Plugin Schemas (M4) --------------------


class PluginCreate(BaseModel):
    name: str = Field(..., min_length=1, max_length=100)
    plugin_type: PluginType
    description: str = Field(default="", max_length=500)
    config: dict[str, Any] = Field(default_factory=dict)
    is_enabled: bool = True
    requires_confirmation: bool = False


class PluginUpdate(BaseModel):
    name: str | None = Field(default=None, min_length=1, max_length=100)
    description: str | None = Field(default=None, max_length=500)
    config: dict[str, Any] | None = None
    is_enabled: bool | None = None
    requires_confirmation: bool | None = None


class PluginResponse(BaseModel):
    id: str
    name: str
    plugin_type: PluginType
    description: str
    config: dict[str, Any]
    is_enabled: bool
    requires_confirmation: bool
    created_at: str
    updated_at: str

    @classmethod
    def from_row(cls, row: dict[str, Any]) -> PluginResponse:
        return cls(
            id=row["id"],
            name=row["name"],
            plugin_type=row["plugin_type"],
            description=row.get("description") or "",
            config=_parse_json(row.get("config_json"), {}),
            is_enabled=bool(row.get("is_enabled", 1)),
            requires_confirmation=bool(row.get("requires_confirmation", 0)),
            created_at=row["created_at"],
            updated_at=row["updated_at"],
        )


# -------------------- Media & Telemetry Schemas (M4) --------------------


class ImageGenRequest(BaseModel):
    prompt: str = Field(..., min_length=1, max_length=4000)
    provider_id: str
    model: str = "dall-e-3"
    size: str = "1024x1024"


class ImageGenResponse(BaseModel):
    url: str
    revised_prompt: str | None = None
