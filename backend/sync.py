from __future__ import annotations

import asyncio
from datetime import datetime, timezone
from typing import Any, Coroutine

from backend.collectors.base import CollectorResult
from backend.collectors.computrabajo import collect_computrabajo
from backend.collectors.google_jobs import collect_google_jobs
from backend.collectors.indeed import collect_indeed
from backend.collectors.jobint import collect_jobint
from backend.collectors.linkedin import collect_linkedin
from backend.database import (
    clear_previous_new_flags,
    finish_sync_run,
    get_settings,
    start_sync_run,
    upsert_job,
)
from backend.dedup import compute_fingerprint
from backend.geo import classify_location, get_localities_for_groups


class SyncManager:
    def __init__(self) -> None:
        self._lock = asyncio.Lock()
        self.running: bool = False
        self.current_sync_id: int | None = None
        self.started_at: str | None = None
        self.progress: dict[str, dict[str, Any]] = {}

    def get_live_state(self) -> dict[str, Any]:
        return {
            "running": self.running,
            "sync_id": self.current_sync_id,
            "started_at": self.started_at,
            "progress": self.progress,
        }

    async def run_sync(self) -> dict[str, Any]:
        if self._lock.locked():
            return {"already_running": True, **self.get_live_state()}

        async with self._lock:
            self.running = True
            self.started_at = datetime.now(timezone.utc).isoformat(timespec="seconds")
            sync_id = start_sync_run()
            self.current_sync_id = sync_id

            settings = get_settings()
            enabled_sources: dict[str, bool] = settings.get("enabled_sources", {})
            enabled_zones: dict[str, bool] = settings.get("enabled_zone_groups", {})
            localities = get_localities_for_groups(enabled_zones)

            source_labels = {
                "bumeran": "Bumeran",
                "zonajobs": "ZonaJobs",
                "computrabajo": "Computrabajo",
                "indeed": "Indeed",
                "google_jobs": "Google Jobs",
                "linkedin": "LinkedIn",
            }

            self.progress = {}
            tasks: list[tuple[str, Coroutine[Any, Any, CollectorResult]]] = []

            for key, label in source_labels.items():
                if not enabled_sources.get(key, False):
                    self.progress[key] = {
                        "label": label,
                        "status": "disabled",
                        "message": "Desactivado en configuración.",
                        "fetched": 0,
                        "matched": 0,
                    }
                    continue

                self.progress[key] = {
                    "label": label,
                    "status": "running",
                    "message": "Consultando avisos...",
                    "fetched": 0,
                    "matched": 0,
                }

                if key in ("bumeran", "zonajobs"):
                    tasks.append((key, collect_jobint(key, localities)))
                elif key == "computrabajo":
                    tasks.append((key, collect_computrabajo(localities)))
                elif key == "indeed":
                    tasks.append((key, collect_indeed(enabled_zones)))
                elif key == "google_jobs":
                    tasks.append(
                        (
                            key,
                            collect_google_jobs(
                                settings.get("serpapi_key", ""),
                                settings.get("google_jobs_queries", []),
                            ),
                        )
                    )
                elif key == "linkedin":
                    tasks.append((key, collect_linkedin(enabled_zones)))

            async def _run_one(key: str, coro: Coroutine[Any, Any, CollectorResult]) -> CollectorResult:
                try:
                    res = await coro
                except Exception as exc:
                    res = CollectorResult(
                        source=key,
                        source_label=source_labels[key],
                        status="error",
                        message=f"Error inesperado: {type(exc).__name__}",
                    )
                self.progress[key] = {
                    "label": res.source_label,
                    "status": res.status,
                    "message": res.message,
                    "fetched": res.fetched,
                    "matched": 0,
                }
                return res

            results: list[CollectorResult] = []
            if tasks:
                results = await asyncio.gather(*(_run_one(k, c) for k, c in tasks))

            # Clear previous "new" highlight only if we actually fetched at least 1 valid job
            total_fetched = sum(r.fetched for r in results)
            total_matched_geo = 0
            new_jobs_count = 0
            updated_jobs_count = 0

            if total_fetched > 0:
                clear_previous_new_flags(sync_id)

            for res in results:
                matched_for_source = 0
                for raw in res.jobs:
                    classified = classify_location(
                        raw.raw_location,
                        title=raw.title,
                        description=raw.description,
                        hint_locality=raw.hint_locality,
                    )
                    if classified is None:
                        continue

                    display_loc, zone_group = classified
                    if not enabled_zones.get(zone_group, False):
                        continue

                    matched_for_source += 1
                    total_matched_geo += 1

                    fp = compute_fingerprint(raw.title, raw.company, zone_group)
                    is_new, _ = upsert_job(
                        {
                            "fingerprint": fp,
                            "title": raw.title,
                            "company": raw.company,
                            "company_logo": raw.company_logo,
                            "locality": display_loc,
                            "zone_group": zone_group,
                            "raw_location": raw.raw_location,
                            "modality": raw.modality,
                            "work_type": raw.work_type,
                            "salary": raw.salary,
                            "description": raw.description,
                            "url": raw.url,
                            "source": raw.source,
                            "source_label": raw.source_label,
                            "via": raw.via,
                            "external_id": raw.external_id,
                            "badges": raw.badges,
                            "published_at": raw.published_at,
                        },
                        sync_id=sync_id,
                    )
                    if is_new:
                        new_jobs_count += 1
                    else:
                        updated_jobs_count += 1

                self.progress[res.source]["matched"] = matched_for_source

            final_status = "ok"
            finish_sync_run(
                sync_id=sync_id,
                status=final_status,
                total_fetched=total_fetched,
                total_matched_geo=total_matched_geo,
                new_jobs=new_jobs_count,
                updated_jobs=updated_jobs_count,
                source_stats=self.progress,
            )

            self.running = False
            return {
                "already_running": False,
                "sync_id": sync_id,
                "total_fetched": total_fetched,
                "total_matched_geo": total_matched_geo,
                "new_jobs": new_jobs_count,
                "updated_jobs": updated_jobs_count,
                "source_stats": self.progress,
            }


sync_manager = SyncManager()
