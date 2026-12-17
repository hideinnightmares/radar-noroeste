from __future__ import annotations

import argparse
import asyncio
import json
import os
import sys
from datetime import datetime, timedelta, timezone
from pathlib import Path
from typing import Any

ROOT_DIR = Path(__file__).resolve().parent.parent
if str(ROOT_DIR) not in sys.path:
    sys.path.insert(0, str(ROOT_DIR))

from backend.collectors.base import CollectorResult
from backend.collectors.computrabajo import collect_computrabajo
from backend.collectors.google_jobs import collect_google_jobs
from backend.collectors.indeed import collect_indeed
from backend.collectors.jobint import collect_jobint
from backend.config import DEFAULT_SETTINGS
from backend.database import get_latest_sync, init_db, query_jobs
from backend.dedup import compute_fingerprint
from backend.geo import ZONE_GROUP_META, classify_location, get_localities_for_groups
from backend.main import QUICK_LINKS, SOURCES_META

DEFAULT_OUTPUT = ROOT_DIR / "frontend" / "public" / "data" / "jobs.json"
MAX_JOB_AGE_DAYS = 21


def utc_now() -> datetime:
    return datetime.now(timezone.utc)


def utc_now_iso() -> str:
    return utc_now().isoformat(timespec="seconds")


def load_previous_snapshot(path: Path) -> tuple[dict[str, dict[str, Any]], dict[str, dict[str, Any]]]:
    if not path.is_file():
        return {}, {}
    try:
        payload = json.loads(path.read_text(encoding="utf-8"))
        items = payload.get("jobs") or []
        jobs_map = {
            str(item["fingerprint"]): item
            for item in items
            if isinstance(item, dict) and item.get("fingerprint")
        }
        prev_stats = payload.get("source_stats") or {}
        return jobs_map, prev_stats if isinstance(prev_stats, dict) else {}
    except Exception:
        return {}, {}


def is_within_retention(iso_ts: str | None, cutoff: datetime) -> bool:
    if not iso_ts:
        return True
    try:
        dt = datetime.fromisoformat(iso_ts.replace("Z", "+00:00"))
        if dt.tzinfo is None:
            dt = dt.replace(tzinfo=timezone.utc)
        return dt >= cutoff
    except Exception:
        return True


def merge_job(
    existing: dict[str, Any] | None,
    incoming: dict[str, Any],
    now_iso: str,
    was_known_before_run: bool,
) -> dict[str, Any]:
    new_source_entry = {
        "source": incoming["source"],
        "source_label": incoming["source_label"],
        "via": incoming.get("via"),
        "url": incoming["url"],
        "external_id": incoming.get("external_id"),
    }

    if existing is None:
        return {
            "fingerprint": incoming["fingerprint"],
            "title": incoming["title"],
            "company": incoming["company"],
            "company_logo": incoming.get("company_logo"),
            "locality": incoming["locality"],
            "zone_group": incoming["zone_group"],
            "raw_location": incoming.get("raw_location"),
            "modality": incoming.get("modality"),
            "work_type": incoming.get("work_type"),
            "salary": incoming.get("salary"),
            "description": incoming.get("description") or "",
            "primary_url": incoming["url"],
            "primary_source": incoming["source"],
            "sources": [new_source_entry],
            "badges": sorted(set(incoming.get("badges") or [])),
            "published_at": incoming.get("published_at") or now_iso[:10],
            "first_seen_at": now_iso,
            "last_seen_at": now_iso,
            "is_new": not was_known_before_run,
        }

    sources = list(existing.get("sources") or [])
    seen_pairs = {(s.get("source"), s.get("url")) for s in sources}
    seen_sources = {s.get("source") for s in sources}
    if (new_source_entry["source"], new_source_entry["url"]) not in seen_pairs:
        if new_source_entry["source"] not in seen_sources:
            sources.append(new_source_entry)
        else:
            for s in sources:
                if s.get("source") == new_source_entry["source"]:
                    s["url"] = new_source_entry["url"]
                    if new_source_entry.get("via"):
                        s["via"] = new_source_entry["via"]
                    break

    badges = sorted(set(existing.get("badges") or []) | set(incoming.get("badges") or []))

    best_desc = existing.get("description") or ""
    if len(incoming.get("description") or "") > len(best_desc):
        best_desc = incoming["description"]

    best_company = existing.get("company") or "Empresa confidencial"
    if best_company in ("Empresa confidencial", "Confidencial", "") and incoming["company"] not in (
        "Empresa confidencial",
        "Confidencial",
        "",
    ):
        best_company = incoming["company"]

    best_published = existing.get("published_at") or ""
    cand_published = incoming.get("published_at") or ""
    if cand_published > best_published:
        best_published = cand_published

    return {
        **existing,
        "company": best_company,
        "company_logo": existing.get("company_logo") or incoming.get("company_logo"),
        "modality": existing.get("modality") or incoming.get("modality"),
        "work_type": existing.get("work_type") or incoming.get("work_type"),
        "salary": existing.get("salary") or incoming.get("salary"),
        "description": best_desc,
        "sources": sources,
        "badges": badges,
        "published_at": best_published,
        "last_seen_at": now_iso,
        "is_new": bool(existing.get("is_new")) if not was_known_before_run else False,
    }


async def build_live_payload(output_path: Path) -> dict[str, Any]:
    now = utc_now()
    now_iso = now.isoformat(timespec="seconds")
    cutoff = now - timedelta(days=MAX_JOB_AGE_DAYS)

    previous_by_fp, previous_stats = load_previous_snapshot(output_path)
    previous_fps = set(previous_by_fp.keys())

    # Collect all 5 zone groups so friends can filter San Miguel/Bella Vista/Pilar/Moreno by default
    # and optionally include Garín / Hurlingham / Maschwitz with 1 click.
    enabled_zones = {
        "san_miguel": True,
        "pilar": True,
        "moreno": True,
        "alrededores": True,
        "extendida": True,
    }
    localities = get_localities_for_groups(enabled_zones)

    serpapi_key = os.getenv("SERPAPI_KEY", "").strip()
    gjobs_queries_env = os.getenv("GOOGLE_JOBS_QUERIES", "").strip()
    gjobs_queries = (
        [q.strip() for q in gjobs_queries_env.split("|") if q.strip()]
        if gjobs_queries_env
        else list(DEFAULT_SETTINGS["google_jobs_queries"])
    )

    async def _safe_run(key: str, label: str, coro: Any) -> CollectorResult:
        try:
            return await coro
        except Exception as exc:
            return CollectorResult(
                source=key,
                source_label=label,
                status="error",
                message=f"Error temporal: {type(exc).__name__}",
            )

    # Run Bumeran & ZonaJobs sequentially (they share Jobint servers) to avoid burst 403s
    async def _run_jobint_pair() -> list[CollectorResult]:
        r_bm = await _safe_run("bumeran", "Bumeran", collect_jobint("bumeran", localities))
        await asyncio.sleep(1.0)
        r_zj = await _safe_run("zonajobs", "ZonaJobs", collect_jobint("zonajobs", localities))
        return [r_bm, r_zj]

    parallel_tasks: list[Any] = [
        _run_jobint_pair(),
        _safe_run("computrabajo", "Computrabajo", collect_computrabajo(localities)),
        _safe_run("indeed", "Indeed", collect_indeed(enabled_zones)),
    ]
    if serpapi_key:
        parallel_tasks.append(
            _safe_run("google_jobs", "Google Jobs", collect_google_jobs(serpapi_key, gjobs_queries))
        )

    gathered = await asyncio.gather(*parallel_tasks)
    results: list[CollectorResult] = []
    for item in gathered:
        if isinstance(item, list):
            results.extend(item)
        else:
            results.append(item)

    # Start with retained jobs from previous snapshot (clearing previous is_new flag)
    merged: dict[str, dict[str, Any]] = {}
    for fp, item in previous_by_fp.items():
        if is_within_retention(item.get("last_seen_at") or item.get("first_seen_at"), cutoff):
            copy_item = dict(item)
            copy_item["is_new"] = False
            merged[fp] = copy_item

    source_stats: dict[str, dict[str, Any]] = {}
    total_fetched = 0
    total_matched_geo = 0

    for res in results:
        total_fetched += res.fetched
        matched_source = 0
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

            matched_source += 1
            total_matched_geo += 1
            fp = compute_fingerprint(raw.title, raw.company, zone_group)
            merged[fp] = merge_job(
                existing=merged.get(fp),
                incoming={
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
                now_iso=now_iso,
                was_known_before_run=fp in previous_fps,
            )

        prev_last_ok = (previous_stats.get(res.source) or {}).get("last_ok_at")
        source_stats[res.source] = {
            "label": res.source_label,
            "status": res.status,
            "message": res.message,
            "fetched": res.fetched,
            "matched": matched_source,
            "last_ok_at": now_iso if res.status == "ok" else prev_last_ok,
        }

    if not serpapi_key:
        source_stats["google_jobs"] = {
            "label": "Google Jobs",
            "status": "disabled",
            "message": "Activá el secreto SERPAPI_KEY en GitHub para sumar Google Jobs.",
            "fetched": 0,
            "matched": 0,
        }

    # Sort newest first and assign stable sequential numeric IDs for UI keys
    jobs_list = sorted(
        merged.values(),
        key=lambda j: (j.get("published_at") or "", 1 if j.get("is_new") else 0, j.get("first_seen_at") or ""),
        reverse=True,
    )
    for idx, j in enumerate(jobs_list, start=1):
        j["id"] = idx

    new_count = sum(1 for j in jobs_list if j.get("is_new"))
    multi_merged = sum(1 for j in jobs_list if len(j.get("sources") or []) > 1)

    return {
        "mode": "static",
        "generated_at": now_iso,
        "total_fetched": total_fetched,
        "total_matched_geo": total_matched_geo,
        "new_jobs": new_count,
        "multi_source_merged": multi_merged,
        "source_stats": source_stats,
        "zones": ZONE_GROUP_META,
        "sources": [s for s in SOURCES_META if s["id"] != "linkedin"],
        "quick_links": QUICK_LINKS,
        "jobs": jobs_list,
    }


def build_payload_from_db() -> dict[str, Any]:
    init_db()
    res = query_jobs(status="todos", limit=2000, offset=0)
    latest = get_latest_sync()
    jobs_list = []
    for idx, item in enumerate(res["items"], start=1):
        jobs_list.append(
            {
                "id": idx,
                "fingerprint": item["fingerprint"],
                "title": item["title"],
                "company": item["company"],
                "company_logo": item.get("company_logo"),
                "locality": item["locality"],
                "zone_group": item["zone_group"],
                "raw_location": item.get("raw_location"),
                "modality": item.get("modality"),
                "work_type": item.get("work_type"),
                "salary": item.get("salary"),
                "description": item.get("description") or "",
                "primary_url": item["primary_url"],
                "primary_source": item["primary_source"],
                "sources": item.get("sources") or [],
                "badges": item.get("badges") or [],
                "published_at": item.get("published_at") or "",
                "first_seen_at": item.get("first_seen_at") or "",
                "last_seen_at": item.get("last_seen_at") or "",
                "is_new": bool(item.get("is_new")),
            }
        )

    multi_merged = sum(1 for j in jobs_list if len(j.get("sources") or []) > 1)
    source_stats = (latest or {}).get("source_stats") or {}
    return {
        "mode": "static",
        "generated_at": (latest or {}).get("finished_at") or utc_now_iso(),
        "total_fetched": (latest or {}).get("total_fetched") or len(jobs_list),
        "total_matched_geo": (latest or {}).get("total_matched_geo") or len(jobs_list),
        "new_jobs": sum(1 for j in jobs_list if j["is_new"]),
        "multi_source_merged": multi_merged,
        "source_stats": source_stats,
        "zones": ZONE_GROUP_META,
        "sources": [s for s in SOURCES_META if s["id"] != "linkedin"],
        "quick_links": QUICK_LINKS,
        "jobs": jobs_list,
    }


def main() -> None:
    parser = argparse.ArgumentParser(description="Export static jobs.json for GitHub Pages / Vercel")
    parser.add_argument("--output", type=Path, default=DEFAULT_OUTPUT)
    parser.add_argument(
        "--from-db",
        action="store_true",
        help="Exportar desde data/empleos.db local sin volver a consultar portales",
    )
    args = parser.parse_args()

    if args.from_db:
        payload = build_payload_from_db()
    else:
        payload = asyncio.run(build_live_payload(args.output))

    args.output.parent.mkdir(parents=True, exist_ok=True)
    args.output.write_text(
        json.dumps(payload, ensure_ascii=False, separators=(",", ":")),
        encoding="utf-8",
    )
    print(
        f"Exported {len(payload['jobs'])} jobs "
        f"(new: {payload['new_jobs']}, merged: {payload['multi_source_merged']}) -> {args.output}"
    )
    for k, st in payload.get("source_stats", {}).items():
        print(f"  - {st.get('label', k)}: {st.get('status')} | fetched={st.get('fetched')} matched={st.get('matched')} ({st.get('message')})")


if __name__ == "__main__":
    main()
