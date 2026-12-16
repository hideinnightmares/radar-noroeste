from __future__ import annotations

import asyncio
import re
from bs4 import BeautifulSoup
import httpx

from backend.collectors.base import CollectorResult, RawJob, parse_spanish_date
from backend.config import HTTP_HEADERS
from backend.geo import LocalityDef

BASE_URL = "https://ar.computrabajo.com"


def _parse_articles(html: str, loc: LocalityDef) -> list[RawJob]:
    soup = BeautifulSoup(html, "html.parser")
    articles = soup.select("article.box_offer")
    results: list[RawJob] = []

    for art in articles:
        ext_id = (art.get("data-id") or art.get("id") or "").strip()
        link_el = art.select_one("h2 a.js-o-link")
        if not link_el:
            continue

        title = link_el.get_text(" ", strip=True)
        href = (link_el.get("href") or "").split("#")[0].strip()
        if not title or not href:
            continue
        full_url = href if href.startswith("http") else f"{BASE_URL}{href}"

        company = "Empresa confidencial"
        comp_link = art.select_one("a[offer-grid-article-company-url]")
        if comp_link:
            company = comp_link.get_text(" ", strip=True) or company
        else:
            comp_p = art.select_one("p.dFlex")
            if comp_p:
                raw_text = comp_p.get_text(" ", strip=True)
                raw_text = re.sub(r"^\d+[.,]\d+\s*", "", raw_text).strip()
                if raw_text:
                    company = raw_text

        raw_loc = f"{loc.display_name}, Buenos Aires-GBA"
        for p in art.select("p.fs16.fc_base"):
            classes = p.get("class") or []
            if "dFlex" in classes:
                continue
            txt = p.get_text(" ", strip=True)
            if txt:
                raw_loc = txt
                break

        modality = None
        salary = None
        meta_div = art.select_one("div.fs13.mt15")
        if meta_div:
            for sp in meta_div.select("span.dIB"):
                sp_txt = sp.get_text(" ", strip=True)
                if not sp_txt:
                    continue
                low = sp_txt.lower()
                if "$" in sp_txt or "ars" in low or "mensual" in low:
                    salary = sp_txt
                elif any(k in low for k in ("presencial", "remoto", "híbrido", "hibrido", "casa")):
                    modality = sp_txt

        date_el = art.select_one("p.fs13.fc_aux")
        pub_date = parse_spanish_date(date_el.get_text(" ", strip=True) if date_el else None)

        badges: list[str] = []
        if art.select_one(".fc_urgent"):
            badges.append("Urgente")
        if art.select_one(".fc_dest"):
            badges.append("Destacado")

        results.append(
            RawJob(
                source="computrabajo",
                source_label="Computrabajo",
                external_id=ext_id or full_url,
                title=title,
                company=company,
                raw_location=raw_loc,
                url=full_url,
                description="",
                modality=modality,
                salary=salary,
                published_at=pub_date,
                badges=badges,
                hint_locality=loc,
            )
        )

    return results


async def collect_computrabajo(
    localities: list[LocalityDef],
    max_pages_per_locality: int = 2,
) -> CollectorResult:
    """Collect real live postings from Computrabajo Argentina using verified city slugs."""
    target_locs = [loc for loc in localities if loc.computrabajo_path]
    if not target_locs:
        return CollectorResult(
            source="computrabajo",
            source_label="Computrabajo",
            status="ok",
            message="Sin localidades habilitadas para Computrabajo.",
        )

    sem = asyncio.Semaphore(3)
    errors: list[str] = []

    async def _fetch_locality(client: httpx.AsyncClient, loc: LocalityDef) -> list[RawJob]:
        loc_jobs: list[RawJob] = []
        seen_local: set[str] = set()
        async with sem:
            for page in range(1, max_pages_per_locality + 1):
                url = f"{BASE_URL}/{loc.computrabajo_path}"
                if page > 1:
                    url += f"?p={page}"
                try:
                    resp = await client.get(url)
                    if resp.status_code in (403, 429):
                        errors.append(f"HTTP {resp.status_code} en {loc.display_name}")
                        break
                    if resp.status_code != 200:
                        break
                    html = resp.text
                except Exception as exc:
                    errors.append(f"{loc.display_name}: {type(exc).__name__}")
                    break

                parsed = _parse_articles(html, loc)
                if not parsed:
                    break

                added = 0
                for j in parsed:
                    if j.external_id not in seen_local:
                        seen_local.add(j.external_id)
                        loc_jobs.append(j)
                        added += 1

                if len(parsed) < 20 or added == 0:
                    break
                await asyncio.sleep(0.18)
        return loc_jobs

    async with httpx.AsyncClient(timeout=15.0, headers=HTTP_HEADERS, follow_redirects=True) as client:
        batches = await asyncio.gather(*(_fetch_locality(client, loc) for loc in target_locs))

    jobs: list[RawJob] = []
    seen_ids: set[str] = set()
    for batch in batches:
        for j in batch:
            if j.external_id not in seen_ids:
                seen_ids.add(j.external_id)
                jobs.append(j)

    if not jobs and errors:
        return CollectorResult(
            source="computrabajo",
            source_label="Computrabajo",
            status="error",
            message=f"Computrabajo devolvió errores ({'; '.join(errors[:2])}).",
        )

    return CollectorResult(
        source="computrabajo",
        source_label="Computrabajo",
        status="ok",
        message=f"{len(jobs)} avisos leídos en {len(target_locs)} localidades.",
        fetched=len(jobs),
        jobs=jobs,
    )
