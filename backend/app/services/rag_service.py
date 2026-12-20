"""Lightweight local RAG retrieval (chunking + BM25-style lexical scoring)."""

from __future__ import annotations

import math
import re
from collections import Counter
from typing import Any

from app.db import get_db

_TOKEN_RE = re.compile(r"[a-zA-Z0-9_]+|[\u4e00-\u9fff]")


def _tokenize(text: str) -> list[str]:
    return [t.lower() for t in _TOKEN_RE.findall(text)]


def chunk_text(text: str, chunk_size: int = 900, overlap: int = 150) -> list[str]:
    cleaned = text.strip()
    if not cleaned:
        return []
    if len(cleaned) <= chunk_size:
        return [cleaned]
    chunks: list[str] = []
    start = 0
    while start < len(cleaned):
        end = min(len(cleaned), start + chunk_size)
        chunks.append(cleaned[start:end])
        if end == len(cleaned):
            break
        start = max(start + 1, end - overlap)
    return chunks


async def retrieve_knowledge_chunks(
    query: str,
    project_id: str | None = None,
    preset_id: str | None = None,
    top_k: int = 4,
) -> list[dict[str, Any]]:
    """Retrieve top-K relevant document chunks from Project and/or Preset knowledge files."""
    if not project_id and not preset_id:
        return []

    clauses: list[str] = []
    params: list[Any] = []
    if project_id:
        clauses.append("project_id = ?")
        params.append(project_id)
    if preset_id:
        clauses.append("preset_id = ?")
        params.append(preset_id)

    where = " OR ".join(clauses)
    async with get_db() as db:
        cursor = await db.execute(
            f"SELECT id, filename, extracted_text FROM attachments WHERE ({where}) AND extracted_text != ''",
            params,
        )
        rows = await cursor.fetchall()

    if not rows:
        return []

    corpus: list[dict[str, Any]] = []
    for row in rows:
        for idx, chunk in enumerate(chunk_text(row["extracted_text"])):
            tokens = _tokenize(chunk)
            if tokens:
                corpus.append(
                    {
                        "attachment_id": row["id"],
                        "filename": row["filename"],
                        "chunk_index": idx,
                        "text": chunk,
                        "tokens": tokens,
                        "tf": Counter(tokens),
                    }
                )

    if not corpus:
        return []

    query_tokens = _tokenize(query)
    if not query_tokens:
        return [
            {"filename": c["filename"], "text": c["text"], "score": 0.0}
            for c in corpus[:top_k]
        ]

    n_docs = len(corpus)
    avg_dl = sum(len(c["tokens"]) for c in corpus) / n_docs
    df: Counter[str] = Counter()
    for c in corpus:
        for tok in set(c["tokens"]):
            df[tok] += 1

    k1 = 1.5
    b = 0.75
    scored: list[tuple[float, dict[str, Any]]] = []
    for c in corpus:
        dl = len(c["tokens"])
        score = 0.0
        for qt in query_tokens:
            freq = c["tf"].get(qt, 0)
            if freq == 0:
                continue
            idf = math.log((n_docs - df[qt] + 0.5) / (df[qt] + 0.5) + 1.0)
            denom = freq + k1 * (1 - b + b * dl / max(avg_dl, 1.0))
            score += idf * (freq * (k1 + 1)) / denom
        if score > 0:
            scored.append((score, c))

    scored.sort(key=lambda x: x[0], reverse=True)
    selected = scored[:top_k] if scored else [(0.0, c) for c in corpus[: min(2, top_k)]]
    return [
        {"filename": c["filename"], "text": c["text"], "score": round(score, 4)}
        for score, c in selected
    ]
