from __future__ import annotations

import re
import unicodedata
from dataclasses import dataclass
from typing import Optional


def normalize_text(text: str | None) -> str:
    if not text:
        return ""
    nfkd = unicodedata.normalize("NFKD", text)
    no_accents = "".join(ch for ch in nfkd if not unicodedata.combining(ch))
    cleaned = re.sub(r"[^a-z0-9\s]", " ", no_accents.lower())
    return re.sub(r"\s+", " ", cleaned).strip()


@dataclass(frozen=True)
class LocalityDef:
    slug: str
    display_name: str
    zone_group: str  # "san_miguel" | "pilar" | "alrededores" | "extendida"
    aliases: tuple[str, ...]
    bumeran_id: Optional[str] = None
    computrabajo_path: Optional[str] = None


# Curated localities for San Miguel, Bella Vista, Pilar, and Zona Noroeste GBA
LOCALITIES: tuple[LocalityDef, ...] = (
    # --- Núcleo San Miguel ---
    LocalityDef(
        slug="san-miguel",
        display_name="San Miguel",
        zone_group="san_miguel",
        aliases=("san miguel", "partido de san miguel"),
        bumeran_id="argentina|buenos-aires|san-miguel",
        computrabajo_path="empleos-en-buenos-aires-gba-en-san-miguel",
    ),
    LocalityDef(
        slug="bella-vista",
        display_name="Bella Vista",
        zone_group="san_miguel",
        aliases=("bella vista",),
        bumeran_id="argentina|buenos-aires|bella-vista",
        computrabajo_path="empleos-en-buenos-aires-gba-en-bella-vista",
    ),
    LocalityDef(
        slug="muniz",
        display_name="Muñiz",
        zone_group="san_miguel",
        aliases=("muniz",),
        bumeran_id="argentina|buenos-aires|muniz",
    ),
    LocalityDef(
        slug="campo-de-mayo",
        display_name="Campo de Mayo",
        zone_group="san_miguel",
        aliases=("campo de mayo",),
    ),
    # --- Corredor Pilar ---
    LocalityDef(
        slug="pilar",
        display_name="Pilar",
        zone_group="pilar",
        aliases=("pilar", "pilar centro", "parque industrial pilar", "parque industrial de pilar", "partido de pilar", "la lonja", "manzanares", "zelaya", "lagomarsino", "champagnat"),
        bumeran_id="argentina|buenos-aires|pilar",
        computrabajo_path="empleos-en-buenos-aires-en-pilar",
    ),
    LocalityDef(
        slug="pilar-centro",
        display_name="Pilar",
        zone_group="pilar",
        aliases=(),
        bumeran_id="argentina|buenos-aires|pilar-centro",
    ),
    LocalityDef(
        slug="del-viso",
        display_name="Del Viso",
        zone_group="pilar",
        aliases=("del viso",),
        bumeran_id="argentina|buenos-aires|del-viso",
        computrabajo_path="empleos-en-buenos-aires-en-del-viso",
    ),
    LocalityDef(
        slug="fatima",
        display_name="Fátima (Pilar)",
        zone_group="pilar",
        aliases=("fatima",),
        bumeran_id="argentina|buenos-aires|fatima",
    ),
    LocalityDef(
        slug="presidente-derqui",
        display_name="Presidente Derqui",
        zone_group="pilar",
        aliases=("presidente derqui", "derqui"),
    ),
    LocalityDef(
        slug="villa-rosa",
        display_name="Villa Rosa",
        zone_group="pilar",
        aliases=("villa rosa",),
        bumeran_id="argentina|buenos-aires|villa-rosa",
    ),
    # --- Partido de Moreno ---
    LocalityDef(
        slug="moreno",
        display_name="Moreno",
        zone_group="moreno",
        aliases=("moreno", "partido de moreno", "moreno centro", "moreno sur", "moreno norte"),
        bumeran_id="argentina|buenos-aires|moreno",
        computrabajo_path="empleos-en-buenos-aires-gba-en-moreno",
    ),
    LocalityDef(
        slug="paso-del-rey",
        display_name="Paso del Rey",
        zone_group="moreno",
        aliases=("paso del rey",),
        bumeran_id="argentina|buenos-aires|paso-del-rey",
        computrabajo_path="empleos-en-buenos-aires-gba-en-paso-del-rey",
    ),
    LocalityDef(
        slug="francisco-alvarez",
        display_name="Francisco Álvarez",
        zone_group="moreno",
        aliases=("francisco alvarez",),
        bumeran_id="argentina|buenos-aires|francisco-alvarez",
        computrabajo_path="empleos-en-buenos-aires-gba-en-francisco-alvarez",
    ),
    LocalityDef(
        slug="la-reja",
        display_name="La Reja",
        zone_group="moreno",
        aliases=("la reja",),
        bumeran_id="argentina|buenos-aires|la-reja",
        computrabajo_path="empleos-en-buenos-aires-gba-en-la-reja",
    ),
    LocalityDef(
        slug="trujui",
        display_name="Trujui",
        zone_group="moreno",
        aliases=("trujui",),
        computrabajo_path="empleos-en-buenos-aires-gba-en-trujui",
    ),
    LocalityDef(
        slug="cuartel-v",
        display_name="Cuartel V",
        zone_group="moreno",
        aliases=("cuartel v", "cuartel 5"),
        bumeran_id="argentina|buenos-aires|cuartel-v",
    ),
    # --- Alrededores inmediatos (Malvinas Argentinas & José C. Paz) ---
    LocalityDef(
        slug="malvinas-argentinas",
        display_name="Malvinas Argentinas",
        zone_group="alrededores",
        aliases=("malvinas argentinas", "area de promocion el triangulo", "el triangulo", "tierras altas", "ingeniero adolfo sourdeaux", "sourdeaux"),
        bumeran_id="argentina|buenos-aires|malvinas-argentinas",
        computrabajo_path="empleos-en-buenos-aires-gba-en-malvinas-argentinas",
    ),
    LocalityDef(
        slug="tortuguitas",
        display_name="Tortuguitas",
        zone_group="alrededores",
        aliases=("tortuguitas",),
        bumeran_id="argentina|buenos-aires|tortuguitas",
        computrabajo_path="empleos-en-buenos-aires-gba-en-tortuguitas",
    ),
    LocalityDef(
        slug="grand-bourg",
        display_name="Grand Bourg",
        zone_group="alrededores",
        aliases=("grand bourg",),
        bumeran_id="argentina|buenos-aires|grand-bourg",
        computrabajo_path="empleos-en-buenos-aires-gba-en-grand-bourg",
    ),
    LocalityDef(
        slug="los-polvorines",
        display_name="Los Polvorines",
        zone_group="alrededores",
        aliases=("los polvorines", "polvorines"),
        bumeran_id="argentina|buenos-aires|los-polvorines",
        computrabajo_path="empleos-en-buenos-aires-gba-en-los-polvorines",
    ),
    LocalityDef(
        slug="pablo-nogues",
        display_name="Pablo Nogués",
        zone_group="alrededores",
        aliases=("pablo nogues", "nogues"),
        bumeran_id="argentina|buenos-aires|pablo-nogues",
        computrabajo_path="empleos-en-buenos-aires-gba-en-pablo-nogues",
    ),
    LocalityDef(
        slug="villa-de-mayo",
        display_name="Villa de Mayo",
        zone_group="alrededores",
        aliases=("villa de mayo",),
        bumeran_id="argentina|buenos-aires|villa-de-mayo",
        computrabajo_path="empleos-en-buenos-aires-gba-en-villa-de-mayo",
    ),
    LocalityDef(
        slug="jose-c-paz",
        display_name="José C. Paz",
        zone_group="alrededores",
        aliases=("jose c paz", "jose clemente paz"),
        bumeran_id="argentina|buenos-aires|jose-c-paz",
        computrabajo_path="empleos-en-buenos-aires-gba-en-jose-c-paz",
    ),
    # --- Zona extendida cercana (opcional) ---
    LocalityDef(
        slug="garin",
        display_name="Garín",
        zone_group="extendida",
        aliases=("garin",),
        bumeran_id="argentina|buenos-aires|garin",
        computrabajo_path="empleos-en-buenos-aires-en-garin",
    ),
    LocalityDef(
        slug="hurlingham",
        display_name="Hurlingham",
        zone_group="extendida",
        aliases=("hurlingham", "william morris", "villa tesei"),
        bumeran_id="argentina|buenos-aires|hurlingham",
        computrabajo_path="empleos-en-buenos-aires-gba-en-hurlingham",
    ),
    LocalityDef(
        slug="ingeniero-maschwitz",
        display_name="Ing. Maschwitz",
        zone_group="extendida",
        aliases=("ingeniero maschwitz", "maschwitz"),
        bumeran_id="argentina|buenos-aires|ingeniero-maschwitz",
    ),
    LocalityDef(
        slug="don-torcuato",
        display_name="Don Torcuato",
        zone_group="extendida",
        aliases=("don torcuato",),
    ),
)

ZONE_GROUP_META = {
    "san_miguel": {
        "label": "San Miguel y Bella Vista",
        "description": "San Miguel, Bella Vista, Muñiz y Campo de Mayo",
    },
    "pilar": {
        "label": "Pilar y Parque Industrial",
        "description": "Pilar, Parque Industrial, Del Viso, Fátima, Derqui y Villa Rosa",
    },
    "moreno": {
        "label": "Moreno",
        "description": "Moreno, Paso del Rey, Francisco Álvarez, La Reja, Trujui y Cuartel V",
    },
    "alrededores": {
        "label": "Malvinas Arg. y José C. Paz",
        "description": "Tortuguitas, Grand Bourg, Los Polvorines, Pablo Nogués, Villa de Mayo y José C. Paz",
    },
    "extendida": {
        "label": "Cercanos (Garín / Hurlingham)",
        "description": "Garín, Hurlingham, Ing. Maschwitz y Don Torcuato",
    },
}

# Explicit false-positive homonyms in Argentina (different provinces or far-away towns!)
FORBIDDEN_LOCATIONS = (
    "san miguel del monte",
    "san miguel de tucuman",
    "gonzalez moreno",
    "perito moreno",
    "mariano moreno",
    "santa cruz",
    "tucuman",
    "corrientes",
    "cordoba",
    "santa fe",
    "mendoza",
    "neuquen",
    "rio negro",
    "salta",
    "jujuy",
    "misiones",
    "chaco",
    "chubut",
    "entre rios",
    "san juan",
    "san luis",
    "la pampa",
    "mar del plata",
    "bahia blanca",
    "la plata",
    "rosario",
    "paraguay",
    "asuncion",
    "chile",
    "mexico",
    "colombia",
    "espana",
    "madrid",
    "lima",
    "peru",
)


def _contains_phrase(haystack: str, phrase: str) -> bool:
    if not haystack or not phrase:
        return False
    return re.search(rf"(?:^|\s){re.escape(phrase)}(?:\s|$)", haystack) is not None


def classify_location(
    raw_location: str | None,
    title: str | None = None,
    description: str | None = None,
    hint_locality: LocalityDef | None = None,
) -> Optional[tuple[str, str]]:
    """
    Validate and classify a job into (display_locality, zone_group).
    Returns None if the job is outside our allowed geographic zones or is a homonym false positive.
    """
    norm_loc = normalize_text(raw_location)
    norm_title = normalize_text(title)

    # 1. Reject explicit non-GBA homonyms (e.g., "San Miguel del Monte", "San Miguel de Tucumán", "Bella Vista, Corrientes", "Pilar, Córdoba")
    for bad in FORBIDDEN_LOCATIONS:
        if _contains_phrase(norm_loc, bad):
            return None
        if bad in ("san miguel del monte", "san miguel de tucuman", "gonzalez moreno", "perito moreno", "mariano moreno") and _contains_phrase(norm_title, bad):
            return None

    # 2. Match against location field first (most reliable)
    for loc in LOCALITIES:
        for alias in loc.aliases:
            if _contains_phrase(norm_loc, alias):
                return (loc.display_name, loc.zone_group)

    # 3. If raw_location is generic ("Buenos Aires", "GBA Norte", "Argentina", empty), check title
    generic_ba = (
        not norm_loc
        or norm_loc in (
            "buenos aires",
            "buenos aires argentina",
            "buenos aires b argentina",
            "buenos aires gba",
            "gba norte",
            "gba oeste",
            "gran buenos aires",
            "zona norte",
            "zona noroeste",
            "argentina",
            "remote",
            "remoto",
        )
    )
    if generic_ba:
        for loc in LOCALITIES:
            for alias in loc.aliases:
                if alias == "pilar" and "pilares" in norm_title:
                    continue
                if _contains_phrase(norm_title, alias):
                    return (loc.display_name, loc.zone_group)

        # If we queried an exact semantic locality endpoint (e.g. Bumeran localidad=pilar)
        # and the location string didn't contradict us with another town
        if hint_locality is not None:
            return (hint_locality.display_name, hint_locality.zone_group)

        # Check first 350 chars of description only for very explicit local mentions
        norm_desc = normalize_text((description or "")[:350])
        if norm_desc and not any(_contains_phrase(norm_desc, bad) for bad in FORBIDDEN_LOCATIONS):
            for loc in LOCALITIES:
                for alias in loc.aliases:
                    if alias in ("pilar", "fatima"):
                        # Avoid "pilares de la empresa" false positives in descriptions
                        if _contains_phrase(norm_desc, "parque industrial pilar") or _contains_phrase(norm_desc, "zona pilar") or _contains_phrase(norm_desc, "en pilar"):
                            return ("Pilar", "pilar")
                        continue
                    if _contains_phrase(norm_desc, alias):
                        return (loc.display_name, loc.zone_group)

    return None


def get_localities_for_groups(enabled_groups: dict[str, bool]) -> list[LocalityDef]:
    return [loc for loc in LOCALITIES if enabled_groups.get(loc.zone_group, False)]
