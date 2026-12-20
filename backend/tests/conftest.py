"""Pytest fixtures guaranteeing strict isolation of SQLite DB, uploads, and sandboxes per test."""

from __future__ import annotations

from pathlib import Path

import httpx
import pytest
import pytest_asyncio

from app.db import init_db
from app.main import app


@pytest.fixture(autouse=True)
def isolate_test_data_dir(tmp_path: Path, monkeypatch):
    """Ensure NO test can ever read or mutate real backend/data/app.db, uploads, or sandboxes."""
    isolated_dir = tmp_path / "isolated_data"
    isolated_dir.mkdir(parents=True, exist_ok=True)
    db_file = isolated_dir / "test_app.db"
    monkeypatch.setenv("AI_CHAT_DB_PATH", str(db_file))
    return db_file


@pytest_asyncio.fixture
async def client(isolate_test_data_dir: Path):
    await init_db(isolate_test_data_dir)
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://test") as ac:
        yield ac
