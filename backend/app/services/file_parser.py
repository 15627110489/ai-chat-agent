"""Attachment parsing for multimodal images, PDF, Word (.docx), Excel (.xlsx), and text/code files."""

from __future__ import annotations

import base64
import io
from pathlib import Path

from pypdf import PdfReader

TEXT_EXTENSIONS = {
    ".txt", ".md", ".markdown", ".csv", ".tsv", ".json", ".yaml", ".yml",
    ".xml", ".html", ".htm", ".css", ".js", ".jsx", ".ts", ".tsx", ".py",
    ".java", ".go", ".rs", ".c", ".cpp", ".h", ".hpp", ".cs", ".rb", ".php",
    ".sh", ".ps1", ".sql", ".toml", ".ini", ".cfg", ".log", ".env",
}

IMAGE_EXTENSIONS = {".png", ".jpg", ".jpeg", ".gif", ".webp", ".bmp"}

MAX_EXTRACTED_CHARS = 80_000


def is_image_file(filename: str, mime_type: str) -> bool:
    if mime_type.startswith("image/"):
        return True
    return Path(filename).suffix.lower() in IMAGE_EXTENSIONS


def extract_text_from_bytes(filename: str, mime_type: str, data: bytes) -> str:
    """Extract readable text from PDF, DOCX, XLSX, plain text, CSV, JSON, or source code files."""
    if is_image_file(filename, mime_type):
        return ""

    ext = Path(filename).suffix.lower()
    if ext == ".pdf" or mime_type == "application/pdf":
        try:
            reader = PdfReader(io.BytesIO(data))
            pages = [page.extract_text() or "" for page in reader.pages]
            text = "\n\n".join(p.strip() for p in pages if p.strip())
            return text[:MAX_EXTRACTED_CHARS]
        except Exception as exc:
            return f"[PDF 解析失败: {exc}]"

    if ext == ".docx":
        try:
            import docx

            doc = docx.Document(io.BytesIO(data))
            lines = [p.text.strip() for p in doc.paragraphs if p.text.strip()]
            for table in doc.tables:
                for row in table.rows:
                    cells = [c.text.strip().replace("\n", " ") for c in row.cells]
                    if any(cells):
                        lines.append(" | ".join(cells))
            return "\n".join(lines)[:MAX_EXTRACTED_CHARS]
        except Exception as exc:
            return f"[Word 解析失败: {exc}]"

    if ext in (".xlsx", ".xlsm"):
        try:
            import openpyxl

            wb = openpyxl.load_workbook(io.BytesIO(data), read_only=True, data_only=True)
            sections: list[str] = []
            for sheet_name in wb.sheetnames[:10]:
                ws = wb[sheet_name]
                rows_txt: list[str] = [f"### Sheet: {sheet_name}"]
                for idx, row in enumerate(ws.iter_rows(values_only=True)):
                    if idx >= 300:
                        rows_txt.append("... (truncated)")
                        break
                    vals = ["" if v is None else str(v) for v in row]
                    if any(vals):
                        rows_txt.append(" | ".join(vals))
                sections.append("\n".join(rows_txt))
            return "\n\n".join(sections)[:MAX_EXTRACTED_CHARS]
        except Exception as exc:
            return f"[Excel 解析失败: {exc}]"

    if mime_type.startswith("text/") or ext in TEXT_EXTENSIONS:
        for encoding in ("utf-8", "utf-8-sig", "gb18030", "latin-1"):
            try:
                return data.decode(encoding)[:MAX_EXTRACTED_CHARS]
            except UnicodeDecodeError:
                continue

    return ""


def image_file_to_data_url(path: Path, mime_type: str) -> str:
    """Encode a local image file as a base64 data URL for Vision models."""
    raw = path.read_bytes()
    b64 = base64.b64encode(raw).decode("ascii")
    mt = mime_type if mime_type.startswith("image/") else "image/png"
    return f"data:{mt};base64,{b64}"
