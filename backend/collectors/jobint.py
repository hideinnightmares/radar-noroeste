from __future__ import annotations

import asyncio
import httpx

from backend.collectors.base import CollectorResult, RawJob, clean_html_snippet, parse_spanish_date
from backend.config import HTTP_HEADERS
from backend.geo import LocalityDef

PORTAL_CONFIG = {
    "bumeran": {
        "label": "Bumeran",
        "domain": "www.bumeran.com.ar",
        "site_id": "BMAR",
    },
    "zonajobs": {
        "label": "ZonaJobs",
        "domain": "www.zonajobs.com.ar",
        "site_id": "ZJAR",
    },
}


async def collect_jobint(
    portal_key: str,
    localities: list[LocalityDef],
    max_pages_per_locality: int = 2,
) -> CollectorResult:
    """
    Collect real live postings from Bumeran or ZonaJobs using their public searchV2 endpoint
    filtered by exact Buenos Aires semantic locality IDs.
    """
    cfg = PORTAL_CONFIG[portal_key]
    domain = cfg["domain"]
    label = cfg["label"]

    target_locs = [loc for loc in localities if loc.bumeran_id]
    if not target_locs:
        return CollectorResult(
            source=portal_key,
            source_label=label,
            status="ok",
            message="Sin localidades habilitadas para este portal.",
        )

    headers = {
        **HTTP_HEADERS,
        "Accept": "application/json, text/plain, */*",
        "Content-Type": "application/json",
        "x-site-id": cfg["site_id"],
        "Referer": f"https://{domain}/",
        "Origin": f"https://{domain}",
    }

    sem = asyncio.Semaphore(2)
    errors: list[str] = []

    async def _fetch_locality(client: httpx.AsyncClient, loc: LocalityDef) -> list[RawJob]:
        loc_jobs: list[RawJob] = []
        async with sem:
            for page in range(max_pages_per_locality):
                url = f"https://{domain}/api/avisos/searchV2?pageSize=25&page={page}&sort=RECIENTES"
                payload = {"filtros": [{"id": "localidad", "value": loc.bumeran_id}]}
                try:
                    resp = await client.post(url, json=payload)
                    if resp.status_code == 429:
                        errors.append(f"Límite temporal en {loc.display_name}")
                        break
                    if resp.status_code != 200:
                        errors.append(f"HTTP {resp.status_code} en {loc.display_name}")
                        break
                    data = resp.json()
                except Exception as exc:
                    errors.append(f"{loc.display_name}: {type(exc).__name__}")
                    break

                items = data.get("content") or []
                if not items:
                    break

                for item in items:
                    ext_id = str(item.get("id") or "")
                    title = (item.get("titulo") or "").strip()
                    if not ext_id or not title:
                        continue

                    company = (item.get("empresa") or "").strip()
                    if item.get("confidencial") or not company:
                        company = "Empresa confidencial"

                    raw_loc = (item.get("localizacion") or f"{loc.display_name}, Buenos Aires").strip()
                    modality = (item.get("modalidadTrabajo") or "").strip() or None
                    work_type = (item.get("tipoTrabajo") or "").strip() or None
                    pub_date = parse_spanish_date(
                        item.get("fechaPublicacion") or item.get("fechaHoraPublicacion")
                    )

                    badges: list[str] = []
                    if item.get("postulacionRapida"):
                        badges.append("Postulación rápida")
                    if item.get("planPublicacion") and "destacad" in str(item.get("planPublicacion")).lower():
                        badges.append("Destacado")

                    loc_jobs.append(
                        RawJob(
                            source=portal_key,
                            source_label=label,
                            external_id=ext_id,
                            title=title,
                            company=company,
                            raw_location=raw_loc,
                            url=f"https://{domain}/empleos/aviso-{ext_id}.html",
                            description=clean_html_snippet(item.get("detalle")),
                            modality=modality,
                            work_type=work_type,
                            company_logo=item.get("logoURL") or None,
                            published_at=pub_date,
                            badges=badges,
                            hint_locality=loc,
                        )
                    )

                total = int(data.get("total") or 0)
                if (page + 1) * 25 >= total:
                    break
                await asyncio.sleep(0.25)
            await asyncio.sleep(0.15)
        return loc_jobs

    async with httpx.AsyncClient(timeout=15.0, headers=headers, follow_redirects=True) as client:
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
            source=portal_key,
            source_label=label,
            status="error",
            message=f"No se pudieron obtener avisos ({'; '.join(errors[:2])}).",
        )

    msg = f"{len(jobs)} avisos leídos en {len(target_locs)} localidades."
    if errors:
        msg += f" ({len(errors)} avisos parciales)"
    return CollectorResult(
        source=portal_key,
        source_label=label,
        status="ok",
        message=msg,
        fetched=len(jobs),
        jobs=jobs,
    )
