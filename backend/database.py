from __future__ import annotations

import json
import sqlite3
from contextlib import contextmanager
from datetime import datetime, timezone
from typing import Any, Iterator, Optional

from backend.config import DB_PATH, DEFAULT_SETTINGS


def utc_now_iso() -> str:
    return datetime.now(timezone.utc).isoformat(timespec="seconds")


@contextmanager
def get_conn() -> Iterator[sqlite3.Connection]:
    conn = sqlite3.connect(DB_PATH, timeout=20.0)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL;")
    conn.execute("PRAGMA foreign_keys=ON;")
    try:
        yield conn
        conn.commit()
    finally:
        conn.close()


def init_db() -> None:
    with get_conn() as conn:
        conn.executescript(
            """
            CREATE TABLE IF NOT EXISTS jobs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                fingerprint TEXT UNIQUE NOT NULL,
                title TEXT NOT NULL,
                company TEXT NOT NULL DEFAULT 'Empresa confidencial',
                company_logo TEXT,
                locality TEXT NOT NULL,
                zone_group TEXT NOT NULL,
                raw_location TEXT,
                modality TEXT,
                work_type TEXT,
                salary TEXT,
                description TEXT,
                primary_url TEXT NOT NULL,
                primary_source TEXT NOT NULL,
                sources_json TEXT NOT NULL DEFAULT '[]',
                badges_json TEXT NOT NULL DEFAULT '[]',
                published_at TEXT,
                first_seen_at TEXT NOT NULL,
                last_seen_at TEXT NOT NULL,
                last_sync_id INTEGER,
                is_new INTEGER NOT NULL DEFAULT 1,
                user_status TEXT NOT NULL DEFAULT 'nuevo',
                user_notes TEXT NOT NULL DEFAULT '',
                applied_at TEXT
            );

            CREATE INDEX IF NOT EXISTS idx_jobs_zone ON jobs(zone_group);
            CREATE INDEX IF NOT EXISTS idx_jobs_locality ON jobs(locality);
            CREATE INDEX IF NOT EXISTS idx_jobs_status ON jobs(user_status);
            CREATE INDEX IF NOT EXISTS idx_jobs_published ON jobs(published_at DESC);
            CREATE INDEX IF NOT EXISTS idx_jobs_last_seen ON jobs(last_seen_at DESC);

            CREATE TABLE IF NOT EXISTS sync_runs (
                id INTEGER PRIMARY KEY AUTOINCREMENT,
                started_at TEXT NOT NULL,
                finished_at TEXT,
                status TEXT NOT NULL DEFAULT 'running',
                total_fetched INTEGER NOT NULL DEFAULT 0,
                total_matched_geo INTEGER NOT NULL DEFAULT 0,
                new_jobs INTEGER NOT NULL DEFAULT 0,
                updated_jobs INTEGER NOT NULL DEFAULT 0,
                source_stats_json TEXT NOT NULL DEFAULT '{}'
            );

            CREATE TABLE IF NOT EXISTS settings (
                key TEXT PRIMARY KEY,
                value_json TEXT NOT NULL
            );
            """
        )

        # Ensure defaults exist
        for k, v in DEFAULT_SETTINGS.items():
            conn.execute(
                "INSERT OR IGNORE INTO settings (key, value_json) VALUES (?, ?)",
                (k, json.dumps(v, ensure_ascii=False)),
            )


def get_settings() -> dict[str, Any]:
    result = dict(DEFAULT_SETTINGS)
    with get_conn() as conn:
        rows = conn.execute("SELECT key, value_json FROM settings").fetchall()
        for row in rows:
            try:
                result[row["key"]] = json.loads(row["value_json"])
            except json.JSONDecodeError:
                pass
    # Merge nested dicts with defaults so new keys are never missing
    for dict_key in ("enabled_sources", "enabled_zone_groups"):
        merged = dict(DEFAULT_SETTINGS[dict_key])
        if isinstance(result.get(dict_key), dict):
            merged.update(result[dict_key])
        result[dict_key] = merged
    return result


def update_settings(patch: dict[str, Any]) -> dict[str, Any]:
    current = get_settings()
    for k, v in patch.items():
        if k not in DEFAULT_SETTINGS:
            continue
        if isinstance(DEFAULT_SETTINGS[k], dict) and isinstance(v, dict):
            merged = dict(current.get(k, {}))
            merged.update(v)
            current[k] = merged
        else:
            current[k] = v

    with get_conn() as conn:
        for k, v in current.items():
            conn.execute(
                """
                INSERT INTO settings (key, value_json) VALUES (?, ?)
                ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json
                """,
                (k, json.dumps(v, ensure_ascii=False)),
            )
    return current


def start_sync_run() -> int:
    with get_conn() as conn:
        cur = conn.execute(
            "INSERT INTO sync_runs (started_at, status) VALUES (?, 'running')",
            (utc_now_iso(),),
        )
        return int(cur.lastrowid)


def finish_sync_run(
    sync_id: int,
    status: str,
    total_fetched: int,
    total_matched_geo: int,
    new_jobs: int,
    updated_jobs: int,
    source_stats: dict[str, Any],
) -> None:
    with get_conn() as conn:
        conn.execute(
            """
            UPDATE sync_runs
            SET finished_at = ?, status = ?, total_fetched = ?,
                total_matched_geo = ?, new_jobs = ?, updated_jobs = ?,
                source_stats_json = ?
            WHERE id = ?
            """,
            (
                utc_now_iso(),
                status,
                total_fetched,
                total_matched_geo,
                new_jobs,
                updated_jobs,
                json.dumps(source_stats, ensure_ascii=False),
                sync_id,
            ),
        )


def get_latest_sync() -> Optional[dict[str, Any]]:
    with get_conn() as conn:
        row = conn.execute(
            "SELECT * FROM sync_runs ORDER BY id DESC LIMIT 1"
        ).fetchone()
        if not row:
            return None
        d = dict(row)
        d["source_stats"] = json.loads(d.pop("source_stats_json") or "{}")
        return d


def upsert_job(job: dict[str, Any], sync_id: int) -> tuple[bool, int]:
    """
    Insert a new job or merge into an existing deduplicated job.
    Returns (is_newly_created, job_id).
    """
    now = utc_now_iso()
    with get_conn() as conn:
        existing = conn.execute(
            "SELECT * FROM jobs WHERE fingerprint = ?",
            (job["fingerprint"],),
        ).fetchone()

        new_source_entry = {
            "source": job["source"],
            "source_label": job["source_label"],
            "via": job.get("via"),
            "url": job["url"],
            "external_id": job.get("external_id"),
        }

        if existing is None:
            cur = conn.execute(
                """
                INSERT INTO jobs (
                    fingerprint, title, company, company_logo,
                    locality, zone_group, raw_location,
                    modality, work_type, salary, description,
                    primary_url, primary_source, sources_json, badges_json,
                    published_at, first_seen_at, last_seen_at, last_sync_id, is_new
                ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1)
                """,
                (
                    job["fingerprint"],
                    job["title"],
                    job["company"],
                    job.get("company_logo"),
                    job["locality"],
                    job["zone_group"],
                    job.get("raw_location"),
                    job.get("modality"),
                    job.get("work_type"),
                    job.get("salary"),
                    job.get("description") or "",
                    job["url"],
                    job["source"],
                    json.dumps([new_source_entry], ensure_ascii=False),
                    json.dumps(job.get("badges") or [], ensure_ascii=False),
                    job.get("published_at") or now[:10],
                    now,
                    now,
                    sync_id,
                ),
            )
            return True, int(cur.lastrowid)

        # Merge with existing record (cross-portal deduplication!)
        sources = json.loads(existing["sources_json"] or "[]")
        seen_keys = {(s.get("source"), s.get("url")) for s in sources}
        seen_sources = {s.get("source") for s in sources}
        if (new_source_entry["source"], new_source_entry["url"]) not in seen_keys:
            if new_source_entry["source"] not in seen_sources:
                sources.append(new_source_entry)
            else:
                # Update URL for same source if fresher
                for s in sources:
                    if s.get("source") == new_source_entry["source"]:
                        s["url"] = new_source_entry["url"]
                        if new_source_entry.get("via"):
                            s["via"] = new_source_entry["via"]
                        break

        existing_badges = set(json.loads(existing["badges_json"] or "[]"))
        existing_badges.update(job.get("badges") or [])

        # Keep richer description, non-empty salary/modality/logo, freshest published_at
        best_desc = existing["description"] or ""
        if len(job.get("description") or "") > len(best_desc):
            best_desc = job["description"]

        best_company = existing["company"]
        if best_company in ("Empresa confidencial", "Confidencial", "") and job["company"] not in ("Empresa confidencial", "Confidencial", ""):
            best_company = job["company"]

        best_logo = existing["company_logo"] or job.get("company_logo")
        best_modality = existing["modality"] or job.get("modality")
        best_work_type = existing["work_type"] or job.get("work_type")
        best_salary = existing["salary"] or job.get("salary")

        best_published = existing["published_at"] or ""
        cand_published = job.get("published_at") or ""
        if cand_published > best_published:
            best_published = cand_published

        conn.execute(
            """
            UPDATE jobs
            SET company = ?, company_logo = ?, modality = ?, work_type = ?,
                salary = ?, description = ?, sources_json = ?, badges_json = ?,
                published_at = ?, last_seen_at = ?, last_sync_id = ?
            WHERE id = ?
            """,
            (
                best_company,
                best_logo,
                best_modality,
                best_work_type,
                best_salary,
                best_desc,
                json.dumps(sources, ensure_ascii=False),
                json.dumps(sorted(existing_badges), ensure_ascii=False),
                best_published,
                now,
                sync_id,
                existing["id"],
            ),
        )
        return False, int(existing["id"])


def clear_previous_new_flags(current_sync_id: int) -> None:
    with get_conn() as conn:
        conn.execute(
            "UPDATE jobs SET is_new = 0 WHERE last_sync_id IS NULL OR last_sync_id != ?",
            (current_sync_id,),
        )


def _row_to_job(row: sqlite3.Row) -> dict[str, Any]:
    d = dict(row)
    d["sources"] = json.loads(d.pop("sources_json") or "[]")
    d["badges"] = json.loads(d.pop("badges_json") or "[]")
    d["is_new"] = bool(d["is_new"])
    return d


def query_jobs(
    q: str = "",
    zone_group: str = "",
    locality: str = "",
    source: str = "",
    modality: str = "",
    status: str = "activos",  # activos | nuevo | guardado | postulado | descartado | todos
    only_new: bool = False,
    days: Optional[int] = None,
    sort: str = "recientes",  # recientes | detectados | empresa
    limit: int = 80,
    offset: int = 0,
) -> dict[str, Any]:
    where: list[str] = []
    params: list[Any] = []

    if status == "activos":
        where.append("user_status != 'descartado'")
    elif status in ("nuevo", "guardado", "postulado", "descartado"):
        where.append("user_status = ?")
        params.append(status)

    if only_new:
        where.append("is_new = 1")

    if zone_group:
        groups = [g.strip() for g in zone_group.split(",") if g.strip()]
        if groups:
            placeholders = ",".join("?" for _ in groups)
            where.append(f"zone_group IN ({placeholders})")
            params.extend(groups)

    if locality:
        locs = [l.strip() for l in locality.split(",") if l.strip()]
        if locs:
            placeholders = ",".join("?" for _ in locs)
            where.append(f"locality IN ({placeholders})")
            params.extend(locs)

    if source:
        where.append("sources_json LIKE ?")
        params.append(f'%"source": "{source}"%')

    if modality:
        if modality == "remoto":
            where.append("(LOWER(COALESCE(modality,'')) LIKE '%remoto%' OR LOWER(COALESCE(modality,'')) LIKE '%casa%')")
        elif modality == "hibrido":
            where.append("(LOWER(COALESCE(modality,'')) LIKE '%hibrid%' OR LOWER(COALESCE(modality,'')) LIKE '%híbrid%' OR LOWER(COALESCE(modality,'')) LIKE '%presencial y remoto%')")
        elif modality == "presencial":
            where.append("LOWER(COALESCE(modality,'')) LIKE '%presencial%' AND LOWER(COALESCE(modality,'')) NOT LIKE '%remoto%'")

    if days and days > 0:
        where.append("published_at >= date('now', ?)")
        params.append(f"-{int(days)} days")

    if q.strip():
        terms = [t for t in q.strip().split() if t]
        for term in terms:
            like = f"%{term}%"
            where.append(
                "(title LIKE ? OR company LIKE ? OR locality LIKE ? OR description LIKE ? OR user_notes LIKE ?)"
            )
            params.extend([like, like, like, like, like])

    # Apply excluded keywords from user settings unless viewing discarded/saved/applied
    settings = get_settings()
    excluded_kw = settings.get("excluded_keywords") or []
    if status in ("activos", "nuevo") and excluded_kw:
        for kw in excluded_kw:
            kw_clean = str(kw).strip()
            if kw_clean:
                where.append("LOWER(title) NOT LIKE ?")
                params.append(f"%{kw_clean.lower()}%")

    where_sql = f"WHERE {' AND '.join(where)}" if where else ""

    order_sql = {
        "recientes": "ORDER BY published_at DESC, is_new DESC, id DESC",
        "detectados": "ORDER BY first_seen_at DESC, id DESC",
        "empresa": "ORDER BY company COLLATE NOCASE ASC, published_at DESC",
    }.get(sort, "ORDER BY published_at DESC, id DESC")

    with get_conn() as conn:
        total = conn.execute(
            f"SELECT COUNT(*) AS c FROM jobs {where_sql}", params
        ).fetchone()["c"]

        rows = conn.execute(
            f"SELECT * FROM jobs {where_sql} {order_sql} LIMIT ? OFFSET ?",
            [*params, limit, offset],
        ).fetchall()

    return {
        "total": total,
        "items": [_row_to_job(r) for r in rows],
    }


def update_job_user_state(
    job_id: int,
    user_status: Optional[str] = None,
    user_notes: Optional[str] = None,
) -> Optional[dict[str, Any]]:
    allowed = {"nuevo", "guardado", "postulado", "descartado"}
    with get_conn() as conn:
        existing = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        if not existing:
            return None

        new_status = existing["user_status"]
        applied_at = existing["applied_at"]
        if user_status is not None and user_status in allowed:
            new_status = user_status
            if new_status == "postulado" and not applied_at:
                applied_at = utc_now_iso()
            elif new_status != "postulado":
                applied_at = existing["applied_at"]

        new_notes = existing["user_notes"] if user_notes is None else user_notes

        conn.execute(
            """
            UPDATE jobs
            SET user_status = ?, user_notes = ?, applied_at = ?
            WHERE id = ?
            """,
            (new_status, new_notes, applied_at, job_id),
        )
        updated = conn.execute("SELECT * FROM jobs WHERE id = ?", (job_id,)).fetchone()
        return _row_to_job(updated)


def get_stats() -> dict[str, Any]:
    with get_conn() as conn:
        counts_row = conn.execute(
            """
            SELECT
                COUNT(*) AS total_all,
                SUM(CASE WHEN user_status != 'descartado' THEN 1 ELSE 0 END) AS activos,
                SUM(CASE WHEN user_status != 'descartado' AND is_new = 1 THEN 1 ELSE 0 END) AS nuevos_ultimo_sync,
                SUM(CASE WHEN user_status = 'guardado' THEN 1 ELSE 0 END) AS guardados,
                SUM(CASE WHEN user_status = 'postulado' THEN 1 ELSE 0 END) AS postulados,
                SUM(CASE WHEN user_status = 'descartado' THEN 1 ELSE 0 END) AS descartados
            FROM jobs
            """
        ).fetchone()

        by_zone = [
            dict(r)
            for r in conn.execute(
                """
                SELECT zone_group, COUNT(*) AS count
                FROM jobs
                WHERE user_status != 'descartado'
                GROUP BY zone_group
                ORDER BY count DESC
                """
            ).fetchall()
        ]

        by_locality = [
            dict(r)
            for r in conn.execute(
                """
                SELECT locality, zone_group, COUNT(*) AS count
                FROM jobs
                WHERE user_status != 'descartado'
                GROUP BY locality, zone_group
                ORDER BY count DESC
                """
            ).fetchall()
        ]

        # Count occurrences of each source across merged sources_json
        all_sources_rows = conn.execute(
            "SELECT sources_json FROM jobs WHERE user_status != 'descartado'"
        ).fetchall()
        source_counts: dict[str, int] = {}
        multi_source_count = 0
        for r in all_sources_rows:
            srcs = json.loads(r["sources_json"] or "[]")
            if len(srcs) > 1:
                multi_source_count += 1
            for s in srcs:
                code = s.get("source")
                if code:
                    source_counts[code] = source_counts.get(code, 0) + 1

    return {
        "counts": {k: (counts_row[k] or 0) for k in counts_row.keys()},
        "multi_source_merged": multi_source_count,
        "by_zone": by_zone,
        "by_locality": by_locality,
        "by_source": source_counts,
        "latest_sync": get_latest_sync(),
    }
