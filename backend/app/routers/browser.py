"""Built-in Right-Side Browser fetcher with SSRF-safe scheme validation and Reader sanitizer."""

from __future__ import annotations

import html
import re
from html.parser import HTMLParser
from urllib.parse import urljoin, urlparse

import httpx
from fastapi import APIRouter, HTTPException, Query

router = APIRouter(prefix="/api/browser", tags=["browser"])

_ALLOWED_SCHEMES = {"http", "https"}
_DROP_TAGS = {
    "script", "style", "noscript", "iframe", "svg", "object", "embed", "template",
    "nav", "footer", "aside", "form", "button",
}
_VOID_TAGS = {
    "area", "base", "br", "col", "embed", "hr", "img", "input",
    "link", "meta", "param", "source", "track", "wbr",
}
_SAFE_ATTRS = {
    "href", "src", "alt", "title", "colspan", "rowspan", "target", "rel",
    "width", "height", "type", "start", "reversed",
}
_MAX_READER_HTML_BYTES = 200_000
_MAX_TEXT_EXCERPT = 3_000


def _compute_frameable(headers: httpx.Headers) -> bool:
    xfo = (headers.get("x-frame-options") or "").strip().lower()
    if xfo in {"deny", "sameorigin"} or xfo.startswith("allow-from"):
        return False
    csp = (headers.get("content-security-policy") or "").strip().lower()
    if "frame-ancestors" in csp:
        match = re.search(r"frame-ancestors\s+([^;]+)", csp)
        if match:
            directive = match.group(1).strip()
            if directive in {"'none'", "'self'"} or "'none'" in directive:
                return False
            if "*" not in directive:
                return False
    return True


class _ReaderSanitizer(HTMLParser):
    def __init__(self, base_url: str) -> None:
        super().__init__(convert_charrefs=True)
        self.base_url = base_url
        self._drop_depth = 0
        self._in_title = False
        self._in_body = False
        self._saw_body = False
        self.title_parts: list[str] = []
        self.favicon_url: str = ""
        self.html_parts: list[str] = []
        self.text_parts: list[str] = []
        self._html_size = 0

    def handle_starttag(self, tag: str, attrs: list[tuple[str, str | None]]) -> None:
        tag_l = tag.lower()
        attr_dict = {k.lower(): (v or "") for k, v in attrs}

        if tag_l == "title":
            self._in_title = True
            return

        if tag_l == "link" and "icon" in attr_dict.get("rel", "").lower() and attr_dict.get("href"):
            if not self.favicon_url:
                self.favicon_url = urljoin(self.base_url, attr_dict["href"])
            return

        if tag_l == "body":
            self._in_body = True
            self._saw_body = True
            return

        if tag_l in _DROP_TAGS:
            if tag_l not in _VOID_TAGS:
                self._drop_depth += 1
            return

        if self._drop_depth > 0 or (self._saw_body and not self._in_body):
            return
        if tag_l in {"html", "head", "meta", "link", "base"}:
            return
        if self._html_size >= _MAX_READER_HTML_BYTES:
            return

        clean_attrs: list[str] = []
        for k, v in attrs:
            kl = k.lower()
            if kl.startswith("on") or kl not in _SAFE_ATTRS:
                continue
            val = v or ""
            if kl in {"href", "src"}:
                if val.strip().lower().startswith(("javascript:", "vbscript:", "data:text/html")):
                    continue
                val = urljoin(self.base_url, val)
            clean_attrs.append(f' {kl}="{html.escape(val, quote=True)}"')

        chunk = f"<{tag_l}{''.join(clean_attrs)}>"
        self.html_parts.append(chunk)
        self._html_size += len(chunk.encode("utf-8", errors="ignore"))

    def handle_endtag(self, tag: str) -> None:
        tag_l = tag.lower()
        if tag_l == "title":
            self._in_title = False
            return
        if tag_l == "body":
            self._in_body = False
            return
        if tag_l in _DROP_TAGS:
            if self._drop_depth > 0:
                self._drop_depth -= 1
            return
        if self._drop_depth > 0 or tag_l in _VOID_TAGS or tag_l in {"html", "head", "meta", "link", "base"}:
            return
        if self._saw_body and not self._in_body:
            return
        if self._html_size >= _MAX_READER_HTML_BYTES:
            return
        chunk = f"</{tag_l}>"
        self.html_parts.append(chunk)
        self._html_size += len(chunk.encode("utf-8", errors="ignore"))

    def handle_data(self, data: str) -> None:
        if self._in_title:
            self.title_parts.append(data)
            return
        if self._drop_depth > 0:
            return
        if self._saw_body and not self._in_body:
            return
        stripped = data.strip()
        if stripped:
            self.text_parts.append(stripped)
        if self._html_size < _MAX_READER_HTML_BYTES:
            escaped = html.escape(data)
            self.html_parts.append(escaped)
            self._html_size += len(escaped.encode("utf-8", errors="ignore"))


def _default_favicon(url: str) -> str:
    parsed = urlparse(url)
    if parsed.scheme in _ALLOWED_SCHEMES and parsed.netloc:
        return f"{parsed.scheme}://{parsed.netloc}/favicon.ico"
    return ""


@router.get("/fetch")
async def fetch_browser_page(url: str = Query(..., min_length=1)) -> dict:
    raw = url.strip()
    parsed = urlparse(raw)
    if parsed.scheme.lower() not in _ALLOWED_SCHEMES or not parsed.netloc:
        raise HTTPException(status_code=400, detail="Only http:// and https:// URLs are allowed")

    headers = {
        "User-Agent": (
            "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
            "AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Safari/537.36"
        ),
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
    }

    try:
        async with httpx.AsyncClient(follow_redirects=True, timeout=15.0) as client:
            resp = await client.get(raw, headers=headers)
    except Exception as exc:
        return {
            "ok": False,
            "url": raw,
            "final_url": raw,
            "title": parsed.netloc,
            "status_code": 0,
            "content_type": "",
            "frameable": False,
            "favicon_url": _default_favicon(raw),
            "reader_html": "",
            "text_excerpt": "",
            "error": str(exc),
        }

    final_url = str(resp.url)
    content_type = (resp.headers.get("content-type") or "").split(";")[0].strip().lower()
    frameable = _compute_frameable(resp.headers)

    if "html" in content_type or not content_type:
        parser = _ReaderSanitizer(final_url)
        try:
            parser.feed(resp.text)
            parser.close()
        except Exception:
            pass
        title = "".join(parser.title_parts).strip() or urlparse(final_url).netloc or final_url
        reader_html = "".join(parser.html_parts).strip()
        text_excerpt = re.sub(r"\s+", " ", " ".join(parser.text_parts)).strip()[:_MAX_TEXT_EXCERPT]
        favicon_url = parser.favicon_url or _default_favicon(final_url)
    else:
        title = urlparse(final_url).netloc or final_url
        text_excerpt = resp.text[:_MAX_TEXT_EXCERPT]
        reader_html = f"<pre>{html.escape(resp.text[:50_000])}</pre>"
        favicon_url = _default_favicon(final_url)

    return {
        "ok": True,
        "url": raw,
        "final_url": final_url,
        "title": title,
        "status_code": resp.status_code,
        "content_type": content_type,
        "frameable": frameable,
        "favicon_url": favicon_url,
        "reader_html": reader_html,
        "text_excerpt": text_excerpt,
    }
