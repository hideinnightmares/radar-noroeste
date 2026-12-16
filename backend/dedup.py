from __future__ import annotations

import hashlib
import re

from backend.geo import normalize_text

# Common noise prefixes/suffixes added by agencies across portals
TITLE_NOISE_PATTERNS = [
    r"\b(?:urgente|importante|destacado|nuevo|oportunidad|zona\s+norte|zona\s+noroeste|gba\s+norte|gba\s+oeste|gba)\b",
    r"\b(?:san\s+miguel|bella\s+vista|pilar|moreno|paso\s+del\s+rey|francisco\s+alvarez|la\s+reja|trujui|tortuguitas|malvinas\s+argentinas|jose\s+c\s+paz|grand\s+bourg|los\s+polvorines|del\s+viso|garin|hurlingham|parque\s+industrial)\b",
    r"\b(?:eventual|efectivo|presencial|hibrido|remoto|full\s*time|part\s*time)\b",
]

COMPANY_NOISE_PATTERNS = [
    r"\b(?:s\s*a|s\s*r\s*l|s\s*a\s*u|s\s*a\s*i\s*c|ltda|inc|llc|argentina|arg|rrhh|recursos\s+humanos|consultora|consultores|grupo)\b",
]

CONFIDENTIAL_COMPANIES = {
    "",
    "confidencial",
    "importante empresa",
    "empresa confidencial",
    "consultora",
    "empresa lider",
    "importante industria",
    "no especificada",
}


def canonical_title(title: str) -> str:
    norm = normalize_text(title)
    for pat in TITLE_NOISE_PATTERNS:
        norm = re.sub(pat, " ", norm)
    # Normalize gendered endings like "vendedor a" / "ejecutivo a"
    norm = re.sub(r"\b([a-z]{3,})\s+[ao]\b", r"\1", norm)
    norm = re.sub(r"\s+", " ", norm).strip()
    return norm or normalize_text(title)


def canonical_company(company: str | None) -> str:
    norm = normalize_text(company)
    if norm in CONFIDENTIAL_COMPANIES:
        return "confidencial"
    for pat in COMPANY_NOISE_PATTERNS:
        norm = re.sub(pat, " ", norm)
    norm = re.sub(r"\s+", " ", norm).strip()
    return norm or "confidencial"


def compute_fingerprint(title: str, company: str | None, zone_group: str) -> str:
    """
    Generate a deterministic cross-portal fingerprint so duplicate postings
    across Bumeran, ZonaJobs, Computrabajo, Indeed, and Google Jobs merge cleanly.
    """
    ct = canonical_title(title)
    cc = canonical_company(company)
    key = f"{ct}|{cc}|{zone_group}"
    return hashlib.sha1(key.encode("utf-8")).hexdigest()[:20]
