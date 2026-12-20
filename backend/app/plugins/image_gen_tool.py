"""Built-in Agent Image Generation tool with local attachment persistence."""

from __future__ import annotations

import base64
import json
import uuid
from typing import Any

import httpx

from app.db import get_db, get_uploads_dir, utc_now_iso
from app.plugins import ToolAdapter
from app.services.llm_router import generate_image


class GenerateImageTool(ToolAdapter):
    category = "image_gen"
    requires_confirmation = False

    @property
    def name(self) -> str:
        return "generate_image"

    def get_schema(self) -> dict[str, Any]:
        return {
            "type": "function",
            "function": {
                "name": self.name,
                "description": (
                    "Generate an image from a detailed visual description prompt. "
                    "Returns a persistent local image URL that can be embedded in Markdown."
                ),
                "parameters": {
                    "type": "object",
                    "properties": {
                        "prompt": {
                            "type": "string",
                            "description": "Detailed English or Chinese prompt describing the image to generate",
                        },
                        "size": {
                            "type": "string",
                            "description": "Image resolution such as '1024x1024'",
                            "default": "1024x1024",
                        },
                    },
                    "required": ["prompt"],
                },
            },
        }

    async def execute(self, arguments: dict[str, Any], context: dict[str, Any] | None = None) -> str:
        prompt = str(arguments.get("prompt", "")).strip()
        size = str(arguments.get("size", "1024x1024")).strip() or "1024x1024"
        if not prompt:
            return json.dumps({"error": "Image prompt must not be empty"}, ensure_ascii=False)

        ctx = context or {}
        session_id = ctx.get("session_id")
        fallback_provider = ctx.get("provider")

        # Check dedicated image_gen setting first
        async with get_db() as db:
            cursor = await db.execute("SELECT value_json FROM settings WHERE key = 'image_gen'")
            row = await cursor.fetchone()
            img_cfg = json.loads(row["value_json"]) if row else {}

            target_provider = fallback_provider
            target_model = (img_cfg.get("model") or "dall-e-3").strip()
            if img_cfg.get("provider_id"):
                c2 = await db.execute(
                    "SELECT * FROM providers WHERE id = ?", (img_cfg["provider_id"],)
                )
                p_row = await c2.fetchone()
                if p_row:
                    target_provider = dict(p_row)

        if not target_provider:
            return json.dumps(
                {"error": "未配置生图提供商，请在「设置 → 图像生成」中指定支持生图的 Provider。"},
                ensure_ascii=False,
            )

        try:
            res = await generate_image(target_provider, target_model, prompt, size)
            raw_url = res["url"]

            # Persist image locally so it never expires
            att_id = str(uuid.uuid4())
            uploads_dir = get_uploads_dir()
            dest = uploads_dir / f"{att_id}.png"
            if raw_url.startswith("data:image/"):
                _, b64_part = raw_url.split(",", 1)
                dest.write_bytes(base64.b64decode(b64_part))
            else:
                async with httpx.AsyncClient(timeout=30, follow_redirects=True) as client:
                    img_res = await client.get(raw_url)
                    img_res.raise_for_status()
                    dest.write_bytes(img_res.content)

            async with get_db() as db:
                await db.execute(
                    """
                    INSERT INTO attachments (
                        id, session_id, project_id, preset_id, filename, mime_type,
                        size_bytes, storage_path, extracted_text, is_image, created_at
                    ) VALUES (?, ?, NULL, NULL, ?, 'image/png', ?, ?, '', 1, ?)
                    """,
                    (
                        att_id,
                        session_id,
                        f"generated_{att_id[:8]}.png",
                        dest.stat().st_size,
                        str(dest),
                        utc_now_iso(),
                    ),
                )
                await db.commit()

            local_url = f"/api/attachments/{att_id}/file"
            return json.dumps(
                {
                    "ok": True,
                    "url": local_url,
                    "markdown": f"![{prompt[:40]}]({local_url})",
                    "revised_prompt": res.get("revised_prompt"),
                    "images": [{"filename": dest.name, "url": local_url}],
                },
                ensure_ascii=False,
            )
        except Exception as exc:
            return json.dumps({"error": f"生图失败: {exc}"}, ensure_ascii=False)
