"""ChatGPT-style OpenAPI Actions adapter with YAML support, $ref resolution, and write-op confirmation."""

from __future__ import annotations

import json
import re
from typing import Any

import httpx
import yaml

from app.plugins import ToolAdapter
from app.services.llm_router import resolve_api_key


def _safe_name(raw: str) -> str:
    return re.sub(r"[^a-zA-Z0-9_]", "_", raw).strip("_")[:60] or "openapi_action"


def _resolve_refs(node: Any, root: dict[str, Any], depth: int = 0) -> Any:
    """Recursively dereference local OpenAPI `$ref: '#/components/...'` pointers."""
    if depth > 8:
        return node
    if isinstance(node, list):
        return [_resolve_refs(item, root, depth + 1) for item in node]
    if isinstance(node, dict):
        if "$ref" in node and isinstance(node["$ref"], str) and node["$ref"].startswith("#/"):
            parts = node["$ref"][2:].split("/")
            target: Any = root
            for part in parts:
                if isinstance(target, dict) and part in target:
                    target = target[part]
                else:
                    return node
            return _resolve_refs(target, root, depth + 1)
        return {k: _resolve_refs(v, root, depth + 1) for k, v in node.items()}
    return node


class OpenAPIActionAdapter(ToolAdapter):
    category = "openapi"

    def __init__(
        self,
        tool_name: str,
        description: str,
        method: str,
        url_template: str,
        parameters_schema: dict[str, Any],
        headers: dict[str, str],
        requires_confirmation: bool = False,
    ) -> None:
        self._name = tool_name
        self._description = description
        self._method = method.upper()
        self._url_template = url_template
        self._parameters_schema = parameters_schema
        self._headers = headers
        self.requires_confirmation = requires_confirmation

    @property
    def name(self) -> str:
        return self._name

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self._name,
                "description": self._description,
                "parameters": self._parameters_schema,
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        url = self._url_template
        remaining = dict(arguments)
        for key, val in list(remaining.items()):
            placeholder = f"{{{key}}}"
            if placeholder in url:
                url = url.replace(placeholder, str(val))
                del remaining[key]

        try:
            async with httpx.AsyncClient(timeout=20) as client:
                if self._method in ("GET", "DELETE"):
                    res = await client.request(
                        self._method, url, params=remaining, headers=self._headers
                    )
                else:
                    res = await client.request(
                        self._method, url, json=remaining, headers=self._headers
                    )
                return json.dumps(
                    {"status_code": res.status_code, "body": res.text[:12_000]},
                    ensure_ascii=False,
                )
        except Exception as exc:
            return json.dumps({"error": str(exc)}, ensure_ascii=False)


def parse_openapi_schema(raw_schema: Any) -> dict[str, Any] | None:
    """Parse OpenAPI schema from dict, JSON string, or YAML string."""
    if isinstance(raw_schema, dict):
        return raw_schema
    if isinstance(raw_schema, str) and raw_schema.strip():
        try:
            return json.loads(raw_schema)
        except json.JSONDecodeError:
            try:
                loaded = yaml.safe_load(raw_schema)
                return loaded if isinstance(loaded, dict) else None
            except Exception:
                return None
    return None


def load_openapi_tools(
    plugin_name: str,
    config: dict[str, Any],
    requires_confirmation: bool = False,
) -> list[ToolAdapter]:
    """Parse an OpenAPI JSON/YAML schema in config['schema'] into ToolAdapters."""
    schema = parse_openapi_schema(config.get("schema"))
    if not schema:
        return []

    servers = schema.get("servers") or []
    base_url = (config.get("base_url") or (servers[0].get("url") if servers else "")).rstrip("/")
    if not base_url:
        return []

    headers: dict[str, str] = {}
    auth_header = (config.get("auth_header") or "Authorization").strip()
    auth_prefix = config.get("auth_prefix", "Bearer ")
    raw_token = config.get("api_key") or ""
    try:
        resolved = resolve_api_key(raw_token)
    except ValueError:
        resolved = None
    if resolved:
        headers[auth_header] = f"{auth_prefix}{resolved}"

    adapters: list[ToolAdapter] = []
    prefix = _safe_name(plugin_name.lower())
    for path, methods in (schema.get("paths") or {}).items():
        if not isinstance(methods, dict):
            continue
        for method, raw_op in methods.items():
            m_lower = method.lower()
            if m_lower not in ("get", "post", "put", "patch", "delete"):
                continue
            op = _resolve_refs(raw_op, schema)
            if not isinstance(op, dict):
                continue
            op_id = op.get("operationId") or f"{m_lower}_{path}"
            tool_name = _safe_name(f"{prefix}_{op_id}")
            desc = op.get("summary") or op.get("description") or f"{m_lower.upper()} {path}"

            props: dict[str, Any] = {}
            required: list[str] = []
            for raw_param in op.get("parameters") or []:
                param = _resolve_refs(raw_param, schema)
                p_name = param.get("name")
                if not p_name:
                    continue
                p_schema = _resolve_refs(param.get("schema") or {"type": "string"}, schema)
                props[p_name] = {
                    "type": p_schema.get("type", "string"),
                    "description": param.get("description", ""),
                }
                if param.get("required"):
                    required.append(p_name)

            req_body = _resolve_refs(
                op.get("requestBody", {})
                .get("content", {})
                .get("application/json", {})
                .get("schema", {}),
                schema,
            )
            if isinstance(req_body, dict) and req_body.get("properties"):
                for k, v in req_body["properties"].items():
                    props[k] = v
                for r in req_body.get("required") or []:
                    if r not in required:
                        required.append(r)

            needs_confirm = requires_confirmation if m_lower != "get" else False

            adapters.append(
                OpenAPIActionAdapter(
                    tool_name=tool_name,
                    description=desc,
                    method=m_lower,
                    url_template=f"{base_url}{path}",
                    parameters_schema={
                        "type": "object",
                        "properties": props,
                        "required": required,
                    },
                    headers=headers,
                    requires_confirmation=needs_confirm,
                )
            )
    return adapters
