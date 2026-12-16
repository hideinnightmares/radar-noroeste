from __future__ import annotations

import asyncio
import math
from typing import Any

from backend.collectors.base import CollectorResult, RawJob, clean_html_snippet, parse_spanish_date


def _safe_str(val: Any) -> str:
    if val is None:
        return ""
    if isinstance(val, float) and math.isnan(val):
        return ""
    s = str(val).strip()
    return "" if s.lower() in ("nan", "none", "nat") else s


def _run_linkedin_sync(locations: list[str]) -> tuple[list[RawJob], bool, str]:
    from jobspy import scrape_jobs

    jobs: list[RawJob] = []
    seen_urls: set[str] = set()
    rate_limited = False
    err_msg = ""

    for loc_query in locations:
        try:
            df = scrape_jobs(
                site_name=["linkedin"],
                location=loc_query,
                results_wanted=20,
                hours_old=336,
            )
        except Exception as exc:
            msg = str(exc)
            if "429" in msg:
                rate_limited = True
            err_msg = msg
            continue

        if df is None or len(df) == 0:
            continue

        for _, row in df.iterrows():
            url = _safe_str(row.get("job_url"))
            title = _safe_str(row.get("title"))
            if not title or not url or url in seen_urls:
                continue
            seen_urls.add(url)

            jobs.append(
                RawJob(
                    source="linkedin",
                    source_label="LinkedIn",
                    external_id=_safe_str(row.get("id")) or url,
                    title=title,
                    company=_safe_str(row.get("company")) or "Empresa confidencial",
                    raw_location=_safe_str(row.get("location")),
                    url=url,
                    description=clean_html_snippet(_safe_str(row.get("description"))),
                    modality="Remoto" if row.get("is_remote") is True else None,
                    work_type=_safe_str(row.get("job_type")) or None,
                    company_logo=_safe_str(row.get("company_logo")) or None,
                    published_at=parse_spanish_date(row.get("date_posted")),
                )
            )

    return jobs, rate_limited, err_msg


async def collect_linkedin(enabled_zone_groups: dict[str, bool]) -> CollectorResult:
    """Optional LinkedIn direct collector via python-jobspy with graceful 429 handling."""
    locations: list[str] = []
    if enabled_zone_groups.get("san_miguel", True):
        locations.append("San Miguel, Buenos Aires, Argentina")
    if enabled_zone_groups.get("pilar", True):
        locations.append("Pilar, Buenos Aires, Argentina")
    if enabled_zone_groups.get("moreno", True):
        locations.append("Moreno, Buenos Aires, Argentina")

    if not locations:
        return CollectorResult(
            source="linkedin",
            source_label="LinkedIn",
            status="ok",
            message="Sin zonas habilitadas para LinkedIn.",
        )

    jobs, rate_limited, err_msg = await asyncio.to_thread(_run_linkedin_sync, locations)

    if not jobs:
        return CollectorResult(
            source="linkedin",
            source_label="LinkedIn",
            status="rate_limited" if rate_limited or not err_msg else "error",
            message=(
                "LinkedIn limitó la consulta directa (429). "
                "Recomendación: activá Google Jobs (SerpApi) para recibir avisos de LinkedIn sin bloqueos."
            ),
        )

    return CollectorResult(
        source="linkedin",
        source_label="LinkedIn",
        status="ok",
        message=f"{len(jobs)} avisos leídos desde LinkedIn.",
        fetched=len(jobs),
        jobs=jobs,
    )
