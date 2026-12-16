from __future__ import annotations

import httpx

from backend.collectors.base import CollectorResult, RawJob, clean_html_snippet, parse_spanish_date

SERPAPI_ENDPOINT = "https://serpapi.com/search.json"


async def collect_google_jobs(
    api_key: str,
    queries: list[str],
) -> CollectorResult:
    """
    Collect jobs from Google Jobs via the official SerpApi REST API.
    Google Jobs aggregates LinkedIn, Indeed, Bumeran, ZonaJobs, Computrabajo, Glassdoor, etc.
    """
    key = (api_key or "").strip()
    if not key:
        return CollectorResult(
            source="google_jobs",
            source_label="Google Jobs",
            status="needs_api_key",
            message="Agregá tu clave gratuita de SerpApi en Configuración para activar Google Jobs (incluye LinkedIn, Glassdoor y más).",
        )

    active_queries = [q.strip() for q in (queries or []) if q and q.strip()]
    if not active_queries:
        active_queries = [
            "empleos en San Miguel Buenos Aires",
            "empleos en Bella Vista Buenos Aires",
            "empleos en Pilar Buenos Aires",
        ]

    jobs: list[RawJob] = []
    seen_ids: set[str] = set()
    errors: list[str] = []

    async with httpx.AsyncClient(timeout=20.0) as client:
        for query in active_queries:
            params = {
                "engine": "google_jobs",
                "q": query,
                "hl": "es",
                "gl": "ar",
                "api_key": key,
            }
            try:
                resp = await client.get(SERPAPI_ENDPOINT, params=params)
                data = resp.json()
                if resp.status_code == 401 or "Invalid API key" in str(data.get("error", "")):
                    return CollectorResult(
                        source="google_jobs",
                        source_label="Google Jobs",
                        status="error",
                        message="Clave de SerpApi inválida. Revisala en Configuración.",
                    )
                if resp.status_code != 200 or data.get("error"):
                    errors.append(str(data.get("error") or f"HTTP {resp.status_code}"))
                    continue
            except Exception as exc:
                errors.append(f"{type(exc).__name__}: {exc}")
                continue

            for item in data.get("jobs_results") or []:
                ext_id = str(item.get("job_id") or "")
                title = (item.get("title") or "").strip()
                if not title:
                    continue

                apply_opts = item.get("apply_options") or []
                url = ""
                if apply_opts and isinstance(apply_opts[0], dict):
                    url = (apply_opts[0].get("link") or "").strip()
                if not url:
                    url = (item.get("share_link") or "").strip()
                if not url:
                    continue

                dedup_key = ext_id or url
                if dedup_key in seen_ids:
                    continue
                seen_ids.add(dedup_key)

                company = (item.get("company_name") or "").strip() or "Empresa confidencial"
                raw_loc = (item.get("location") or "").strip()
                via = (item.get("via") or "").strip() or None
                ext = item.get("detected_extensions") or {}

                modality = None
                if ext.get("work_from_home"):
                    modality = "Remoto"
                work_type = ext.get("schedule_type") or None
                salary = ext.get("salary") or None
                pub_date = parse_spanish_date(ext.get("posted_at"))

                jobs.append(
                    RawJob(
                        source="google_jobs",
                        source_label="Google Jobs",
                        external_id=dedup_key,
                        title=title,
                        company=company,
                        raw_location=raw_loc,
                        url=url,
                        description=clean_html_snippet(item.get("description")),
                        modality=modality,
                        work_type=work_type,
                        salary=salary,
                        company_logo=item.get("thumbnail") or None,
                        published_at=pub_date,
                        via=via,
                    )
                )

    if not jobs and errors:
        return CollectorResult(
            source="google_jobs",
            source_label="Google Jobs",
            status="error",
            message=f"Error al consultar SerpApi ({errors[0]}).",
        )

    return CollectorResult(
        source="google_jobs",
        source_label="Google Jobs",
        status="ok",
        message=f"{len(jobs)} avisos obtenidos vía Google Jobs ({len(active_queries)} consultas).",
        fetched=len(jobs),
        jobs=jobs,
    )


async def test_serpapi_key(api_key: str) -> dict[str, str | bool | int]:
    key = (api_key or "").strip()
    if not key:
        return {"ok": False, "message": "Ingresá una clave de SerpApi para probarla."}
    try:
        async with httpx.AsyncClient(timeout=12.0) as client:
            resp = await client.get(
                "https://serpapi.com/account.json",
                params={"api_key": key},
            )
            data = resp.json()
            if resp.status_code != 200 or data.get("error"):
                return {
                    "ok": False,
                    "message": str(data.get("error") or "Clave inválida."),
                }
            left = data.get("total_searches_left", 0)
            plan = data.get("plan_name", "Free")
            return {
                "ok": True,
                "searches_left": left,
                "message": f"Conectado ({plan}). Te quedan {left} búsquedas este mes.",
            }
    except Exception as exc:
        return {"ok": False, "message": f"Error de conexión: {exc}"}
