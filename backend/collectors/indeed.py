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


def _run_indeed_sync(locations: list[str]) -> tuple[list[RawJob], list[str]]:
    from jobspy import scrape_jobs

    jobs: list[RawJob] = []
    seen_urls: set[str] = set()
    errors: list[str] = []

    for loc_query in locations:
        try:
            df = scrape_jobs(
                site_name=["indeed"],
                location=loc_query,
                distance=10,
                country_indeed="Argentina",
                results_wanted=30,
                hours_old=336,  # últimos 14 días
            )
        except Exception as exc:
            errors.append(f"{loc_query}: {type(exc).__name__}")
            continue

        if df is None or len(df) == 0:
            continue

        for _, row in df.iterrows():
            url = _safe_str(row.get("job_url_direct")) or _safe_str(row.get("job_url"))
            title = _safe_str(row.get("title"))
            if not title or not url or url in seen_urls:
                continue
            seen_urls.add(url)

            company = _safe_str(row.get("company")) or "Empresa confidencial"
            raw_loc = _safe_str(row.get("location"))
            desc = clean_html_snippet(_safe_str(row.get("description")))
            pub_date = parse_spanish_date(row.get("date_posted"))

            is_remote = row.get("is_remote")
            modality = "Remoto" if is_remote is True else None
            work_type = _safe_str(row.get("job_type")) or None

            # Salary formatting if present
            salary = None
            min_amt = row.get("min_amount")
            max_amt = row.get("max_amount")
            currency = _safe_str(row.get("currency")) or "ARS"
            if min_amt and not (isinstance(min_amt, float) and math.isnan(min_amt)):
                if max_amt and not (isinstance(max_amt, float) and math.isnan(max_amt)):
                    salary = f"{currency} {int(min_amt):,} - {int(max_amt):,}".replace(",", ".")
                else:
                    salary = f"{currency} {int(min_amt):,}".replace(",", ".")

            jobs.append(
                RawJob(
                    source="indeed",
                    source_label="Indeed",
                    external_id=_safe_str(row.get("id")) or url,
                    title=title,
                    company=company,
                    raw_location=raw_loc,
                    url=url,
                    description=desc,
                    modality=modality,
                    work_type=work_type,
                    salary=salary,
                    company_logo=_safe_str(row.get("company_logo")) or None,
                    published_at=pub_date,
                )
            )

    return jobs, errors


async def collect_indeed(enabled_zone_groups: dict[str, bool]) -> CollectorResult:
    """Collect real live postings from Indeed Argentina using python-jobspy."""
    locations: list[str] = []
    if enabled_zone_groups.get("san_miguel", True):
        locations.append("San Miguel, Buenos Aires")
        locations.append("Bella Vista, Buenos Aires")
    if enabled_zone_groups.get("pilar", True):
        locations.append("Pilar, Buenos Aires")
    if enabled_zone_groups.get("moreno", True):
        locations.append("Moreno, Buenos Aires")
    if enabled_zone_groups.get("alrededores", True):
        locations.append("Tortuguitas, Buenos Aires")

    if not locations:
        return CollectorResult(
            source="indeed",
            source_label="Indeed",
            status="ok",
            message="Sin zonas habilitadas para Indeed.",
        )

    jobs, errors = await asyncio.to_thread(_run_indeed_sync, locations)

    if not jobs and errors:
        return CollectorResult(
            source="indeed",
            source_label="Indeed",
            status="error",
            message=f"No se pudo consultar Indeed ({'; '.join(errors[:2])}).",
        )

    return CollectorResult(
        source="indeed",
        source_label="Indeed",
        status="ok",
        message=f"{len(jobs)} avisos leídos en {len(locations)} búsquedas locales.",
        fetched=len(jobs),
        jobs=jobs,
    )
