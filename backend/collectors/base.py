from __future__ import annotations

import re
from dataclasses import dataclass, field
from datetime import date, datetime, timedelta
from typing import Optional

from backend.geo import LocalityDef


@dataclass
class RawJob:
    source: str                 # bumeran | zonajobs | computrabajo | indeed | google_jobs | linkedin
    source_label: str           # Human-friendly name ("Bumeran", "Google Jobs", etc.)
    external_id: str
    title: str
    company: str
    raw_location: str
    url: str
    description: str = ""
    modality: Optional[str] = None
    work_type: Optional[str] = None
    salary: Optional[str] = None
    company_logo: Optional[str] = None
    published_at: Optional[str] = None  # YYYY-MM-DD
    via: Optional[str] = None           # e.g., "vía LinkedIn" from Google Jobs
    badges: list[str] = field(default_factory=list)
    hint_locality: Optional[LocalityDef] = None


@dataclass
class CollectorResult:
    source: str
    source_label: str
    status: str  # ok | needs_api_key | rate_limited | disabled | error
    message: str
    fetched: int = 0
    jobs: list[RawJob] = field(default_factory=list)


def parse_spanish_date(raw: str | date | datetime | None) -> str:
    """Normalize diverse date strings (Spanish relative, English relative, DD-MM-YYYY, ISO) into YYYY-MM-DD."""
    today = date.today()
    if raw is None:
        return today.isoformat()
    if isinstance(raw, datetime):
        return raw.date().isoformat()
    if isinstance(raw, date):
        return raw.isoformat()

    text = str(raw).strip()
    if not text or text.lower() in ("nan", "none", "nat"):
        return today.isoformat()

    # ISO YYYY-MM-DD
    m = re.match(r"^(\d{4})-(\d{2})-(\d{2})", text)
    if m:
        return f"{m.group(1)}-{m.group(2)}-{m.group(3)}"

    # DD-MM-YYYY or DD/MM/YYYY
    m = re.match(r"^(\d{1,2})[-/](\d{1,2})[-/](\d{4})", text)
    if m:
        d, mo, y = int(m.group(1)), int(m.group(2)), int(m.group(3))
        try:
            return date(y, mo, d).isoformat()
        except ValueError:
            pass

    low = text.lower()
    if any(k in low for k in ("hoy", "hora", "horas", "minuto", "minutos", "just", "hour", "hours", "today", "recien", "recién", "actualizado")):
        return today.isoformat()
    if "ayer" in low or "yesterday" in low:
        return (today - timedelta(days=1)).isoformat()

    # "Hace 3 días" / "3 days ago"
    m = re.search(r"(\d+)\s*(?:dia|días|dias|day|days)", low)
    if m:
        days_ago = min(int(m.group(1)), 90)
        return (today - timedelta(days=days_ago)).isoformat()

    # "Hace 2 semanas" / "2 weeks ago"
    m = re.search(r"(\d+)\s*(?:semana|semanas|week|weeks)", low)
    if m:
        days_ago = min(int(m.group(1)) * 7, 90)
        return (today - timedelta(days=days_ago)).isoformat()

    # "Hace 1 mes" / "Más de 30 días" / "1 month ago"
    m = re.search(r"(\d+)\s*(?:mes|meses|month|months)", low)
    if m:
        days_ago = min(int(m.group(1)) * 30, 90)
        return (today - timedelta(days=days_ago)).isoformat()
    if "30" in low and ("mas" in low or "más" in low or "+" in low):
        return (today - timedelta(days=35)).isoformat()

    return today.isoformat()


def clean_html_snippet(text: str | None, max_len: int = 2400) -> str:
    if not text:
        return ""
    cleaned = re.sub(r"<br\s*/?>", "\n", str(text), flags=re.I)
    cleaned = re.sub(r"</p>|</li>|</div>", "\n", cleaned, flags=re.I)
    cleaned = re.sub(r"<[^>]+>", " ", cleaned)
    # Strip markdown artifacts produced by python-jobspy / markdownify (e.g. **bold**, \*bullet, \#)
    cleaned = re.sub(r"\\([*_#\-~`])", r"\1", cleaned)
    cleaned = re.sub(r"\*\*(.*?)\*\*", r"\1", cleaned)
    cleaned = re.sub(r"__(.*?)__", r"\1", cleaned)
    cleaned = re.sub(r"(?m)^\s*#{1,6}\s+", "", cleaned)
    cleaned = re.sub(r"(?m)^\s*\*\s+", "• ", cleaned)
    cleaned = re.sub(r"[ \t]+", " ", cleaned)
    cleaned = re.sub(r"\n{3,}", "\n\n", cleaned).strip()
    if len(cleaned) > max_len:
        cleaned = cleaned[:max_len].rstrip() + "..."
    return cleaned
