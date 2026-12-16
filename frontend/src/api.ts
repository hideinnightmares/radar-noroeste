import type {
  AppSettings,
  JobItem,
  JobQueryParams,
  JobsResponse,
  MetaResponse,
  StatsResponse,
  SyncStatusResponse,
  UserJobStatus,
} from "./types";

async function requestJson<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, {
    headers: { "Content-Type": "application/json", ...(init?.headers ?? {}) },
    ...init,
  });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(text || `Error HTTP ${res.status}`);
  }
  return res.json() as Promise<T>;
}

export function fetchMeta(): Promise<MetaResponse> {
  return requestJson<MetaResponse>("/api/meta");
}

export function fetchStats(): Promise<StatsResponse> {
  return requestJson<StatsResponse>("/api/stats");
}

export function fetchJobs(params: JobQueryParams): Promise<JobsResponse> {
  const sp = new URLSearchParams();
  if (params.q.trim()) sp.set("q", params.q.trim());
  if (params.zone_group) sp.set("zone_group", params.zone_group);
  if (params.locality) sp.set("locality", params.locality);
  if (params.source) sp.set("source", params.source);
  if (params.modality) sp.set("modality", params.modality);
  if (params.status) sp.set("status", params.status);
  if (params.only_new) sp.set("only_new", "true");
  if (params.days !== null) sp.set("days", String(params.days));
  sp.set("sort", params.sort);
  sp.set("limit", String(params.limit));
  sp.set("offset", String(params.offset));
  return requestJson<JobsResponse>(`/api/jobs?${sp.toString()}`);
}

export function patchJob(
  jobId: number,
  body: { user_status?: UserJobStatus; user_notes?: string }
): Promise<JobItem> {
  return requestJson<JobItem>(`/api/jobs/${jobId}`, {
    method: "PATCH",
    body: JSON.stringify(body),
  });
}

export function triggerSync(): Promise<{ started: boolean; already_running?: boolean }> {
  return requestJson("/api/sync", { method: "POST" });
}

export function fetchSyncStatus(): Promise<SyncStatusResponse> {
  return requestJson<SyncStatusResponse>("/api/sync/status");
}

export function fetchSettings(): Promise<AppSettings> {
  return requestJson<AppSettings>("/api/settings");
}

export function saveSettings(patch: Partial<AppSettings>): Promise<AppSettings> {
  return requestJson<AppSettings>("/api/settings", {
    method: "PUT",
    body: JSON.stringify(patch),
  });
}

export function testSerpApi(serpapiKey?: string): Promise<{ ok: boolean; message: string; searches_left?: number }> {
  return requestJson("/api/settings/test-serpapi", {
    method: "POST",
    body: JSON.stringify({ serpapi_key: serpapiKey || "" }),
  });
}
