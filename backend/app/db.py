"""SQLite async database helper, unified M1-M4 schema, and idempotent migrations."""

from __future__ import annotations

import os
from contextlib import asynccontextmanager
from datetime import datetime, timezone
from pathlib import Path
from typing import AsyncIterator

import aiosqlite

DEFAULT_DB_PATH = Path(__file__).resolve().parent.parent / "data" / "app.db"


def get_db_path() -> Path:
    """Return active SQLite database path (overridable via AI_CHAT_DB_PATH)."""
    env_path = os.getenv("AI_CHAT_DB_PATH")
    if env_path:
        return Path(env_path)
    return DEFAULT_DB_PATH


def get_uploads_dir() -> Path:
    """Return directory for uploaded attachments and generated artifacts."""
    uploads = get_db_path().parent / "uploads"
    uploads.mkdir(parents=True, exist_ok=True)
    return uploads


def utc_now_iso() -> str:
    """Return current UTC timestamp in ISO-8601 format."""
    return datetime.now(timezone.utc).strftime("%Y-%m-%dT%H:%M:%SZ")


SCHEMA_SQL = """
CREATE TABLE IF NOT EXISTS providers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    provider_type TEXT NOT NULL,
    base_url TEXT DEFAULT '',
    api_key TEXT DEFAULT '',
    models_json TEXT NOT NULL DEFAULT '[]',
    supports_tools INTEGER NOT NULL DEFAULT 1,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    system_prompt TEXT NOT NULL DEFAULT '',
    workspace_path TEXT NOT NULL DEFAULT '',
    color TEXT NOT NULL DEFAULT 'default',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS presets (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    system_prompt TEXT NOT NULL,
    default_temperature REAL NOT NULL DEFAULT 0.7,
    provider_id TEXT,
    model TEXT,
    starter_prompts_json TEXT NOT NULL DEFAULT '[]',
    enabled_tools_json TEXT NOT NULL DEFAULT '[]',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    title TEXT NOT NULL DEFAULT '新对话',
    provider_id TEXT,
    model TEXT,
    system_prompt TEXT NOT NULL DEFAULT '',
    temperature REAL NOT NULL DEFAULT 0.7,
    project_id TEXT,
    is_pinned INTEGER NOT NULL DEFAULT 0,
    is_archived INTEGER NOT NULL DEFAULT 0,
    active_leaf_id TEXT,
    compacted_summary TEXT NOT NULL DEFAULT '',
    goals_json TEXT NOT NULL DEFAULT '[]',
    codex_thread_id TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (provider_id) REFERENCES providers(id) ON DELETE SET NULL,
    FOREIGN KEY (project_id) REFERENCES projects(id) ON DELETE SET NULL
);

CREATE TABLE IF NOT EXISTS messages (
    id TEXT PRIMARY KEY,
    session_id TEXT NOT NULL,
    parent_id TEXT,
    role TEXT NOT NULL,
    content TEXT NOT NULL DEFAULT '',
    reasoning_content TEXT,
    provider_id TEXT,
    model TEXT,
    attachments_json TEXT NOT NULL DEFAULT '[]',
    tool_calls_json TEXT NOT NULL DEFAULT '[]',
    usage_json TEXT NOT NULL DEFAULT '{}',
    created_at TEXT NOT NULL,
    FOREIGN KEY (session_id) REFERENCES sessions(id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS attachments (
    id TEXT PRIMARY KEY,
    session_id TEXT,
    project_id TEXT,
    preset_id TEXT,
    filename TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    size_bytes INTEGER NOT NULL DEFAULT 0,
    storage_path TEXT NOT NULL,
    extracted_text TEXT NOT NULL DEFAULT '',
    is_image INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS memories (
    id TEXT PRIMARY KEY,
    content TEXT NOT NULL,
    category TEXT NOT NULL DEFAULT 'general',
    project_id TEXT,
    source_session_id TEXT,
    is_enabled INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS plugins (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    plugin_type TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    config_json TEXT NOT NULL DEFAULT '{}',
    is_enabled INTEGER NOT NULL DEFAULT 1,
    requires_confirmation INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS settings (
    key TEXT PRIMARY KEY,
    value_json TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE TABLE IF NOT EXISTS automations (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    prompt TEXT NOT NULL,
    project_id TEXT,
    provider_id TEXT,
    model TEXT,
    interval_minutes INTEGER NOT NULL DEFAULT 60,
    enabled INTEGER NOT NULL DEFAULT 1,
    last_run_at TEXT,
    last_session_id TEXT,
    last_status TEXT NOT NULL DEFAULT 'idle',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
);

CREATE INDEX IF NOT EXISTS idx_messages_session_created
    ON messages(session_id, created_at);

CREATE INDEX IF NOT EXISTS idx_sessions_updated
    ON sessions(is_pinned DESC, updated_at DESC);

CREATE INDEX IF NOT EXISTS idx_attachments_project
    ON attachments(project_id);

CREATE INDEX IF NOT EXISTS idx_attachments_preset
    ON attachments(preset_id);
"""

# Backward-compatible ALTER TABLE migrations for databases created in V1
MIGRATION_COLUMNS: dict[str, list[tuple[str, str]]] = {
    "projects": [
        ("workspace_path", "TEXT NOT NULL DEFAULT ''"),
        ("color", "TEXT NOT NULL DEFAULT 'default'"),
    ],
    "presets": [
        ("provider_id", "TEXT"),
        ("model", "TEXT"),
        ("starter_prompts_json", "TEXT NOT NULL DEFAULT '[]'"),
        ("enabled_tools_json", "TEXT NOT NULL DEFAULT '[]'"),
    ],
    "sessions": [
        ("project_id", "TEXT"),
        ("is_pinned", "INTEGER NOT NULL DEFAULT 0"),
        ("is_archived", "INTEGER NOT NULL DEFAULT 0"),
        ("active_leaf_id", "TEXT"),
        ("compacted_summary", "TEXT NOT NULL DEFAULT ''"),
        ("goals_json", "TEXT NOT NULL DEFAULT '[]'"),
        ("codex_thread_id", "TEXT"),
    ],
    "messages": [
        ("parent_id", "TEXT"),
        ("attachments_json", "TEXT NOT NULL DEFAULT '[]'"),
        ("tool_calls_json", "TEXT NOT NULL DEFAULT '[]'"),
        ("usage_json", "TEXT NOT NULL DEFAULT '{}'"),
    ],
    "memories": [
        ("project_id", "TEXT"),
    ],
}


async def _run_migrations(db: aiosqlite.Connection) -> None:
    for table, columns in MIGRATION_COLUMNS.items():
        cursor = await db.execute(f"PRAGMA table_info({table})")
        existing_cols = {row[1] for row in await cursor.fetchall()}
        for col_name, col_def in columns:
            if col_name not in existing_cols:
                await db.execute(f"ALTER TABLE {table} ADD COLUMN {col_name} {col_def}")


async def init_db(db_path: Path | None = None) -> None:
    """Ensure parent directory exists, create all tables, apply migrations, and seed defaults."""
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    async with aiosqlite.connect(path) as db:
        await db.execute("PRAGMA foreign_keys = ON;")
        await db.executescript(SCHEMA_SQL)
        await _run_migrations(db)
        # Seed default built-in local Python tools plugin if none exists
        cursor = await db.execute("SELECT COUNT(*) FROM plugins WHERE plugin_type = 'local_python'")
        row = await cursor.fetchone()
        if row and row[0] == 0:
            now = utc_now_iso()
            await db.execute(
                """
                INSERT INTO plugins (
                    id, name, plugin_type, description, config_json,
                    is_enabled, requires_confirmation, created_at, updated_at
                ) VALUES ('builtin-local-python', '内置本地工具 (时间/计算)', 'local_python',
                    '自动发现 backend/app/plugins/local/ 下的 Python 工具', '{}', 1, 0, ?, ?)
                """,
                (now, now),
            )
        await db.commit()


@asynccontextmanager
async def get_db(db_path: Path | None = None) -> AsyncIterator[aiosqlite.Connection]:
    """Yield an aiosqlite connection with foreign keys enabled and Row factory."""
    path = db_path or get_db_path()
    path.parent.mkdir(parents=True, exist_ok=True)
    db = await aiosqlite.connect(path)
    db.row_factory = aiosqlite.Row
    try:
        await db.execute("PRAGMA foreign_keys = ON;")
        yield db
    finally:
        await db.close()
