import {
  CheckCircle,
  Key,
  Sparkle,
  SpinnerGap,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import type { SourceSyncProgress, SyncRunRecord } from "../types";

interface SyncBarProps {
  isStaticMode: boolean;
  running: boolean;
  liveProgress: Record<string, SourceSyncProgress>;
  latestSync: SyncRunRecord | null;
  sourceCounts?: Record<string, number>;
  hasSerpApiKey: boolean;
  showGoogleBanner: boolean;
  onDismissGoogleBanner: () => void;
  onOpenSettings: () => void;
}

const STATUS_DOT: Record<string, string> = {
  ok: "bg-teal-600",
  running: "bg-amber-500 animate-pulse",
  needs_api_key: "bg-amber-500",
  rate_limited: "bg-orange-500",
  error: "bg-red-500",
  disabled: "bg-gray-300",
};

export function SyncBar({
  isStaticMode,
  running,
  liveProgress,
  latestSync,
  sourceCounts,
  hasSerpApiKey,
  showGoogleBanner,
  onDismissGoogleBanner,
  onOpenSettings,
}: SyncBarProps) {
  const activeStats = running
    ? liveProgress
    : latestSync?.source_stats ?? {};
  const entries = Object.entries(activeStats).filter(([key, info]) => {
    if (!isStaticMode) return true;
    const retainedCount = sourceCounts?.[key] ?? 0;
    return info.status === "ok" || retainedCount > 0;
  });

  return (
    <div className="space-y-3">
      {!isStaticMode && !hasSerpApiKey && showGoogleBanner && (
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-[10px] border border-teal-200 bg-teal-50/70 px-4 py-3 text-sm text-teal-950">
          <div className="flex items-start gap-2.5">
            <Sparkle size={18} weight="fill" className="mt-0.5 shrink-0 text-[#0F766E]" />
            <div>
              <p className="font-semibold text-gray-900">
                Sumá Google Jobs (incluye LinkedIn, Glassdoor y portales locales)
              </p>
              <p className="text-xs text-gray-700 mt-0.5">
                Bumeran, ZonaJobs, Computrabajo e Indeed ya funcionan directo. Si cargás tu clave gratuita de SerpApi, también se integran los resultados de Google Jobs automáticamente.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={onOpenSettings}
              className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white hover:bg-[#115E59] active:scale-[0.98] transition cursor-pointer"
            >
              <Key size={14} weight="bold" />
              <span>Activar Google Jobs</span>
            </button>
            <button
              type="button"
              onClick={onDismissGoogleBanner}
              className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-teal-100 hover:text-gray-800 transition cursor-pointer"
              aria-label="Ocultar aviso"
            >
              <X size={15} />
            </button>
          </div>
        </div>
      )}

      {(running || entries.length > 0) && (
        <div className="rounded-[10px] border border-gray-200 bg-white px-4 py-2.5">
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2">
            <span className="text-xs font-semibold text-gray-500">
              {running
                ? "Sincronizando portales:"
                : isStaticMode
                ? "Fuentes activas:"
                : "Estado de fuentes:"}
            </span>

            {entries.map(([key, info]) => {
              const retainedCount = sourceCounts?.[key] ?? 0;
              const isCachedFallback =
                isStaticMode && info.status !== "ok" && retainedCount > 0;
              const displayCount = isStaticMode
                ? retainedCount || info.matched
                : info.matched;
              const tooltip = isCachedFallback
                ? `${info.message} Se mantienen ${retainedCount} avisos vigentes del último sync exitoso; se reintenta automáticamente en la próxima actualización.`
                : info.message;

              return (
                <div
                  key={key}
                  title={tooltip}
                  className="inline-flex items-center gap-1.5 text-xs text-gray-700"
                >
                  {info.status === "running" ? (
                    <SpinnerGap size={13} className="animate-spin text-[#0F766E]" />
                  ) : info.status === "ok" ? (
                    <CheckCircle size={13} weight="fill" className="text-[#0F766E]" />
                  ) : isCachedFallback ? (
                    <CheckCircle size={13} weight="duotone" className="text-amber-500" />
                  ) : info.status === "needs_api_key" || info.status === "rate_limited" ? (
                    <WarningCircle size={13} weight="fill" className="text-amber-500" />
                  ) : (
                    <span className={`h-2 w-2 rounded-full ${STATUS_DOT[info.status] || "bg-gray-300"}`} />
                  )}

                  <span className="font-medium text-gray-800">{info.label}</span>
                  {(info.status === "ok" || isCachedFallback) && (
                    <span className="font-mono text-[11px] text-gray-500">
                      {displayCount}
                    </span>
                  )}
                  {isCachedFallback && (
                    <span className="text-[10px] text-amber-700">reciente</span>
                  )}
                  {!isStaticMode && info.status === "needs_api_key" && (
                    <button
                      type="button"
                      onClick={onOpenSettings}
                      className="text-[11px] font-medium text-[#0F766E] underline hover:text-[#115E59] cursor-pointer"
                    >
                      falta clave
                    </button>
                  )}
                  {!isStaticMode && info.status === "rate_limited" && (
                    <span className="text-[11px] text-amber-700">limitado</span>
                  )}
                  {!isStaticMode && info.status === "disabled" && (
                    <span className="text-[11px] text-gray-400">off</span>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}
    </div>
  );
}
