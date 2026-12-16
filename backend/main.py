from __future__ import annotations

import asyncio
import csv
import io
from contextlib import asynccontextmanager
from typing import Any, Optional

from fastapi import FastAPI, HTTPException, Query
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, StreamingResponse
from fastapi.staticfiles import StaticFiles
from pydantic import BaseModel

from backend.collectors.google_jobs import test_serpapi_key
from backend.config import FRONTEND_DIST_DIR
from backend.database import (
    get_latest_sync,
    get_settings,
    get_stats,
    init_db,
    query_jobs,
    update_job_user_state,
    update_settings,
)
from backend.geo import ZONE_GROUP_META
from backend.sync import sync_manager

SOURCES_META = [
    {
        "id": "bumeran",
        "label": "Bumeran",
        "mode": "direct",
        "description": "API pública con filtro exacto por localidad en GBA Noroeste y Pilar.",
    },
    {
        "id": "zonajobs",
        "label": "ZonaJobs",
        "mode": "direct",
        "description": "API pública con filtro exacto por localidad en San Miguel, Bella Vista y Pilar.",
    },
    {
        "id": "computrabajo",
        "label": "Computrabajo",
        "mode": "direct",
        "description": "Lectura directa de listados oficiales por localidad de Buenos Aires y GBA.",
    },
    {
        "id": "indeed",
        "label": "Indeed",
        "mode": "direct",
        "description": "Búsquedas en radio de 10 km alrededor de San Miguel, Bella Vista y Pilar.",
    },
    {
        "id": "google_jobs",
        "label": "Google Jobs",
        "mode": "serpapi",
        "description": "Indexa LinkedIn, Glassdoor, Indeed, Bumeran y portales locales vía SerpApi (plan gratuito).",
    },
    {
        "id": "linkedin",
        "label": "LinkedIn (directo)",
        "mode": "optional",
        "description": "Consulta directa opcional (suele limitar IP con 429; se recomienda usar Google Jobs).",
    },
]

QUICK_LINKS = [
    {
        "label": "Google Jobs · San Miguel",
        "category": "Google Jobs",
        "url": "https://www.google.com/search?q=empleos+en+San+Miguel+Buenos+Aires&ibp=htl;jobs",
    },
    {
        "label": "Google Jobs · Bella Vista",
        "category": "Google Jobs",
        "url": "https://www.google.com/search?q=empleos+en+Bella+Vista+Buenos+Aires&ibp=htl;jobs",
    },
    {
        "label": "Google Jobs · Pilar",
        "category": "Google Jobs",
        "url": "https://www.google.com/search?q=empleos+en+Pilar+Buenos+Aires&ibp=htl;jobs",
    },
    {
        "label": "Google Jobs · Moreno",
        "category": "Google Jobs",
        "url": "https://www.google.com/search?q=empleos+en+Moreno+Buenos+Aires&ibp=htl;jobs",
    },
    {
        "label": "LinkedIn · San Miguel (15 km)",
        "category": "LinkedIn",
        "url": "https://www.linkedin.com/jobs/search/?location=San%20Miguel%2C%20Buenos%20Aires%2C%20Argentina&distance=10&sortBy=DD",
    },
    {
        "label": "LinkedIn · Pilar y Parque Industrial",
        "category": "LinkedIn",
        "url": "https://www.linkedin.com/jobs/search/?location=Pilar%2C%20Buenos%20Aires%2C%20Argentina&distance=10&sortBy=DD",
    },
    {
        "label": "LinkedIn · Moreno",
        "category": "LinkedIn",
        "url": "https://www.linkedin.com/jobs/search/?location=Moreno%2C%20Buenos%20Aires%2C%20Argentina&distance=10&sortBy=DD",
    },
    {
        "label": "Oficina de Empleo · San Miguel",
        "category": "Municipal",
        "url": "https://www.msm.gov.ar/oficina-de-empleo/",
    },
    {
        "label": "Bolsa de Empleo · Pilar",
        "category": "Municipal",
        "url": "https://pilar.gov.ar/",
    },
]


async def _auto_sync_loop() -> None:
    while True:
        settings = get_settings()
        hours = int(settings.get("auto_sync_hours") or 6)
        if hours <= 0:
            await asyncio.sleep(300)
            continue
        await asyncio.sleep(max(hours, 1) * 3600)
        try:
            await sync_manager.run_sync()
        except Exception:
            pass


@asynccontextmanager
async def lifespan(app: FastAPI):
    init_db()
    bg_task = asyncio.create_task(_auto_sync_loop())
    try:
        yield
    finally:
        bg_task.cancel()


app = FastAPI(title="Radar de Empleos · Zona Noroeste", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


class JobUpdateBody(BaseModel):
    user_status: Optional[str] = None
    user_notes: Optional[str] = None


class SettingsUpdateBody(BaseModel):
    serpapi_key: Optional[str] = None
    auto_sync_hours: Optional[int] = None
    enabled_sources: Optional[dict[str, bool]] = None
    enabled_zone_groups: Optional[dict[str, bool]] = None
    google_jobs_queries: Optional[list[str]] = None
    excluded_keywords: Optional[list[str]] = None


class TestSerpApiBody(BaseModel):
    serpapi_key: Optional[str] = None


@app.get("/api/meta")
def api_meta() -> dict[str, Any]:
    return {
        "zones": ZONE_GROUP_META,
        "sources": SOURCES_META,
        "quick_links": QUICK_LINKS,
    }


@app.get("/api/stats")
def api_stats() -> dict[str, Any]:
    return get_stats()


@app.get("/api/jobs")
def api_jobs(
    q: str = Query(default=""),
    zone_group: str = Query(default=""),
    locality: str = Query(default=""),
    source: str = Query(default=""),
    modality: str = Query(default=""),
    status: str = Query(default="activos"),
    only_new: bool = Query(default=False),
    days: Optional[int] = Query(default=None),
    sort: str = Query(default="recientes"),
    limit: int = Query(default=80, ge=1, le=500),
    offset: int = Query(default=0, ge=0),
) -> dict[str, Any]:
    return query_jobs(
        q=q,
        zone_group=zone_group,
        locality=locality,
        source=source,
        modality=modality,
        status=status,
        only_new=only_new,
        days=days,
        sort=sort,
        limit=limit,
        offset=offset,
    )


@app.get("/api/jobs/export.csv")
def api_export_csv(
    status: str = Query(default="activos"),
    zone_group: str = Query(default=""),
    q: str = Query(default=""),
):
    data = query_jobs(status=status, zone_group=zone_group, q=q, limit=1000, offset=0)
    buf = io.StringIO()
    # UTF-8 BOM for clean Spanish characters in Excel
    buf.write("\ufeff")
    writer = csv.writer(buf)
    writer.writerow(
        [
            "Título",
            "Empresa",
            "Localidad",
            "Zona",
            "Modalidad",
            "Salario",
            "Publicado",
            "Estado",
            "Portales",
            "Link",
            "Notas",
        ]
    )
    for item in data["items"]:
        portals = ", ".join(s.get("source_label", "") for s in item.get("sources", []))
        writer.writerow(
            [
                item.get("title", ""),
                item.get("company", ""),
                item.get("locality", ""),
                item.get("zone_group", ""),
                item.get("modality") or "",
                item.get("salary") or "",
                item.get("published_at") or "",
                item.get("user_status") or "",
                portals,
                item.get("primary_url") or "",
                item.get("user_notes") or "",
            ]
        )

    buf.seek(0)
    return StreamingResponse(
        iter([buf.getvalue()]),
        media_type="text/csv; charset=utf-8",
        headers={"Content-Disposition": 'attachment; filename="empleos-zona-noroeste.csv"'},
    )


@app.patch("/api/jobs/{job_id}")
def api_update_job(job_id: int, body: JobUpdateBody) -> dict[str, Any]:
    updated = update_job_user_state(
        job_id,
        user_status=body.user_status,
        user_notes=body.user_notes,
    )
    if not updated:
        raise HTTPException(status_code=404, detail="Aviso no encontrado.")
    return updated


@app.post("/api/sync")
async def api_trigger_sync(wait: bool = Query(default=False)) -> dict[str, Any]:
    if sync_manager.running:
        return {"started": False, "already_running": True, **sync_manager.get_live_state()}
    if wait:
        res = await sync_manager.run_sync()
        return {"started": True, "completed": True, **res}

    asyncio.create_task(sync_manager.run_sync())
    await asyncio.sleep(0.05)
    return {"started": True, "completed": False, **sync_manager.get_live_state()}


@app.get("/api/sync/status")
def api_sync_status() -> dict[str, Any]:
    return {
        "live": sync_manager.get_live_state(),
        "latest": get_latest_sync(),
    }


def _sanitize_settings(settings: dict[str, Any]) -> dict[str, Any]:
    raw_key = str(settings.get("serpapi_key") or "").strip()
    masked = ""
    if raw_key:
        masked = f"{raw_key[:4]}••••••{raw_key[-4:]}" if len(raw_key) > 10 else "••••••••"
    return {
        **settings,
        "serpapi_key": "",
        "has_serpapi_key": bool(raw_key),
        "serpapi_key_preview": masked,
    }


@app.get("/api/settings")
def api_get_settings() -> dict[str, Any]:
    return _sanitize_settings(get_settings())


@app.put("/api/settings")
def api_put_settings(body: SettingsUpdateBody) -> dict[str, Any]:
    patch = body.model_dump(exclude_none=True)
    # Only overwrite serpapi_key if caller explicitly sent a non-empty string or "__CLEAR__"
    if "serpapi_key" in patch:
        val = (patch["serpapi_key"] or "").strip()
        if val == "__CLEAR__":
            patch["serpapi_key"] = ""
        elif val == "":
            del patch["serpapi_key"]
    updated = update_settings(patch)
    return _sanitize_settings(updated)


@app.post("/api/settings/test-serpapi")
async def api_test_serpapi(body: TestSerpApiBody) -> dict[str, Any]:
    key = (body.serpapi_key or "").strip()
    if not key:
        key = str(get_settings().get("serpapi_key") or "").strip()
    return await test_serpapi_key(key)


# Serve built React frontend if present
if FRONTEND_DIST_DIR.exists():
    assets_dir = FRONTEND_DIST_DIR / "assets"
    if assets_dir.exists():
        app.mount("/assets", StaticFiles(directory=assets_dir), name="assets")

    @app.get("/{full_path:path}")
    def serve_spa(full_path: str):
        candidate = FRONTEND_DIST_DIR / full_path
        if full_path and candidate.is_file():
            return FileResponse(candidate)
        return FileResponse(FRONTEND_DIST_DIR / "index.html")
