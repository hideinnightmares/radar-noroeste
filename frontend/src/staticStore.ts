import type {
  JobItem,
  JobQueryParams,
  JobsResponse,
  MetaResponse,
  SourceSyncProgress,
  StatsResponse,
  UserJobStatus,
} from "./types";

const STORAGE_KEY = "radar_noroeste_user_state_v1";

export interface StaticDataset {
  mode: "static";
  generated_at: string;
  total_fetched: number;
  total_matched_geo: number;
  new_jobs: number;
  multi_source_merged: number;
  source_stats: Record<string, SourceSyncProgress>;
  zones: MetaResponse["zones"];
  sources: MetaResponse["sources"];
  quick_links: MetaResponse["quick_links"];
  jobs: Array<Omit<JobItem, "user_status" | "user_notes" | "applied_at">>;
}

export interface LocalUserState {
  statuses: Record<string, UserJobStatus>;
  notes: Record<string, string>;
  appliedAt: Record<string, string>;
  excludedKeywords: string[];
  includeExtendedZones: boolean;
}

export const DEFAULT_LOCAL_STATE: LocalUserState = {
  statuses: {},
  notes: {},
  appliedAt: {},
  excludedKeywords: [],
  includeExtendedZones: false,
};

export function loadLocalUserState(): LocalUserState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return { ...DEFAULT_LOCAL_STATE };
    const parsed = JSON.parse(raw) as Partial<LocalUserState>;
    return {
      statuses: parsed.statuses && typeof parsed.statuses === "object" ? parsed.statuses : {},
      notes: parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {},
      appliedAt: parsed.appliedAt && typeof parsed.appliedAt === "object" ? parsed.appliedAt : {},
      excludedKeywords: Array.isArray(parsed.excludedKeywords) ? parsed.excludedKeywords : [],
      includeExtendedZones: Boolean(parsed.includeExtendedZones),
    };
  } catch {
    return { ...DEFAULT_LOCAL_STATE };
  }
}

export function saveLocalUserState(state: LocalUserState): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota errors
  }
}

export async function fetchStaticDataset(cacheBust = false): Promise<StaticDataset> {
  const url = cacheBust ? `./data/jobs.json?t=${Date.now()}` : "./data/jobs.json";
  const res = await fetch(url, { cache: cacheBust ? "no-store" : "default" });
  if (!res.ok) {
    throw new Error(`No se pudo cargar el listado de avisos (HTTP ${res.status}).`);
  }
  return res.json() as Promise<StaticDataset>;
}

export function hydrateStaticJobs(
  dataset: StaticDataset,
  userState: LocalUserState
): JobItem[] {
  return dataset.jobs.map((raw) => ({
    ...raw,
    user_status: userState.statuses[raw.fingerprint] ?? "nuevo",
    user_notes: userState.notes[raw.fingerprint] ?? "",
    applied_at: userState.appliedAt[raw.fingerprint] ?? null,
  }));
}

function normalizeForSearch(s: string): string {
  return s
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toLowerCase();
}

export function computeStaticStats(
  dataset: StaticDataset,
  jobs: JobItem[],
  userState: LocalUserState
): StatsResponse {
  // Scope active counters to core zones unless user enabled extended zones
  const scoped = userState.includeExtendedZones
    ? jobs
    : jobs.filter(
        (j) =>
          j.zone_group !== "extendida" ||
          j.user_status === "guardado" ||
          j.user_status === "postulado"
      );

  let activos = 0;
  let nuevosUltimoSync = 0;
  let guardados = 0;
  let postulados = 0;
  let descartados = 0;
  let multiSourceMerged = 0;

  const zoneCounts = new Map<string, number>();
  const locCounts = new Map<string, { locality: string; zone_group: string; count: number }>();
  const sourceCounts: Record<string, number> = {};

  for (const j of jobs) {
    if (j.user_status !== "descartado") {
      zoneCounts.set(j.zone_group, (zoneCounts.get(j.zone_group) ?? 0) + 1);
    }
  }

  for (const j of scoped) {
    if (j.user_status === "descartado") {
      descartados += 1;
      continue;
    }
    activos += 1;
    if (j.is_new) nuevosUltimoSync += 1;
    if (j.user_status === "guardado") guardados += 1;
    if (j.user_status === "postulado") postulados += 1;
    if (j.sources.length > 1) multiSourceMerged += 1;

    const existingLoc = locCounts.get(j.locality);
    if (existingLoc) {
      existingLoc.count += 1;
    } else {
      locCounts.set(j.locality, {
        locality: j.locality,
        zone_group: j.zone_group,
        count: 1,
      });
    }

    for (const s of j.sources) {
      sourceCounts[s.source] = (sourceCounts[s.source] ?? 0) + 1;
    }
  }

  const byZone = Array.from(zoneCounts.entries())
    .map(([zone_group, count]) => ({ zone_group, count }))
    .sort((a, b) => b.count - a.count);

  const byLocality = Array.from(locCounts.values()).sort((a, b) => b.count - a.count);

  return {
    counts: {
      total_all: scoped.length,
      activos,
      nuevos_ultimo_sync: nuevosUltimoSync,
      guardados,
      postulados,
      descartados,
    },
    multi_source_merged: multiSourceMerged,
    by_zone: byZone,
    by_locality: byLocality,
    by_source: sourceCounts,
    latest_sync: {
      id: 0,
      started_at: dataset.generated_at,
      finished_at: dataset.generated_at,
      status: "ok",
      total_fetched: dataset.total_fetched,
      total_matched_geo: dataset.total_matched_geo,
      new_jobs: dataset.new_jobs,
      updated_jobs: 0,
      source_stats: dataset.source_stats,
    },
  };
}

export function filterStaticJobs(
  jobs: JobItem[],
  userState: LocalUserState,
  params: JobQueryParams
): JobsResponse {
  const excludedLower = (userState.excludedKeywords ?? [])
    .map((k) => normalizeForSearch(k.trim()))
    .filter(Boolean);

  const searchTerms = normalizeForSearch(params.q.trim())
    .split(/\s+/)
    .filter(Boolean);

  let cutoffDateStr: string | null = null;
  if (params.days !== null && params.days > 0) {
    const d = new Date();
    d.setDate(d.getDate() - params.days);
    cutoffDateStr = d.toISOString().slice(0, 10);
  }

  const filtered = jobs.filter((j) => {
    // Extended zone visibility: show if enabled, or explicitly filtered to extendida, or saved/applied
    if (
      !userState.includeExtendedZones &&
      j.zone_group === "extendida" &&
      params.zone_group !== "extendida" &&
      !params.locality &&
      params.status !== "guardado" &&
      params.status !== "postulado"
    ) {
      return false;
    }

    // Status filter
    if (params.status === "activos") {
      if (j.user_status === "descartado") return false;
    } else if (params.status !== "todos") {
      if (j.user_status !== params.status) return false;
    }

    if (params.only_new && !j.is_new) return false;

    if (params.zone_group && j.zone_group !== params.zone_group) return false;
    if (params.locality && j.locality !== params.locality) return false;

    if (params.source && !j.sources.some((s) => s.source === params.source)) {
      return false;
    }

    if (params.modality) {
      const mod = normalizeForSearch(j.modality ?? "");
      if (params.modality === "remoto") {
        if (!mod.includes("remoto") && !mod.includes("casa")) return false;
      } else if (params.modality === "hibrido") {
        if (!mod.includes("hibrid") && !mod.includes("presencial y remoto")) return false;
      } else if (params.modality === "presencial") {
        if (!mod.includes("presencial") || mod.includes("remoto")) return false;
      }
    }

    if (cutoffDateStr && (j.published_at || "") < cutoffDateStr) return false;

    if (
      (params.status === "activos" || params.status === "nuevo") &&
      excludedLower.length > 0
    ) {
      const normTitle = normalizeForSearch(j.title);
      if (excludedLower.some((kw) => normTitle.includes(kw))) return false;
    }

    if (searchTerms.length > 0) {
      const haystack = normalizeForSearch(
        `${j.title} ${j.company} ${j.locality} ${j.description} ${j.user_notes}`
      );
      if (!searchTerms.every((t) => haystack.includes(t))) return false;
    }

    return true;
  });

  filtered.sort((a, b) => {
    if (params.sort === "empresa") {
      const cmp = a.company.localeCompare(b.company, "es", { sensitivity: "base" });
      if (cmp !== 0) return cmp;
      return (b.published_at || "").localeCompare(a.published_at || "");
    }
    if (params.sort === "detectados") {
      return (b.first_seen_at || "").localeCompare(a.first_seen_at || "");
    }
    // recientes
    const dCmp = (b.published_at || "").localeCompare(a.published_at || "");
    if (dCmp !== 0) return dCmp;
    if (a.is_new !== b.is_new) return a.is_new ? -1 : 1;
    return a.id - b.id;
  });

  return {
    total: filtered.length,
    items: filtered.slice(params.offset, params.offset + params.limit),
  };
}

function csvCell(val: string): string {
  const escaped = val.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function downloadStaticCsv(jobs: JobItem[]): void {
  const header = [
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
  ];
  const lines = [
    header.map(csvCell).join(","),
    ...jobs.map((j) =>
      [
        j.title,
        j.company,
        j.locality,
        j.zone_group,
        j.modality ?? "",
        j.salary ?? "",
        j.published_at ?? "",
        j.user_status,
        j.sources.map((s) => s.source_label).join(" / "),
        j.primary_url,
        j.user_notes ?? "",
      ]
        .map(csvCell)
        .join(",")
    ),
  ];

  const blob = new Blob(["\ufeff" + lines.join("\r\n")], {
    type: "text/csv;charset=utf-8;",
  });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "empleos-zona-noroeste.csv";
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
