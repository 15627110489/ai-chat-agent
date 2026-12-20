"""Built-in example local Python tools auto-discovered by local_loader."""

from __future__ import annotations

import ast
import json
import math
import operator
from datetime import datetime, timezone

from app.plugins.local_loader import local_tool

_SAFE_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.Mod: operator.mod,
    ast.USub: operator.neg,
}


def _eval_expr(node: ast.AST) -> float:
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return float(node.value)
    if isinstance(node, ast.BinOp) and type(node.op) in _SAFE_OPS:
        return _SAFE_OPS[type(node.op)](_eval_expr(node.left), _eval_expr(node.right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _SAFE_OPS:
        return _SAFE_OPS[type(node.op)](_eval_expr(node.operand))
    raise ValueError("Unsupported expression")


@local_tool(
    name="get_current_time",
    description="Get the current local and UTC date/time.",
    parameters={"type": "object", "properties": {}, "required": []},
)
def get_current_time() -> str:
    now_local = datetime.now().astimezone()
    now_utc = datetime.now(timezone.utc)
    return json.dumps(
        {
            "local_iso": now_local.isoformat(),
            "utc_iso": now_utc.isoformat(),
            "weekday": now_local.strftime("%A"),
        },
        ensure_ascii=False,
    )


@local_tool(
    name="safe_calculate",
    description="Evaluate a basic arithmetic expression safely (e.g. '(12.5 * 4 + 10) / 3').",
    parameters={
        "type": "object",
        "properties": {
            "expression": {"type": "string", "description": "Arithmetic expression"},
        },
        "required": ["expression"],
    },
)
def safe_calculate(expression: str) -> str:
    try:
        tree = ast.parse(expression, mode="eval")
        val = _eval_expr(tree.body)
        if math.isfinite(val):
            return json.dumps({"expression": expression, "result": val}, ensure_ascii=False)
        return json.dumps({"error": "Non-finite result"}, ensure_ascii=False)
    except Exception as exc:
        return json.dumps({"error": f"Invalid expression: {exc}"}, ensure_ascii=False)
