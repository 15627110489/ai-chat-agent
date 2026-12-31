"""Chat orchestration service: tree branching, multimodal, RAG, memory, multi-step Tool Loop + HITL, SSE."""

from __future__ import annotations

import asyncio
import json
import time
import uuid
from pathlib import Path
from typing import Any, AsyncIterator

from fastapi import HTTPException

from app.db import get_db, utc_now_iso
from app.plugins import load_active_tools
from app.schemas import ChatRequest
from app.services import file_parser, hooks_service, llm_router, memory_service, rag_service, workspace_context

DEFAULT_SESSION_TITLE = "新对话"
MAX_TOOL_ROUNDS = 12
HITL_TIMEOUT_SECONDS = 120

# In-memory map for Human-in-the-Loop tool execution confirmation: call_id -> Future[bool]
PENDING_CONFIRMATIONS: dict[str, asyncio.Future[bool]] = {}


def resolve_tool_confirmation(call_id: str, approved: bool) -> bool:
    """Resolve a pending HITL confirmation future. Returns True if found."""
    fut = PENDING_CONFIRMATIONS.get(call_id)
    if fut and not fut.done():
        fut.set_result(approved)
        return True
    return False


def _sse_frame(payload: dict[str, Any]) -> str:
    return f"data: {json.dumps(payload, ensure_ascii=False)}\n\n"


def _build_active_path(all_rows: list[dict[str, Any]], leaf_id: str | None) -> list[dict[str, Any]]:
    """Trace linear path from root to leaf_id; fall back to chronological list if no parent links."""
    if not all_rows:
        return []
    has_parent_links = any(r.get("parent_id") for r in all_rows)
    if not has_parent_links and not leaf_id:
        return all_rows

    by_id = {r["id"]: r for r in all_rows}
    if not leaf_id or leaf_id not in by_id:
        # Pick the most recent message
        leaf_id = all_rows[-1]["id"]

    path: list[dict[str, Any]] = []
    visited: set[str] = set()
    curr = by_id.get(leaf_id)
    while curr and curr["id"] not in visited:
        visited.add(curr["id"])
        path.append(curr)
        pid = curr.get("parent_id")
        if pid and pid in by_id:
            curr = by_id[pid]
        else:
            break
    path.reverse()
    return path


async def _hydrate_message_for_llm(row: dict[str, Any]) -> dict[str, Any]:
    """Convert a DB message row (with optional attachments) into a LiteLLM message dict."""
    role = row["role"]
    text = row["content"] or ""
    raw_atts = row.get("attachments_json") or "[]"
    try:
        atts = json.loads(raw_atts) if isinstance(raw_atts, str) else raw_atts
    except json.JSONDecodeError:
        atts = []

    if role != "user" or not atts:
        return {"role": role, "content": text}

    att_ids = [a["id"] for a in atts if isinstance(a, dict) and a.get("id")]
    if not att_ids:
        return {"role": role, "content": text}

    placeholders = ",".join("?" for _ in att_ids)
    async with get_db() as db:
        cursor = await db.execute(
            f"SELECT * FROM attachments WHERE id IN ({placeholders})", att_ids
        )
        att_rows = [dict(r) for r in await cursor.fetchall()]

    doc_blocks: list[str] = []
    image_parts: list[dict[str, Any]] = []
    for att in att_rows:
        if att.get("is_image"):
            path = Path(att["storage_path"])
            if path.exists():
                data_url = file_parser.image_file_to_data_url(path, att["mime_type"])
                image_parts.append({"type": "image_url", "image_url": {"url": data_url}})
        elif att.get("extracted_text"):
            doc_blocks.append(f"[附件: {att['filename']}]\n{att['extracted_text'][:20000]}")

    combined_text = text
    if doc_blocks:
        combined_text = f"{text}\n\n" + "\n\n---\n\n".join(doc_blocks) if text else "\n\n---\n\n".join(doc_blocks)

    if image_parts:
        return {
            "role": role,
            "content": [{"type": "text", "text": combined_text or "请查看这张图片。"}, *image_parts],
        }
    return {"role": role, "content": combined_text}


async def _persist_assistant_message(
    session_id: str,
    parent_id: str | None,
    content: str,
    reasoning_content: str | None,
    provider_id: str,
    model: str,
    tool_calls: list[dict[str, Any]],
    usage: dict[str, Any],
) -> str:
    assistant_id = str(uuid.uuid4())
    now = utc_now_iso()
    async with get_db() as db:
        await db.execute(
            """
            INSERT INTO messages (
                id, session_id, parent_id, role, content, reasoning_content,
                provider_id, model, attachments_json, tool_calls_json, usage_json, created_at
            ) VALUES (?, ?, ?, 'assistant', ?, ?, ?, ?, '[]', ?, ?, ?)
            """,
            (
                assistant_id,
                session_id,
                parent_id,
                content,
                reasoning_content if reasoning_content else None,
                provider_id,
                model,
                json.dumps(tool_calls, ensure_ascii=False),
                json.dumps(usage, ensure_ascii=False),
                now,
            ),
        )
        await db.execute(
            "UPDATE sessions SET active_leaf_id = ?, updated_at = ? WHERE id = ?",
            (assistant_id, now, session_id),
        )
        await db.commit()
    return assistant_id


async def prepare_chat_turn(
    session_id: str,
    request: ChatRequest,
) -> dict[str, Any]:
    """Validate request, handle branching or truncation, build multimodal/RAG/memory context."""
    async with get_db() as db:
        cursor = await db.execute("SELECT * FROM sessions WHERE id = ?", (session_id,))
        session_row = await cursor.fetchone()
        if not session_row:
            raise HTTPException(status_code=404, detail="Session not found")
        session = dict(session_row)

        provider_id = request.provider_id or session.get("provider_id")
        model = (request.model or session.get("model") or "").strip()
        temperature = (
            request.temperature if request.temperature is not None else float(session["temperature"])
        )

        if not provider_id or not model:
            raise HTTPException(
                status_code=400,
                detail="Provider and model must be selected before chatting",
            )

        cursor = await db.execute("SELECT * FROM providers WHERE id = ?", (provider_id,))
        provider_row = await cursor.fetchone()
        if not provider_row:
            raise HTTPException(status_code=400, detail="Selected provider does not exist")
        provider = dict(provider_row)
        if not provider["is_enabled"]:
            raise HTTPException(status_code=400, detail="Selected provider is disabled")

        content_text = request.content.strip() if request.content is not None else ""
        has_attachments = bool(request.attachment_ids)
        if not request.truncate_from_message_id and not request.branch_mode and not content_text and not has_attachments:
            raise HTTPException(status_code=400, detail="Message content must not be empty")

        # Load project system_prompt & workspace_path if session belongs to a project
        project_prompt = ""
        workspace_path = ""
        project_id = session.get("project_id")
        if project_id:
            cursor = await db.execute(
                "SELECT system_prompt, workspace_path FROM projects WHERE id = ?", (project_id,)
            )
            proj = await cursor.fetchone()
            if proj:
                if proj["system_prompt"]:
                    project_prompt = proj["system_prompt"].strip()
                if proj["workspace_path"]:
                    workspace_path = proj["workspace_path"].strip()

        # Fetch attachment metadata for new user message
        att_meta_list: list[dict[str, Any]] = []
        raw_att_list: list[dict[str, Any]] = []
        if request.attachment_ids:
            placeholders = ",".join("?" for _ in request.attachment_ids)
            cursor = await db.execute(
                f"SELECT id, filename, mime_type, size_bytes, is_image, storage_path, extracted_text FROM attachments WHERE id IN ({placeholders})",
                request.attachment_ids,
            )
            for r in await cursor.fetchall():
                att_meta_list.append(
                    {
                        "id": r["id"],
                        "filename": r["filename"],
                        "mime_type": r["mime_type"],
                        "size_bytes": r["size_bytes"],
                        "is_image": bool(r["is_image"]),
                        "url": f"/api/attachments/{r['id']}/file",
                    }
                )
                raw_att_list.append(
                    {
                        "id": r["id"],
                        "filename": r["filename"],
                        "mime_type": r["mime_type"],
                        "is_image": bool(r["is_image"]),
                        "storage_path": r["storage_path"] or "",
                        "extracted_text": r["extracted_text"] or "",
                    }
                )

        # Legacy V1 truncate mode (non-branching)
        if request.truncate_from_message_id and not request.branch_mode:
            cursor = await db.execute(
                "SELECT rowid, parent_id FROM messages WHERE id = ? AND session_id = ?",
                (request.truncate_from_message_id, session_id),
            )
            target = await cursor.fetchone()
            if not target:
                raise HTTPException(
                    status_code=404,
                    detail="Target message for truncation not found in this session",
                )
            await db.execute(
                "DELETE FROM messages WHERE session_id = ? AND rowid >= ?",
                (session_id, target["rowid"]),
            )
            await db.commit()

        # Determine parent_id for the new user message or regenerated assistant message
        cursor = await db.execute(
            "SELECT * FROM messages WHERE session_id = ? ORDER BY rowid ASC",
            (session_id,),
        )
        all_rows = [dict(r) for r in await cursor.fetchall()]

        if request.branch_mode:
            parent_id_for_new = request.parent_message_id
        else:
            parent_id_for_new = (
                request.parent_message_id
                if request.parent_message_id is not None
                else (session.get("active_leaf_id") or (all_rows[-1]["id"] if all_rows else None))
            )
            if parent_id_for_new and all_rows and all(r["id"] != parent_id_for_new for r in all_rows):
                parent_id_for_new = all_rows[-1]["id"]
            if not all_rows:
                parent_id_for_new = None

        now = utc_now_iso()
        user_message_id: str | None = None
        session_title = session["title"]

        if not request.is_temporary:
            if content_text or att_meta_list:
                user_message_id = str(uuid.uuid4())
                await db.execute(
                    """
                    INSERT INTO messages (
                        id, session_id, parent_id, role, content, reasoning_content,
                        provider_id, model, attachments_json, tool_calls_json, usage_json, created_at
                    ) VALUES (?, ?, ?, 'user', ?, NULL, NULL, NULL, ?, '[]', '{}', ?)
                    """,
                    (
                        user_message_id,
                        session_id,
                        parent_id_for_new,
                        content_text,
                        json.dumps(att_meta_list, ensure_ascii=False),
                        now,
                    ),
                )
                if session_title == DEFAULT_SESSION_TITLE:
                    cursor = await db.execute(
                        "SELECT COUNT(*) AS cnt FROM messages WHERE session_id = ? AND role = 'user'",
                        (session_id,),
                    )
                    cnt_row = await cursor.fetchone()
                    if cnt_row and cnt_row["cnt"] == 1:
                        base_title = content_text or (att_meta_list[0]["filename"] if att_meta_list else DEFAULT_SESSION_TITLE)
                        session_title = base_title[:20]

            leaf_before_reply = user_message_id or parent_id_for_new
            await db.execute(
                """
                UPDATE sessions
                SET title = ?, provider_id = ?, model = ?, temperature = ?, active_leaf_id = ?, updated_at = ?
                WHERE id = ?
                """,
                (session_title, provider_id, model, temperature, leaf_before_reply, now, session_id),
            )
            await db.commit()

            cursor = await db.execute(
                "SELECT * FROM messages WHERE session_id = ? ORDER BY rowid ASC",
                (session_id,),
            )
            all_rows = [dict(r) for r in await cursor.fetchall()]
            active_path = _build_active_path(all_rows, leaf_before_reply)
        else:
            # Temporary chat: do not write to DB
            leaf_before_reply = None
            active_path = [
                {
                    "id": "temp-user",
                    "role": "user",
                    "content": content_text,
                    "attachments_json": json.dumps(att_meta_list, ensure_ascii=False),
                }
            ]

    if not active_path:
        raise HTTPException(status_code=400, detail="No conversation messages available to generate from")

    # Assemble System Prompt (Session + Official ChatGPT Personalization + Project + Memory + RAG)
    system_sections: list[str] = []
    if (session.get("system_prompt") or "").strip():
        system_sections.append(session["system_prompt"].strip())
    else:
        async with get_db() as db:
            cursor = await db.execute(
                """
                SELECT key, value_json FROM settings
                WHERE key IN (
                    'personalization_enabled',
                    'personalization_tone',
                    'personalization_warm',
                    'personalization_enthusiastic',
                    'personalization_headers_lists',
                    'personalization_emoji',
                    'personalization_nickname',
                    'personalization_occupation',
                    'custom_instructions',
                    'custom_instructions_about',
                    'custom_instructions_response'
                )
                """
            )
            p_rows = {r["key"]: r["value_json"] for r in await cursor.fetchall()}

        def _load_setting(k: str, default: Any = "") -> Any:
            if k not in p_rows:
                return default
            try:
                return json.loads(p_rows[k])
            except Exception:
                return default

        if bool(_load_setting("personalization_enabled", True)):
            tone = str(_load_setting("personalization_tone", "default") or "default").strip()
            nickname = str(_load_setting("personalization_nickname", "") or "").strip()
            occupation = str(_load_setting("personalization_occupation", "") or "").strip()
            about = str(_load_setting("custom_instructions_about", "") or "").strip()
            resp_style = str(_load_setting("custom_instructions_response", "") or "").strip()
            legacy_ci = str(_load_setting("custom_instructions", "") or "").strip()

            p_parts: list[str] = []
            tone_map = {
                "professional": "请保持专业、清晰、严谨的表达风格。",
                "friendly": "请保持友好、温暖、平易近人的沟通风格。",
                "concise": "请尽量精简直接，直奔主题，减少冗余铺垫。",
                "candid": "请坦诚客观，直接指出问题与利弊，无需客套。",
                "efficient": "请高效务实，优先给出可执行结论和步骤。",
                "quirky": "请适当加入机智、有创意且轻松的表达。",
                "nerdy": "请保持极客与技术深度，善用精准术语与底层原理解释。",
            }
            if tone in tone_map:
                p_parts.append(tone_map[tone])
            trait_labels = [
                ("personalization_warm", "温暖度"),
                ("personalization_enthusiastic", "热情度"),
                ("personalization_headers_lists", "标题与分点列表使用"),
                ("personalization_emoji", "Emoji 表情使用"),
            ]
            traits = []
            for key, label in trait_labels:
                val = str(_load_setting(key, "default") or "default")
                if val == "more":
                    traits.append(f"{label}：偏多")
                elif val == "less":
                    traits.append(f"{label}：偏少")
            if traits:
                p_parts.append("表达特征微调：" + "；".join(traits))
            if nickname:
                p_parts.append(f"称呼用户为：{nickname}")
            if occupation:
                p_parts.append(f"用户职业/角色：{occupation}")
            if about:
                p_parts.append(f"关于用户：{about}")
            if resp_style:
                p_parts.append(f"自定义指令：{resp_style}")
            elif legacy_ci and not about:
                p_parts.append(legacy_ci)
            if p_parts:
                system_sections.append(
                    "<personalization>\n" + "\n".join(p_parts) + "\n</personalization>"
                )
    if project_prompt:
        system_sections.append(f"[项目指令]\n{project_prompt}")
    if (session.get("compacted_summary") or "").strip():
        system_sections.append(f"<compacted_history>\n{session['compacted_summary'].strip()}\n</compacted_history>")
    try:
        sess_goals = json.loads(session.get("goals_json") or "[]")
    except Exception:
        sess_goals = []
    if sess_goals:
        g_lines = [f"- [{g.get('status', 'pending')}] {g.get('title', '')}" for g in sess_goals]
        system_sections.append("<session_goals>\n" + "\n".join(g_lines) + "\n</session_goals>")

    if not request.is_temporary:
        mem_block = await memory_service.get_active_memories_prompt(project_id=project_id)
        if mem_block:
            system_sections.append(mem_block)

    latest_user_query = content_text or (active_path[-1].get("content") or "")
    rag_chunks = await rag_service.retrieve_knowledge_chunks(
        query=latest_user_query,
        project_id=project_id,
        preset_id=request.preset_id,
    )
    if rag_chunks:
        rag_lines = ["以下是从项目/角色知识库中检索到的相关资料（回答时可引用来源文件名）："]
        for c in rag_chunks:
            rag_lines.append(f"--- 来源: {c['filename']} ---\n{c['text']}")
        system_sections.append("\n\n".join(rag_lines))

    # Resolve enabled tools: only auto-include workspace when a valid workspace_path is bound
    tool_keys = list(request.enabled_tools or [])
    if bool(provider.get("supports_tools", 1)):
        default_keys = ["web_search", "plugins"]
        if workspace_path:
            default_keys.insert(0, "workspace")
        for default_key in default_keys:
            if default_key not in tool_keys:
                tool_keys.append(default_key)
    if not request.is_temporary and await memory_service.is_memory_globally_enabled():
        if "memory" not in tool_keys:
            tool_keys.append("memory")

    if "web_search" in tool_keys and not (session.get("system_prompt") or "").strip():
        system_sections.append(
            "当你使用 web_search 工具检索到网页结果时，请在正文对应事实后方用 [1]、[2] 等序号标注引用来源（与搜索结果顺序一致）。"
        )
    if request.study_mode:
        system_sections.append(
            "<study_mode>\n"
            "当前已开启官方「学习与辅导（Study and learn）」模式。请采用苏格拉底式教学法：\n"
            "- 不要直接一股脑给出最终答案，先拆解概念、一步一步引导用户思考；\n"
            "- 结合通俗类比与小例子，每次回复结尾提 1 个启发式小问题检查用户是否理解；\n"
            "- 根据用户的回答动态调整讲解深度。\n"
            "</study_mode>"
        )
    if request.canvas_mode:
        system_sections.append(
            "<canvas_mode>\n"
            "当前已开启「Canvas 协作画布」模式。请将主要文档、文章或完整代码包裹在清晰的 Markdown 代码块中，方便用户在右侧 Canvas 面板中直接预览、选区修改与迭代。\n"
            "</canvas_mode>"
        )
    effective_effort = "high" if request.think_longer else (request.reasoning_effort or "medium")
    if request.think_longer:
        system_sections.append(
            "<think_longer>\n"
            "当前已开启「深度思考（Think longer）」模式。请先从多角度严谨推理、验证边界条件与反例，再给出结构清晰、经过校验的最终结论。\n"
            "</think_longer>"
        )
    elif not (session.get("system_prompt") or "").strip():
        if effective_effort == "high":
            system_sections.append(
                "<reasoning_depth>当前推理强度为 High：请深入分析问题与边界条件，再给出经过校验的结论。</reasoning_depth>"
            )
        elif effective_effort == "low":
            system_sections.append(
                "<reasoning_depth>当前推理强度为 Low：请保持回答精简直接，快速给出核心结论。</reasoning_depth>"
            )
    if workspace_path:
        ws_instructions = workspace_context.discover_instruction_files(workspace_path)
        ws_skills = workspace_context.discover_skills(workspace_path)
        codex_prompt = workspace_context.build_codex_system_prompt(
            workspace_path=workspace_path,
            instructions=ws_instructions,
            skills=ws_skills,
        )
        if codex_prompt:
            system_sections.append(codex_prompt)
    elif bool(provider.get("supports_tools", 1)) and not (session.get("system_prompt") or "").strip():
        system_sections.append(
            "<role>\n"
            "你是 Codex 本地多模型工程 Agent，拥有直接操作本地工作区、联网检索、深度研究与子智能体委派的能力。\n"
            "</role>\n\n"
            "<tool_policy>\n"
            "- 你已挂载真实工具（list_dir, read_file, search_files, write_file, run_command, git_status, git_diff, web_search, deep_research, delegate_subagent 等）。\n"
            "- 当用户要求查看本地文件、目录结构、代码、Git 状态或搜索网络时，必须直接调用对应工具获取真实结果，切勿声称“无法访问本地文件或互联网”。\n"
            "- 先读后改，引用真实文件路径。\n"
            "</tool_policy>"
        )

    # Rebuild system message with updated sections and apply context window guard
    llm_messages = []
    if system_sections:
        llm_messages.append({"role": "system", "content": "\n\n".join(system_sections)})

    hydrated_history: list[dict[str, Any]] = []
    for row in active_path:
        hydrated_history.append(await _hydrate_message_for_llm(row))

    # Context window guard: keep most recent turns within ~160k chars
    total_chars = 0
    kept_rev: list[dict[str, Any]] = []
    for msg in reversed(hydrated_history):
        c = msg.get("content")
        c_len = len(c) if isinstance(c, str) else len(json.dumps(c, ensure_ascii=False))
        if kept_rev and total_chars + c_len > 160_000:
            break
        kept_rev.append(msg)
        total_chars += c_len
    kept_rev.reverse()
    llm_messages.extend(kept_rev)

    is_codex_sdk = provider.get("provider_type") == "codex_sdk"
    codex_dev_sections: list[str] = []
    if is_codex_sdk:
        if (session.get("system_prompt") or "").strip():
            codex_dev_sections.append(session["system_prompt"].strip())
        if project_prompt:
            codex_dev_sections.append(f"[项目指令]\n{project_prompt}")
        if request.study_mode:
            codex_dev_sections.append("当前已开启学习与辅导模式：采用苏格拉底式教学法，分步引导思考。")
        if request.canvas_mode:
            codex_dev_sections.append("当前已开启 Canvas 模式：主要代码或文档请用清晰的 Markdown 代码块包裹。")
        if request.think_longer:
            codex_dev_sections.append("当前已开启深度思考模式：先严谨推理与验证边界条件，再给出结论。")
        if not request.is_temporary:
            mem_block = await memory_service.get_active_memories_prompt(project_id=project_id)
            if mem_block:
                codex_dev_sections.append(mem_block)
        active_tools = {}
    else:
        active_tools = await load_active_tools(
            enabled_tool_keys=tool_keys,
            provider_supports_tools=bool(provider.get("supports_tools", 1)),
            approval_mode=request.approval_mode,
        )

    return {
        "session_id": session_id,
        "session_title": session_title,
        "provider": provider,
        "provider_id": provider_id,
        "model": model,
        "temperature": temperature,
        "user_message_id": user_message_id,
        "parent_for_assistant": leaf_before_reply,
        "llm_messages": llm_messages,
        "active_tools": active_tools,
        "is_temporary": request.is_temporary,
        "project_id": project_id,
        "workspace_path": workspace_path,
        "reasoning_effort": effective_effort,
        "approval_mode": request.approval_mode,
        "codex_thread_id": session.get("codex_thread_id"),
        "raw_user_content": content_text,
        "raw_attachments": raw_att_list,
        "reset_codex_thread": bool(request.truncate_from_message_id or request.branch_mode),
        "codex_developer_instructions": "\n\n".join(codex_dev_sections),
    }


async def stream_chat_turn(turn: dict[str, Any]) -> AsyncIterator[str]:
    """Stream SSE frames with Multi-step Tool Calling loop, HITL confirmation, and persistence."""
    if (turn.get("provider") or {}).get("provider_type") == "codex_sdk":
        from app.services import codex_sdk_service

        async for frame in codex_sdk_service.stream_codex_turn(
            turn=turn,
            pending_confirmations=PENDING_CONFIRMATIONS,
            sse_frame_fn=_sse_frame,
            persist_assistant_fn=_persist_assistant_message,
            hitl_timeout=HITL_TIMEOUT_SECONDS,
        ):
            yield frame
        return

    content_parts: list[str] = []
    reasoning_parts: list[str] = []
    tool_call_records: list[dict[str, Any]] = []
    total_usage: dict[str, Any] = {"prompt_tokens": 0, "completion_tokens": 0, "total_tokens": 0}
    start_ts = time.perf_counter()
    saved = False

    active_tools: dict[str, Any] = turn.get("active_tools") or {}
    tool_schemas = [t.get_schema() for t in active_tools.values()] if active_tools else None
    messages_ctx: list[dict[str, Any]] = list(turn["llm_messages"])

    async def save_if_needed() -> str | None:
        nonlocal saved
        if saved or turn.get("is_temporary"):
            saved = True
            return None
        full_content = "".join(content_parts)
        full_reasoning = "".join(reasoning_parts)
        if not full_content and not full_reasoning and not tool_call_records:
            saved = True
            return None
        saved = True
        total_usage["duration_ms"] = max(1, int((time.perf_counter() - start_ts) * 1000))
        return await _persist_assistant_message(
            session_id=turn["session_id"],
            parent_id=turn.get("parent_for_assistant"),
            content=full_content,
            reasoning_content=full_reasoning,
            provider_id=turn["provider_id"],
            model=turn["model"],
            tool_calls=tool_call_records,
            usage=total_usage,
        )

    try:
        ended_on_tools = False
        for _round in range(MAX_TOOL_ROUNDS):
            round_content: list[str] = []
            round_reasoning: list[str] = []
            pending_tool_calls: list[dict[str, Any]] = []

            async for event in llm_router.stream_chat(
                provider=turn["provider"],
                model=turn["model"],
                messages=messages_ctx,
                temperature=turn["temperature"],
                tools=tool_schemas,
                reasoning_effort=turn.get("reasoning_effort"),
            ):
                etype = event["type"]
                if etype == "reasoning":
                    round_reasoning.append(event["content"])
                    reasoning_parts.append(event["content"])
                    yield _sse_frame({"type": "reasoning", "content": event["content"]})
                elif etype == "delta":
                    round_content.append(event["content"])
                    content_parts.append(event["content"])
                    yield _sse_frame({"type": "delta", "content": event["content"]})
                elif etype == "tool_calls_complete":
                    pending_tool_calls = event["tool_calls"]
                elif etype == "usage":
                    u = event["usage"]
                    total_usage["prompt_tokens"] += int(u.get("prompt_tokens", 0) or 0)
                    total_usage["completion_tokens"] += int(u.get("completion_tokens", 0) or 0)
                    total_usage["total_tokens"] += int(u.get("total_tokens", 0) or 0)

            if not pending_tool_calls or not active_tools:
                ended_on_tools = False
                break

            ended_on_tools = True
            # Append assistant tool_calls message to context (preserve reasoning_content for DeepSeek Reasoner)
            assistant_tc_msg: dict[str, Any] = {
                "role": "assistant",
                "content": "".join(round_content) or None,
                "tool_calls": pending_tool_calls,
            }
            if round_reasoning:
                assistant_tc_msg["reasoning_content"] = "".join(round_reasoning)
            messages_ctx.append(assistant_tc_msg)

            # Execute tool calls: run non-confirm tools concurrently, HITL tools interactively
            prepared_calls: list[dict[str, Any]] = []
            for tc in pending_tool_calls:
                call_id = tc.get("id") or f"call_{uuid.uuid4().hex[:8]}"
                fn_name = (tc.get("function") or {}).get("name", "")
                raw_args = (tc.get("function") or {}).get("arguments", "{}")
                try:
                    parsed_args = json.loads(raw_args) if raw_args else {}
                except json.JSONDecodeError:
                    parsed_args = {"raw": raw_args}

                adapter = active_tools.get(fn_name)
                req_confirm = bool(adapter.requires_confirmation) if adapter else False

                yield _sse_frame(
                    {
                        "type": "tool_call",
                        "call_id": call_id,
                        "name": fn_name,
                        "arguments": parsed_args,
                        "requires_confirmation": req_confirm,
                    }
                )
                prepared_calls.append(
                    {
                        "call_id": call_id,
                        "fn_name": fn_name,
                        "parsed_args": parsed_args,
                        "adapter": adapter,
                        "req_confirm": req_confirm,
                    }
                )

            tool_ctx = {
                "session_id": turn["session_id"],
                "project_id": turn.get("project_id"),
                "provider": turn["provider"],
                "model": turn["model"],
                "workspace_path": turn.get("workspace_path") or "",
            }

            # Run PreToolUse hooks before executing tools
            pre_blocked: dict[str, str] = {}
            for c in prepared_calls:
                hook_res = await hooks_service.run_hooks(
                    "PreToolUse",
                    {"tool_name": c["fn_name"], "arguments": c["parsed_args"], "session_id": turn["session_id"]},
                    workspace_path=tool_ctx["workspace_path"],
                )
                if hook_res.get("results"):
                    yield _sse_frame({"type": "hook_event", "event": "PreToolUse", "results": hook_res["results"]})
                if hook_res.get("blocked"):
                    pre_blocked[c["call_id"]] = json.dumps(
                        {"error": f"PreToolUse hook blocked execution: {hook_res.get('reason', '')}"},
                        ensure_ascii=False,
                    )

            # Separate auto-run vs confirmation-required calls (skipping pre-blocked)
            auto_calls = [
                c for c in prepared_calls
                if c["call_id"] not in pre_blocked and c["adapter"] and not c["req_confirm"]
            ]
            confirm_calls = [
                c for c in prepared_calls
                if c["call_id"] not in pre_blocked and (not c["adapter"] or c["req_confirm"])
            ]

            outputs_by_id: dict[str, str] = dict(pre_blocked)
            if auto_calls:
                results = await asyncio.gather(
                    *(c["adapter"].execute(c["parsed_args"], context=tool_ctx) for c in auto_calls),
                    return_exceptions=True,
                )
                for c, res in zip(auto_calls, results):
                    outputs_by_id[c["call_id"]] = (
                        json.dumps({"error": str(res)}, ensure_ascii=False)
                        if isinstance(res, Exception)
                        else str(res)
                    )

            for c in confirm_calls:
                call_id = c["call_id"]
                fn_name = c["fn_name"]
                parsed_args = c["parsed_args"]
                adapter = c["adapter"]
                if not adapter:
                    outputs_by_id[call_id] = json.dumps(
                        {"error": f"Unknown tool: {fn_name}"}, ensure_ascii=False
                    )
                    continue
                loop = asyncio.get_running_loop()
                fut: asyncio.Future[bool] = loop.create_future()
                PENDING_CONFIRMATIONS[call_id] = fut
                yield _sse_frame(
                    {
                        "type": "tool_confirm_required",
                        "call_id": call_id,
                        "name": fn_name,
                        "arguments": parsed_args,
                    }
                )
                try:
                    approved = await asyncio.wait_for(fut, timeout=HITL_TIMEOUT_SECONDS)
                except asyncio.TimeoutError:
                    approved = False
                finally:
                    PENDING_CONFIRMATIONS.pop(call_id, None)

                if approved:
                    outputs_by_id[call_id] = await adapter.execute(parsed_args, context=tool_ctx)
                else:
                    outputs_by_id[call_id] = json.dumps(
                        {"error": "User rejected execution of this tool"},
                        ensure_ascii=False,
                    )

            for c in prepared_calls:
                call_id = c["call_id"]
                fn_name = c["fn_name"]
                parsed_args = c["parsed_args"]
                output_str = outputs_by_id[call_id]
                tool_call_records.append(
                    {
                        "call_id": call_id,
                        "name": fn_name,
                        "arguments": parsed_args,
                        "output": output_str,
                    }
                )
                yield _sse_frame(
                    {
                        "type": "tool_result",
                        "call_id": call_id,
                        "name": fn_name,
                        "output": output_str,
                    }
                )
                messages_ctx.append(
                    {
                        "role": "tool",
                        "tool_call_id": call_id,
                        "name": fn_name,
                        "content": output_str,
                    }
                )
                post_res = await hooks_service.run_hooks(
                    "PostToolUse",
                    {"tool_name": fn_name, "arguments": parsed_args, "output": output_str[:1500]},
                    workspace_path=tool_ctx["workspace_path"],
                )
                if post_res.get("results"):
                    yield _sse_frame({"type": "hook_event", "event": "PostToolUse", "results": post_res["results"]})

        # If MAX_TOOL_ROUNDS was reached right after a tool round, request one final no-tool summary
        if ended_on_tools:
            async for event in llm_router.stream_chat(
                provider=turn["provider"],
                model=turn["model"],
                messages=messages_ctx,
                temperature=turn["temperature"],
                tools=None,
            ):
                etype = event["type"]
                if etype == "reasoning":
                    reasoning_parts.append(event["content"])
                    yield _sse_frame({"type": "reasoning", "content": event["content"]})
                elif etype == "delta":
                    content_parts.append(event["content"])
                    yield _sse_frame({"type": "delta", "content": event["content"]})
                elif etype == "usage":
                    u = event["usage"]
                    total_usage["prompt_tokens"] += int(u.get("prompt_tokens", 0) or 0)
                    total_usage["completion_tokens"] += int(u.get("completion_tokens", 0) or 0)
                    total_usage["total_tokens"] += int(u.get("total_tokens", 0) or 0)

        stop_res = await hooks_service.run_hooks(
            "Stop",
            {"session_id": turn["session_id"], "model": turn["model"]},
            workspace_path=turn.get("workspace_path") or "",
        )
        if stop_res.get("results"):
            yield _sse_frame({"type": "hook_event", "event": "Stop", "results": stop_res["results"]})

        assistant_message_id = await save_if_needed()
        yield _sse_frame(
            {
                "type": "done",
                "user_message_id": turn["user_message_id"],
                "assistant_message_id": assistant_message_id,
                "session_title": turn["session_title"],
                "usage": total_usage,
            }
        )
    except asyncio.CancelledError:
        if not saved and (content_parts or reasoning_parts or tool_call_records):
            await asyncio.shield(save_if_needed())
        raise
    except Exception as exc:
        if not saved and (content_parts or reasoning_parts or tool_call_records):
            await save_if_needed()
        yield _sse_frame({"type": "error", "message": str(exc)})
    finally:
        if not saved and (content_parts or reasoning_parts or tool_call_records):
            try:
                await asyncio.shield(save_if_needed())
            except Exception:
                pass
