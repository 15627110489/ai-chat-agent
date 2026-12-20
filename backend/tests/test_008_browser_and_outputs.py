"""Tests for Spec 008 built-in right-side browser fetcher endpoint."""

from __future__ import annotations

from unittest.mock import AsyncMock, patch

import httpx
from fastapi.testclient import TestClient

from app.main import app

client = TestClient(app)


def test_browser_fetch_rejects_disallowed_schemes():
    r1 = client.get("/api/browser/fetch", params={"url": "file:///etc/passwd"})
    assert r1.status_code == 400
    r2 = client.get("/api/browser/fetch", params={"url": "javascript:alert(1)"})
    assert r2.status_code == 400
    r3 = client.get("/api/browser/fetch", params={"url": "not-a-url"})
    assert r3.status_code == 400


def test_browser_fetch_sanitizes_html_and_detects_x_frame_options():
    sample_html = """
    <!doctype html>
    <html>
      <head>
        <title>Example Docs</title>
        <link rel="icon" href="/assets/icon.png" />
        <script>alert('xss')</script>
      </head>
      <body>
        <h1>Hello Reader</h1>
        <p onclick="evil()">Read <a href="/guide/start">Getting Started</a>.</p>
        <iframe src="https://ads.example.com"></iframe>
      </body>
    </html>
    """
    mock_resp = httpx.Response(
        status_code=200,
        headers={
            "content-type": "text/html; charset=utf-8",
            "x-frame-options": "DENY",
        },
        text=sample_html,
        request=httpx.Request("GET", "https://example.com/docs"),
    )

    mock_client = AsyncMock()
    mock_client.get.return_value = mock_resp
    mock_cm = AsyncMock()
    mock_cm.__aenter__.return_value = mock_client
    mock_cm.__aexit__.return_value = False

    with patch("app.routers.browser.httpx.AsyncClient", return_value=mock_cm):
        resp = client.get("/api/browser/fetch", params={"url": "https://example.com/docs"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["ok"] is True
    assert data["title"] == "Example Docs"
    assert data["frameable"] is False
    assert data["favicon_url"] == "https://example.com/assets/icon.png"
    assert "<script" not in data["reader_html"].lower()
    assert "<iframe" not in data["reader_html"].lower()
    assert "onclick" not in data["reader_html"].lower()
    assert 'href="https://example.com/guide/start"' in data["reader_html"]
    assert "Hello Reader" in data["text_excerpt"]


def test_browser_fetch_frameable_when_no_restriction_headers():
    mock_resp = httpx.Response(
        status_code=200,
        headers={"content-type": "text/html"},
        text="<html><head><title>Open Site</title></head><body><p>Welcome</p></body></html>",
        request=httpx.Request("GET", "https://open.example.com/"),
    )

    mock_client = AsyncMock()
    mock_client.get.return_value = mock_resp
    mock_cm = AsyncMock()
    mock_cm.__aenter__.return_value = mock_client
    mock_cm.__aexit__.return_value = False

    with patch("app.routers.browser.httpx.AsyncClient", return_value=mock_cm):
        resp = client.get("/api/browser/fetch", params={"url": "https://open.example.com/"})

    assert resp.status_code == 200
    data = resp.json()
    assert data["ok"] is True
    assert data["frameable"] is True
    assert data["title"] == "Open Site"
