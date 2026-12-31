"""FastAPI application entrypoint mounting all V1 + M1-M4 routers."""

from __future__ import annotations

import asyncio
import contextlib
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.db import init_db
from app.routers import (
    attachments,
    automations,
    browser,
    chat,
    codex,
    hooks,
    media,
    memories,
    plugins,
    presets,
    projects,
    providers,
    settings,
    terminal,
)
from app.services.automation_service import automation_scheduler_loop


@asynccontextmanager
async def lifespan(_app: FastAPI):
    await init_db()
    scheduler_task = asyncio.create_task(automation_scheduler_loop())
    try:
        yield
    finally:
        scheduler_task.cancel()
        with contextlib.suppress(asyncio.CancelledError):
            await scheduler_task


app = FastAPI(
    title="AI Chat Agent API",
    version="0.2.0",
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(providers.router)
app.include_router(codex.router)
app.include_router(presets.router)
app.include_router(projects.router)
app.include_router(attachments.router)
app.include_router(chat.router)
app.include_router(memories.router)
app.include_router(plugins.router)
app.include_router(settings.router)
app.include_router(media.router)
app.include_router(hooks.router)
app.include_router(terminal.router)
app.include_router(automations.router)
app.include_router(browser.router)


@app.get("/api/health")
async def health_check() -> dict[str, str]:
    return {"status": "ok"}
