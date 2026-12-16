from __future__ import annotations

import os
from pathlib import Path
from dotenv import load_dotenv

BASE_DIR = Path(__file__).resolve().parent.parent
load_dotenv(BASE_DIR / ".env")

DATA_DIR = BASE_DIR / "data"
DATA_DIR.mkdir(parents=True, exist_ok=True)
DB_PATH = DATA_DIR / "empleos.db"
FRONTEND_DIST_DIR = BASE_DIR / "frontend" / "dist"

DEFAULT_PORT = int(os.getenv("PORT", "8787"))
DEFAULT_HOST = os.getenv("HOST", "127.0.0.1")

# Default user preferences persisted in SQLite settings table
DEFAULT_SETTINGS = {
    "serpapi_key": os.getenv("SERPAPI_KEY", ""),
    "auto_sync_hours": 6,
    "enabled_sources": {
        "bumeran": True,
        "zonajobs": True,
        "computrabajo": True,
        "indeed": True,
        "google_jobs": True,
        "linkedin": False,
    },
    "enabled_zone_groups": {
        "san_miguel": True,
        "pilar": True,
        "moreno": True,
        "alrededores": True,
        "extendida": False,
    },
    "google_jobs_queries": [
        "empleos en San Miguel Buenos Aires",
        "empleos en Bella Vista Buenos Aires",
        "empleos en Pilar Buenos Aires",
        "empleos en Moreno Buenos Aires",
    ],
    "excluded_keywords": [],
}

USER_AGENT = (
    "Mozilla/5.0 (Windows NT 10.0; Win64; x64) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/131.0.0.0 Safari/537.36"
)

HTTP_HEADERS = {
    "User-Agent": USER_AGENT,
    "Accept-Language": "es-AR,es;q=0.9,en;q=0.8",
}
