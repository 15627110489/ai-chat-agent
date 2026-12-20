"""Local Python lightweight plugin decorator & hot-reloadable auto-discovery loader."""

from __future__ import annotations

import importlib.util
import inspect
from pathlib import Path
from typing import Any, Callable

from app.plugins import ToolAdapter

_LOCAL_REGISTRY: dict[str, dict[str, Any]] = {}
_DISCOVERED = False


def local_tool(
    name: str,
    description: str,
    parameters: dict[str, Any],
) -> Callable[[Callable[..., Any]], Callable[..., Any]]:
    """Decorator to register a local Python function as an Agent tool."""

    def decorator(fn: Callable[..., Any]) -> Callable[..., Any]:
        _LOCAL_REGISTRY[name] = {
            "name": name,
            "description": description,
            "parameters": parameters,
            "fn": fn,
        }
        return fn

    return decorator


class LocalPythonToolAdapter(ToolAdapter):
    category = "local_python"

    def __init__(self, spec: dict[str, Any], requires_confirmation: bool = False) -> None:
        self._spec = spec
        self.requires_confirmation = requires_confirmation

    @property
    def name(self) -> str:
        return self._spec["name"]

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self._spec["name"],
                "description": self._spec["description"],
                "parameters": self._spec["parameters"],
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        fn = self._spec["fn"]
        res = fn(**arguments)
        if inspect.isawaitable(res):
            res = await res
        return str(res)


def discover_local_tools(
    requires_confirmation: bool = False,
    force_reload: bool = False,
) -> list[ToolAdapter]:
    """Scan backend/app/plugins/local/*.py and return registered LocalPythonToolAdapters."""
    global _DISCOVERED
    if not _DISCOVERED or force_reload:
        if force_reload:
            _LOCAL_REGISTRY.clear()
        local_dir = Path(__file__).resolve().parent / "local"
        if local_dir.exists():
            for py_file in sorted(local_dir.glob("*.py")):
                if py_file.name.startswith("_"):
                    continue
                mod_name = f"app.plugins.local.{py_file.stem}"
                spec = importlib.util.spec_from_file_location(mod_name, py_file)
                if spec and spec.loader:
                    module = importlib.util.module_from_spec(spec)
                    try:
                        spec.loader.exec_module(module)
                    except Exception:
                        continue
        _DISCOVERED = True

    return [LocalPythonToolAdapter(item, requires_confirmation) for item in _LOCAL_REGISTRY.values()]
