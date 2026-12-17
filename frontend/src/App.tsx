import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  ArrowsClockwise,
  MagnifyingGlass,
  SlidersHorizontal,
  X,
} from "@phosphor-icons/react";
import {
  fetchJobs,
  fetchMeta,
  fetchSettings,
  fetchStats,
  fetchSyncStatus,
  patchJob,
  saveSettings,
  triggerSync,
} from "./api";
import { Header } from "./components/Header";
import { JobCard } from "./components/JobCard";
import { JobDrawer } from "./components/JobDrawer";
import { PublicPrefsModal } from "./components/PublicPrefsModal";
import { SettingsModal } from "./components/SettingsModal";
import { Sidebar } from "./components/Sidebar";
import { SyncBar } from "./components/SyncBar";
import {
  computeStaticStats,
  DEFAULT_LOCAL_STATE,
  downloadStaticCsv,
  fetchStaticDataset,
  filterStaticJobs,
  hydrateStaticJobs,
  loadLocalUserState,
  saveLocalUserState,
  type LocalUserState,
  type StaticDataset,
} from "./staticStore";
import type {
  AppSettings,
  JobItem,
  JobQueryParams,
  MetaResponse,
  StatsResponse,
  SyncStatusResponse,
  UserJobStatus,
} from "./types";
import { ZONE_SHORT_LABELS } from "./utils";

const BUILD_STATIC_MODE = import.meta.env.VITE_STATIC_MODE === "true";

const INITIAL_PARAMS: JobQueryParams = {
  q: "",
  zone_group: "",
  locality: "",
  source: "",
  modality: "",
  status: "activos",
  only_new: false,
  days: null,
  sort: "recientes",
  limit: 60,
  offset: 0,
};

export function App() {
  const [isStaticMode, setIsStaticMode] = useState<boolean>(BUILD_STATIC_MODE);
  const [staticDataset, setStaticDataset] = useState<StaticDataset | null>(null);
  const [localUserState, setLocalUserState] = useState<LocalUserState>(() =>
    loadLocalUserState()
  );
  const [reloadingStatic, setReloadingStatic] = useState(false);

  const [meta, setMeta] = useState<MetaResponse | null>(null);
  const [serverStats, setServerStats] = useState<StatsResponse | null>(null);
  const [settings, setSettings] = useState<AppSettings | null>(null);
  const [syncStatus, setSyncStatus] = useState<SyncStatusResponse | null>(null);

  const [params, setParams] = useState<JobQueryParams>(INITIAL_PARAMS);
  const [searchInput, setSearchInput] = useState("");
  const [serverJobs, setServerJobs] = useState<JobItem[]>([]);
  const [serverTotal, setServerTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const [selectedJobId, setSelectedJobId] = useState<number | null>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [mobileFiltersOpen, setMobileFiltersOpen] = useState(false);
  const [showGoogleBanner, setShowGoogleBanner] = useState(true);

  const wasSyncingRef = useRef(false);

  // Debounce search text into query params
  useEffect(() => {
    const timer = setTimeout(() => {
      setParams((prev) =>
        prev.q === searchInput ? prev : { ...prev, q: searchInput, offset: 0 }
      );
    }, 200);
    return () => clearTimeout(timer);
  }, [searchInput]);

  // --- Static dataset loader ---
  const loadStaticData = useCallback(async (cacheBust = false) => {
    if (cacheBust) {
      setReloadingStatic(true);
    } else {
      setLoading(true);
    }
    setError(null);
    try {
      const ds = await fetchStaticDataset(cacheBust);
      setStaticDataset(ds);
      setMeta({
        zones: ds.zones,
        sources: ds.sources,
        quick_links: ds.quick_links,
      });
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "No se pudo cargar el listado de avisos."
      );
    } finally {
      setLoading(false);
      setReloadingStatic(false);
    }
  }, []);

  // --- Server API loader (local FastAPI mode) ---
  const loadAuxServerData = useCallback(async () => {
    try {
      const [m, st, cfg, syn] = await Promise.all([
        fetchMeta(),
        fetchStats(),
        fetchSettings(),
        fetchSyncStatus(),
      ]);
      setMeta(m);
      setServerStats(st);
      setSettings(cfg);
      setSyncStatus(syn);
      return true;
    } catch {
      return false;
    }
  }, []);

  const loadServerJobs = useCallback(
    async (queryParams: JobQueryParams, append = false) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);
      try {
        const res = await fetchJobs(queryParams);
        setServerTotal(res.total);
        setServerJobs((prev) => (append ? [...prev, ...res.items] : res.items));
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "Error al cargar los avisos."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    []
  );

  // Bootstrap: load static dataset directly in static mode, or try local API with automatic static fallback
  useEffect(() => {
    if (BUILD_STATIC_MODE) {
      setIsStaticMode(true);
      loadStaticData(false);
      return;
    }
    let cancelled = false;
    (async () => {
      const apiOk = await loadAuxServerData();
      if (cancelled) return;
      if (!apiOk) {
        setIsStaticMode(true);
        await loadStaticData(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [loadAuxServerData, loadStaticData]);

  // Query server jobs only in server mode
  useEffect(() => {
    if (isStaticMode) return;
    loadServerJobs(params, params.offset > 0);
  }, [isStaticMode, params, loadServerJobs]);

  // Poll sync progress only in server mode while a sync is actively running
  useEffect(() => {
    if (isStaticMode) return;
    const isRunning = Boolean(syncStatus?.live.running);
    if (!isRunning) {
      if (wasSyncingRef.current) {
        wasSyncingRef.current = false;
        loadAuxServerData();
        loadServerJobs({ ...params, offset: 0 }, false);
      }
      return;
    }
    wasSyncingRef.current = true;
    const interval = setInterval(async () => {
      try {
        const syn = await fetchSyncStatus();
        setSyncStatus(syn);
      } catch {
        // Ignore transient poll errors
      }
    }, 1500);
    return () => clearInterval(interval);
  }, [isStaticMode, syncStatus?.live.running, loadAuxServerData, loadServerJobs, params]);

  // --- Computed static jobs & stats ---
  const hydratedStaticJobs = useMemo(() => {
    if (!isStaticMode || !staticDataset) return [];
    return hydrateStaticJobs(staticDataset, localUserState);
  }, [isStaticMode, staticDataset, localUserState]);

  const staticStats = useMemo(() => {
    if (!isStaticMode || !staticDataset) return null;
    return computeStaticStats(staticDataset, hydratedStaticJobs, localUserState);
  }, [isStaticMode, staticDataset, hydratedStaticJobs, localUserState]);

  const staticFiltered = useMemo(() => {
    if (!isStaticMode) return { total: 0, items: [] as JobItem[] };
    return filterStaticJobs(hydratedStaticJobs, localUserState, {
      ...params,
      offset: 0,
      limit: params.offset + params.limit,
    });
  }, [isStaticMode, hydratedStaticJobs, localUserState, params]);

  const stats = isStaticMode ? staticStats : serverStats;
  const jobs = isStaticMode ? staticFiltered.items : serverJobs;
  const total = isStaticMode ? staticFiltered.total : serverTotal;

  const selectedJob = useMemo(() => {
    if (selectedJobId === null) return null;
    if (isStaticMode) {
      return hydratedStaticJobs.find((j) => j.id === selectedJobId) ?? null;
    }
    return serverJobs.find((j) => j.id === selectedJobId) ?? null;
  }, [selectedJobId, isStaticMode, hydratedStaticJobs, serverJobs]);

  const handleSync = async () => {
    if (isStaticMode) {
      await loadStaticData(true);
      return;
    }
    try {
      await triggerSync();
      const syn = await fetchSyncStatus();
      setSyncStatus(syn);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "No se pudo iniciar la actualización."
      );
    }
  };

  const handleUpdateJob = async (
    jobId: number,
    patch: { user_status?: UserJobStatus; user_notes?: string }
  ) => {
    if (isStaticMode) {
      const target = hydratedStaticJobs.find((j) => j.id === jobId);
      if (!target) return;
      const fp = target.fingerprint;
      setLocalUserState((prev) => {
        const next: LocalUserState = {
          ...prev,
          statuses: { ...prev.statuses },
          notes: { ...prev.notes },
          appliedAt: { ...prev.appliedAt },
        };
        if (patch.user_status !== undefined) {
          if (patch.user_status === "nuevo") {
            delete next.statuses[fp];
          } else {
            next.statuses[fp] = patch.user_status;
          }
          if (patch.user_status === "postulado" && !next.appliedAt[fp]) {
            next.appliedAt[fp] = new Date().toISOString();
          }
        }
        if (patch.user_notes !== undefined) {
          if (patch.user_notes.trim() === "") {
            delete next.notes[fp];
          } else {
            next.notes[fp] = patch.user_notes;
          }
        }
        saveLocalUserState(next);
        return next;
      });
      return;
    }

    const updated = await patchJob(jobId, patch);
    setServerJobs((prev) => {
      if (patch.user_status === "descartado" && params.status === "activos") {
        return prev.filter((item) => item.id !== jobId);
      }
      if (
        patch.user_status &&
        params.status !== "activos" &&
        params.status !== "todos" &&
        patch.user_status !== params.status
      ) {
        return prev.filter((item) => item.id !== jobId);
      }
      return prev.map((item) => (item.id === jobId ? updated : item));
    });
    fetchStats().then(setServerStats).catch(() => {});
  };

  const handleCardStatusChange = (job: JobItem, status: UserJobStatus) => {
    handleUpdateJob(job.id, { user_status: status }).catch(() => {});
  };

  const handleSaveServerSettings = async (
    patch: Partial<AppSettings>,
    triggerNewSync: boolean
  ) => {
    const updated = await saveSettings(patch);
    setSettings(updated);
    if (triggerNewSync) {
      await handleSync();
    } else {
      loadServerJobs({ ...params, offset: 0 }, false);
    }
  };

  const handleSavePublicPrefs = (next: LocalUserState) => {
    setLocalUserState(next);
    saveLocalUserState(next);
  };

  const handleResetPublicTracking = () => {
    setLocalUserState((prev) => {
      const next: LocalUserState = {
        ...DEFAULT_LOCAL_STATE,
        excludedKeywords: prev.excludedKeywords,
        includeExtendedZones: prev.includeExtendedZones,
      };
      saveLocalUserState(next);
      return next;
    });
  };

  const handleExportStaticCsv = () => {
    const allMatching = filterStaticJobs(hydratedStaticJobs, localUserState, {
      ...params,
      offset: 0,
      limit: 5000,
    });
    downloadStaticCsv(allMatching.items);
  };

  const handleParamsChange = (patch: Partial<JobQueryParams>) => {
    setParams((prev) => ({ ...prev, ...patch }));
  };

  const resetFilters = () => {
    setSearchInput("");
    setParams({
      ...INITIAL_PARAMS,
      status: params.status,
    });
  };

  const activeFilters = useMemo(() => {
    const list: Array<{ label: string; clear: () => void }> = [];
    if (params.q.trim()) {
      list.push({
        label: `Búsqueda: "${params.q.trim()}"`,
        clear: () => {
          setSearchInput("");
          handleParamsChange({ q: "", offset: 0 });
        },
      });
    }
    if (params.zone_group) {
      list.push({
        label: `Zona: ${ZONE_SHORT_LABELS[params.zone_group] || params.zone_group}`,
        clear: () => handleParamsChange({ zone_group: "", offset: 0 }),
      });
    }
    if (params.locality) {
      list.push({
        label: `Localidad: ${params.locality}`,
        clear: () => handleParamsChange({ locality: "", offset: 0 }),
      });
    }
    if (params.source) {
      const label =
        meta?.sources.find((s) => s.id === params.source)?.label ?? params.source;
      list.push({
        label: `Portal: ${label}`,
        clear: () => handleParamsChange({ source: "", offset: 0 }),
      });
    }
    if (params.modality) {
      list.push({
        label: `Modalidad: ${params.modality}`,
        clear: () => handleParamsChange({ modality: "", offset: 0 }),
      });
    }
    if (params.days !== null) {
      list.push({
        label: `Últimos ${params.days} días`,
        clear: () => handleParamsChange({ days: null, offset: 0 }),
      });
    }
    if (params.only_new) {
      list.push({
        label: "Solo nuevos recientes",
        clear: () => handleParamsChange({ only_new: false, offset: 0 }),
      });
    }
    return list;
  }, [params, meta]);

  const exportUrl = useMemo(() => {
    const sp = new URLSearchParams();
    sp.set("status", params.status);
    if (params.zone_group) sp.set("zone_group", params.zone_group);
    if (params.q.trim()) sp.set("q", params.q.trim());
    return `/api/jobs/export.csv?${sp.toString()}`;
  }, [params.status, params.zone_group, params.q]);

  const syncRunning = isStaticMode
    ? reloadingStatic
    : Boolean(syncStatus?.live.running);

  const lastSyncAt = isStaticMode
    ? staticDataset?.generated_at
    : syncStatus?.latest?.finished_at ?? syncStatus?.latest?.started_at;

  const latestSyncRecord = isStaticMode
    ? staticStats?.latest_sync ?? null
    : syncStatus?.latest ?? null;

  return (
    <div className="min-h-[100dvh] bg-[#F6F7F8] text-gray-900">
      <Header
        isStaticMode={isStaticMode}
        syncRunning={syncRunning}
        lastSyncAt={lastSyncAt}
        hasSerpApiKey={Boolean(settings?.has_serpapi_key)}
        exportUrl={exportUrl}
        onExportCsv={isStaticMode ? handleExportStaticCsv : undefined}
        onSync={handleSync}
        onOpenSettings={() => setSettingsOpen(true)}
        onOpenMobileFilters={() => setMobileFiltersOpen(true)}
      />

      <div className="mx-auto max-w-[1400px] px-4 py-5 sm:px-6">
        <div className="grid grid-cols-1 lg:grid-cols-[268px_minmax(0,1fr)] gap-6 items-start">
          {/* Desktop sticky sidebar */}
          <aside className="hidden lg:block sticky top-20 max-h-[calc(100dvh-6rem)] overflow-y-auto pr-1">
            <Sidebar
              params={params}
              stats={stats}
              meta={meta}
              onChange={handleParamsChange}
            />
          </aside>

          {/* Mobile sidebar drawer */}
          {mobileFiltersOpen && (
            <div className="fixed inset-0 z-50 flex lg:hidden bg-gray-900/40 backdrop-blur-[1px]">
              <div className="relative z-10 h-full w-80 max-w-[85vw] overflow-y-auto bg-white p-4 shadow-xl">
                <Sidebar
                  params={params}
                  stats={stats}
                  meta={meta}
                  onChange={handleParamsChange}
                  onCloseMobile={() => setMobileFiltersOpen(false)}
                />
              </div>
              <div
                className="flex-1"
                onClick={() => setMobileFiltersOpen(false)}
              />
            </div>
          )}

          {/* Main content column */}
          <main className="min-w-0 space-y-4">
            <SyncBar
              isStaticMode={isStaticMode}
              running={isStaticMode ? false : syncRunning}
              liveProgress={syncStatus?.live.progress ?? {}}
              latestSync={latestSyncRecord}
              sourceCounts={stats?.by_source}
              hasSerpApiKey={Boolean(settings?.has_serpapi_key)}
              showGoogleBanner={showGoogleBanner}
              onDismissGoogleBanner={() => setShowGoogleBanner(false)}
              onOpenSettings={() => setSettingsOpen(true)}
            />

            {/* Search & Sort Toolbar */}
            <div className="rounded-[10px] border border-gray-200 bg-white p-3.5 space-y-3">
              <div className="flex flex-col sm:flex-row gap-2.5">
                <div className="relative flex-1">
                  <label htmlFor="job-search-input" className="sr-only">
                    Buscar avisos por puesto, empresa o palabra clave
                  </label>
                  <MagnifyingGlass
                    size={17}
                    className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-gray-400"
                  />
                  <input
                    id="job-search-input"
                    type="text"
                    value={searchInput}
                    onChange={(e) => setSearchInput(e.target.value)}
                    placeholder="Buscar por puesto, empresa o rubro (ej.: administrativo, operario, ventas, logística)..."
                    className="h-10 w-full rounded-[10px] border border-gray-200 bg-[#F9FAFB] pl-9 pr-9 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0F766E] focus:bg-white transition"
                  />
                  {searchInput && (
                    <button
                      type="button"
                      onClick={() => setSearchInput("")}
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 rounded-md p-1 text-gray-400 hover:bg-gray-200/70 hover:text-gray-700 cursor-pointer"
                      aria-label="Borrar búsqueda"
                    >
                      <X size={14} />
                    </button>
                  )}
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <label htmlFor="sort-select" className="sr-only">
                    Ordenar resultados
                  </label>
                  <div className="relative flex items-center">
                    <SlidersHorizontal
                      size={15}
                      className="pointer-events-none absolute left-3 text-gray-400"
                    />
                    <select
                      id="sort-select"
                      value={params.sort}
                      onChange={(e) =>
                        handleParamsChange({
                          sort: e.target.value as JobQueryParams["sort"],
                          offset: 0,
                        })
                      }
                      className="h-10 rounded-[10px] border border-gray-200 bg-white pl-8 pr-3 text-sm font-medium text-gray-700 focus:border-[#0F766E]"
                    >
                      <option value="recientes">Más recientes</option>
                      <option value="detectados">Recién detectados</option>
                      <option value="empresa">Empresa (A–Z)</option>
                    </select>
                  </div>
                </div>
              </div>

              {/* Active filters & summary line */}
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-500">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-mono text-gray-700">
                    {total} {total === 1 ? "aviso" : "avisos"}
                  </span>
                  {stats &&
                    stats.multi_source_merged > 0 &&
                    params.status === "activos" && (
                      <span>
                        · {stats.multi_source_merged} duplicados entre portales fusionados
                      </span>
                    )}
                </div>

                {activeFilters.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {activeFilters.map((f) => (
                      <button
                        key={f.label}
                        type="button"
                        onClick={f.clear}
                        className="inline-flex items-center gap-1 rounded-md border border-teal-200 bg-teal-50 px-2 py-0.5 text-[11px] font-medium text-[#0F766E] hover:bg-teal-100 cursor-pointer"
                      >
                        <span>{f.label}</span>
                        <X size={11} />
                      </button>
                    ))}
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="ml-1 text-[11px] font-semibold text-gray-600 hover:text-gray-900 underline cursor-pointer"
                    >
                      Limpiar
                    </button>
                  </div>
                )}
              </div>
            </div>

            {/* Inline error banner */}
            {error && (
              <div className="rounded-[10px] border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800">
                {error}
              </div>
            )}

            {/* Job Feed */}
            {loading ? (
              <div className="space-y-3" aria-busy="true">
                {Array.from({ length: 6 }).map((_, idx) => (
                  <div
                    key={idx}
                    className="rounded-[10px] border border-gray-200 bg-white p-4 animate-pulse space-y-2.5"
                  >
                    <div className="flex gap-2">
                      <div className="h-4 w-16 rounded bg-gray-200" />
                      <div className="h-4 w-20 rounded bg-gray-200" />
                    </div>
                    <div className="h-5 w-2/3 rounded bg-gray-200" />
                    <div className="flex gap-4">
                      <div className="h-3.5 w-28 rounded bg-gray-100" />
                      <div className="h-3.5 w-24 rounded bg-gray-100" />
                      <div className="h-3.5 w-20 rounded bg-gray-100" />
                    </div>
                  </div>
                ))}
              </div>
            ) : jobs.length === 0 ? (
              <div className="rounded-[10px] border border-gray-200 bg-white px-6 py-12 text-center space-y-3">
                <p className="text-base font-semibold text-gray-900">
                  No hay avisos para los filtros actuales
                </p>
                <p className="mx-auto max-w-md text-sm text-gray-500">
                  {activeFilters.length > 0
                    ? "Probá limpiar algún filtro o ampliar la búsqueda a otra localidad de la zona."
                    : isStaticMode
                    ? "Todavía no marcaste avisos en esta vista."
                    : "Tocá «Actualizar» para consultar ahora Bumeran, ZonaJobs, Computrabajo, Indeed y Google Jobs."}
                </p>
                <div className="flex justify-center gap-2 pt-1">
                  {activeFilters.length > 0 && (
                    <button
                      type="button"
                      onClick={resetFilters}
                      className="inline-flex h-9 items-center rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-semibold text-gray-800 hover:bg-gray-50 cursor-pointer"
                    >
                      Limpiar filtros
                    </button>
                  )}
                  {!isStaticMode && (
                    <button
                      type="button"
                      onClick={handleSync}
                      disabled={syncRunning}
                      className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-60 cursor-pointer"
                    >
                      <ArrowsClockwise size={15} weight="bold" />
                      <span>Buscar avisos ahora</span>
                    </button>
                  )}
                </div>
              </div>
            ) : (
              <div className="space-y-2.5">
                {jobs.map((job) => (
                  <JobCard
                    key={job.fingerprint}
                    job={job}
                    selected={selectedJob?.id === job.id}
                    onSelect={(j) => setSelectedJobId(j.id)}
                    onStatusChange={handleCardStatusChange}
                  />
                ))}

                {jobs.length < total && (
                  <div className="pt-2 flex justify-center">
                    <button
                      type="button"
                      disabled={loadingMore}
                      onClick={() =>
                        handleParamsChange({ offset: jobs.length })
                      }
                      className="inline-flex h-10 items-center justify-center rounded-lg border border-gray-300 bg-white px-5 text-sm font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-50 active:scale-[0.98] transition cursor-pointer"
                    >
                      {loadingMore
                        ? "Cargando más avisos..."
                        : `Cargar más avisos (${total - jobs.length} restantes)`}
                    </button>
                  </div>
                )}
              </div>
            )}
          </main>
        </div>
      </div>

      <JobDrawer
        job={selectedJob}
        isStaticMode={isStaticMode}
        onClose={() => setSelectedJobId(null)}
        onUpdate={handleUpdateJob}
      />

      {isStaticMode ? (
        <PublicPrefsModal
          open={settingsOpen}
          userState={localUserState}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSavePublicPrefs}
          onResetTracking={handleResetPublicTracking}
        />
      ) : (
        <SettingsModal
          open={settingsOpen}
          settings={settings}
          meta={meta}
          onClose={() => setSettingsOpen(false)}
          onSave={handleSaveServerSettings}
        />
      )}
    </div>
  );
}
