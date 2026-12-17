export type UserJobStatus = "nuevo" | "guardado" | "postulado" | "descartado";

export interface JobSourceLink {
  source: string;
  source_label: string;
  via?: string | null;
  url: string;
  external_id?: string | null;
}

export interface JobItem {
  id: number;
  fingerprint: string;
  title: string;
  company: string;
  company_logo?: string | null;
  locality: string;
  zone_group: string;
  raw_location?: string | null;
  modality?: string | null;
  work_type?: string | null;
  salary?: string | null;
  description: string;
  primary_url: string;
  primary_source: string;
  sources: JobSourceLink[];
  badges: string[];
  published_at: string;
  first_seen_at: string;
  last_seen_at: string;
  is_new: boolean;
  user_status: UserJobStatus;
  user_notes: string;
  applied_at?: string | null;
}

export interface JobsResponse {
  total: number;
  items: JobItem[];
}

export interface SourceSyncProgress {
  label: string;
  status: "running" | "ok" | "needs_api_key" | "rate_limited" | "disabled" | "error";
  message: string;
  fetched: number;
  matched: number;
  last_ok_at?: string | null;
}

export interface SyncRunRecord {
  id: number;
  started_at: string;
  finished_at?: string | null;
  status: string;
  total_fetched: number;
  total_matched_geo: number;
  new_jobs: number;
  updated_jobs: number;
  source_stats: Record<string, SourceSyncProgress>;
}

export interface SyncStatusResponse {
  live: {
    running: boolean;
    sync_id: number | null;
    started_at: string | null;
    progress: Record<string, SourceSyncProgress>;
  };
  latest: SyncRunRecord | null;
}

export interface StatsResponse {
  counts: {
    total_all: number;
    activos: number;
    nuevos_ultimo_sync: number;
    guardados: number;
    postulados: number;
    descartados: number;
  };
  multi_source_merged: number;
  by_zone: Array<{ zone_group: string; count: number }>;
  by_locality: Array<{ locality: string; zone_group: string; count: number }>;
  by_source: Record<string, number>;
  latest_sync: SyncRunRecord | null;
}

export interface MetaResponse {
  zones: Record<string, { label: string; description: string }>;
  sources: Array<{
    id: string;
    label: string;
    mode: string;
    description: string;
  }>;
  quick_links: Array<{
    label: string;
    category: string;
    url: string;
  }>;
}

export interface AppSettings {
  serpapi_key: string;
  has_serpapi_key: boolean;
  serpapi_key_preview: string;
  auto_sync_hours: number;
  enabled_sources: Record<string, boolean>;
  enabled_zone_groups: Record<string, boolean>;
  google_jobs_queries: string[];
  excluded_keywords: string[];
}

export interface JobQueryParams {
  q: string;
  zone_group: string;
  locality: string;
  source: string;
  modality: string;
  status: "activos" | "nuevo" | "guardado" | "postulado" | "descartado" | "todos";
  only_new: boolean;
  days: number | null;
  sort: "recientes" | "detectados" | "empresa";
  limit: number;
  offset: number;
}
