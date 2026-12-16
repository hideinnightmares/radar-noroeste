import {
  ArrowsClockwise,
  Compass,
  DownloadSimple,
  FadersHorizontal,
  GearSix,
} from "@phosphor-icons/react";
import { formatSyncTimestamp } from "../utils";

interface HeaderProps {
  isStaticMode: boolean;
  syncRunning: boolean;
  lastSyncAt?: string | null;
  hasSerpApiKey: boolean;
  exportUrl: string;
  onExportCsv?: () => void;
  onSync: () => void;
  onOpenSettings: () => void;
  onOpenMobileFilters: () => void;
}

export function Header({
  isStaticMode,
  syncRunning,
  lastSyncAt,
  hasSerpApiKey,
  exportUrl,
  onExportCsv,
  onSync,
  onOpenSettings,
  onOpenMobileFilters,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 h-16 border-b border-gray-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex h-full max-w-[1400px] items-center justify-between gap-4 px-4 sm:px-6">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onOpenMobileFilters}
            className="inline-flex lg:hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-gray-200 bg-white text-gray-700 hover:bg-gray-50 active:scale-[0.98] transition"
            aria-label="Abrir filtros"
          >
            <FadersHorizontal size={18} />
          </button>

          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-[10px] bg-[#0F766E] text-white">
            <Compass size={20} weight="bold" />
          </div>

          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-base font-bold tracking-tight text-gray-900">
                Radar Noroeste
              </h1>
              <span className="hidden sm:inline-block rounded-md border border-gray-200 bg-gray-50 px-2 py-0.5 font-mono text-[11px] font-medium text-gray-600">
                San Miguel · Bella Vista · Pilar · Moreno
              </span>
            </div>
            <p className="hidden md:block truncate text-xs text-gray-500">
              Actualizado:{" "}
              <span className="font-mono text-gray-700">
                {syncRunning ? "Actualizando..." : formatSyncTimestamp(lastSyncAt)}
              </span>
              {isStaticMode && (
                <span className="text-gray-400"> · auto cada 6 h</span>
              )}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          {isStaticMode && onExportCsv ? (
            <button
              type="button"
              onClick={onExportCsv}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 active:scale-[0.98] transition cursor-pointer"
            >
              <DownloadSimple size={16} />
              <span>CSV</span>
            </button>
          ) : (
            <a
              href={exportUrl}
              className="hidden sm:inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 active:scale-[0.98] transition"
            >
              <DownloadSimple size={16} />
              <span>CSV</span>
            </a>
          )}

          <button
            type="button"
            onClick={onOpenSettings}
            className="relative inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-200 bg-white px-3 text-sm font-medium text-gray-700 hover:bg-gray-50 hover:text-gray-900 active:scale-[0.98] transition cursor-pointer"
          >
            <GearSix size={16} />
            <span className="hidden sm:inline">
              {isStaticMode ? "Preferencias" : "Configuración"}
            </span>
            {!isStaticMode && !hasSerpApiKey && (
              <span
                className="h-2 w-2 rounded-full bg-amber-500"
                title="Google Jobs listo para configurar"
              />
            )}
          </button>

          <button
            type="button"
            onClick={onSync}
            disabled={syncRunning}
            className="inline-flex h-9 items-center gap-2 whitespace-nowrap rounded-lg bg-[#0F766E] px-3.5 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-65 active:scale-[0.98] transition cursor-pointer"
          >
            <ArrowsClockwise
              size={16}
              weight="bold"
              className={syncRunning ? "animate-spin" : ""}
            />
            <span>
              {syncRunning
                ? "Cargando..."
                : isStaticMode
                ? "Recargar"
                : "Actualizar"}
            </span>
          </button>
        </div>
      </div>
    </header>
  );
}
