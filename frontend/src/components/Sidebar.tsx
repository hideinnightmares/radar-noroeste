import {
  ArrowSquareOut,
  BookmarkSimple,
  CheckCircle,
  EyeSlash,
  Lightning,
  ListBullets,
  MapPin,
  X,
} from "@phosphor-icons/react";
import type { JobQueryParams, MetaResponse, StatsResponse } from "../types";
import { ZONE_SHORT_LABELS } from "../utils";

interface SidebarProps {
  params: JobQueryParams;
  stats: StatsResponse | null;
  meta: MetaResponse | null;
  onChange: (patch: Partial<JobQueryParams>) => void;
  onCloseMobile?: () => void;
}

export function Sidebar({
  params,
  stats,
  meta,
  onChange,
  onCloseMobile,
}: SidebarProps) {
  const counts = stats?.counts;
  const zoneMap = new Map((stats?.by_zone ?? []).map((z) => [z.zone_group, z.count]));

  const views: Array<{
    key: string;
    label: string;
    count: number;
    icon: React.ReactNode;
    active: boolean;
    onClick: () => void;
  }> = [
    {
      key: "activos",
      label: "Todos los activos",
      count: counts?.activos ?? 0,
      icon: <ListBullets size={16} />,
      active: params.status === "activos" && !params.only_new,
      onClick: () => onChange({ status: "activos", only_new: false, offset: 0 }),
    },
    {
      key: "nuevos",
      label: "Nuevos recientes",
      count: counts?.nuevos_ultimo_sync ?? 0,
      icon: <Lightning size={16} />,
      active: params.status === "activos" && params.only_new,
      onClick: () => onChange({ status: "activos", only_new: true, offset: 0 }),
    },
    {
      key: "guardados",
      label: "Guardados",
      count: counts?.guardados ?? 0,
      icon: <BookmarkSimple size={16} />,
      active: params.status === "guardado",
      onClick: () => onChange({ status: "guardado", only_new: false, offset: 0 }),
    },
    {
      key: "postulados",
      label: "Postulados",
      count: counts?.postulados ?? 0,
      icon: <CheckCircle size={16} />,
      active: params.status === "postulado",
      onClick: () => onChange({ status: "postulado", only_new: false, offset: 0 }),
    },
    {
      key: "descartados",
      label: "Descartados",
      count: counts?.descartados ?? 0,
      icon: <EyeSlash size={16} />,
      active: params.status === "descartado",
      onClick: () => onChange({ status: "descartado", only_new: false, offset: 0 }),
    },
  ];

  const zoneOrder = ["san_miguel", "pilar", "moreno", "alrededores", "extendida"];
  const topLocalities = (stats?.by_locality ?? []).slice(0, 15);

  return (
    <div className="flex h-full flex-col gap-5">
      {onCloseMobile && (
        <div className="flex items-center justify-between border-b border-gray-200 pb-3 lg:hidden">
          <span className="text-sm font-bold text-gray-900">Filtros y vistas</span>
          <button
            type="button"
            onClick={onCloseMobile}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100"
            aria-label="Cerrar filtros"
          >
            <X size={18} />
          </button>
        </div>
      )}

      {/* Personal workflow views */}
      <section>
        <h2 className="mb-2 px-1 text-xs font-semibold text-gray-500">
          Mi seguimiento
        </h2>
        <nav className="space-y-0.5">
          {views.map((v) => (
            <button
              key={v.key}
              type="button"
              onClick={() => {
                v.onClick();
                onCloseMobile?.();
              }}
              className={`flex w-full items-center justify-between rounded-lg px-2.5 py-2 text-sm transition cursor-pointer ${
                v.active
                  ? "bg-teal-50 font-semibold text-[#0F766E]"
                  : "font-medium text-gray-700 hover:bg-gray-100 hover:text-gray-900"
              }`}
            >
              <span className="flex items-center gap-2.5 truncate">
                {v.icon}
                <span className="truncate">{v.label}</span>
              </span>
              <span
                className={`font-mono text-xs ${
                  v.active ? "text-[#0F766E]" : "text-gray-400"
                }`}
              >
                {v.count}
              </span>
            </button>
          ))}
        </nav>
      </section>

      <div className="border-t border-gray-200" />

      {/* Zones */}
      <section>
        <div className="mb-2 flex items-center justify-between px-1">
          <h2 className="text-xs font-semibold text-gray-500">Zonas</h2>
          {(params.zone_group || params.locality) && (
            <button
              type="button"
              onClick={() => onChange({ zone_group: "", locality: "", offset: 0 })}
              className="text-xs font-medium text-[#0F766E] hover:underline cursor-pointer"
            >
              Todas
            </button>
          )}
        </div>
        <div className="space-y-1">
          {zoneOrder.map((zk) => {
            const count = zoneMap.get(zk) ?? 0;
            const active = params.zone_group === zk;
            return (
              <button
                key={zk}
                type="button"
                onClick={() => {
                  onChange({
                    zone_group: active ? "" : zk,
                    locality: "",
                    offset: 0,
                  });
                  onCloseMobile?.();
                }}
                className={`flex w-full items-center justify-between rounded-lg border px-2.5 py-1.5 text-left text-xs transition cursor-pointer ${
                  active
                    ? "border-[#0F766E] bg-teal-50 font-semibold text-[#0F766E]"
                    : "border-transparent bg-transparent font-medium text-gray-700 hover:bg-gray-100"
                }`}
              >
                <span className="truncate">{ZONE_SHORT_LABELS[zk] || zk}</span>
                <span className="font-mono text-[11px] text-gray-400">{count}</span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Specific Localities */}
      {topLocalities.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold text-gray-500">
            Localidades
          </h2>
          <div className="flex flex-wrap gap-1.5">
            {topLocalities.map((loc) => {
              const active = params.locality === loc.locality;
              return (
                <button
                  key={loc.locality}
                  type="button"
                  onClick={() => {
                    onChange({
                      locality: active ? "" : loc.locality,
                      zone_group: "",
                      offset: 0,
                    });
                    onCloseMobile?.();
                  }}
                  className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-xs transition cursor-pointer ${
                    active
                      ? "border-[#0F766E] bg-[#0F766E] font-medium text-white"
                      : "border-gray-200 bg-white text-gray-700 hover:border-gray-300 hover:bg-gray-50"
                  }`}
                >
                  <MapPin size={11} />
                  <span>{loc.locality}</span>
                  <span
                    className={`font-mono text-[10px] ${
                      active ? "text-teal-100" : "text-gray-400"
                    }`}
                  >
                    {loc.count}
                  </span>
                </button>
              );
            })}
          </div>
        </section>
      )}

      <div className="border-t border-gray-200" />

      {/* Source, Modality & Date */}
      <section className="space-y-3">
        <div>
          <label
            htmlFor="filter-source"
            className="mb-1 block px-1 text-xs font-semibold text-gray-500"
          >
            Portal
          </label>
          <select
            id="filter-source"
            value={params.source}
            onChange={(e) => onChange({ source: e.target.value, offset: 0 })}
            className="h-9 w-full rounded-[10px] border border-gray-200 bg-white px-2.5 text-sm text-gray-800 focus:border-[#0F766E]"
          >
            <option value="">Todos los portales</option>
            {(meta?.sources ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.label} ({stats?.by_source?.[s.id] ?? 0})
              </option>
            ))}
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-modality"
            className="mb-1 block px-1 text-xs font-semibold text-gray-500"
          >
            Modalidad
          </label>
          <select
            id="filter-modality"
            value={params.modality}
            onChange={(e) => onChange({ modality: e.target.value, offset: 0 })}
            className="h-9 w-full rounded-[10px] border border-gray-200 bg-white px-2.5 text-sm text-gray-800 focus:border-[#0F766E]"
          >
            <option value="">Cualquier modalidad</option>
            <option value="presencial">Presencial</option>
            <option value="hibrido">Híbrido</option>
            <option value="remoto">Remoto</option>
          </select>
        </div>

        <div>
          <label
            htmlFor="filter-days"
            className="mb-1 block px-1 text-xs font-semibold text-gray-500"
          >
            Publicado
          </label>
          <select
            id="filter-days"
            value={params.days === null ? "" : String(params.days)}
            onChange={(e) =>
              onChange({
                days: e.target.value ? Number(e.target.value) : null,
                offset: 0,
              })
            }
            className="h-9 w-full rounded-[10px] border border-gray-200 bg-white px-2.5 text-sm text-gray-800 focus:border-[#0F766E]"
          >
            <option value="">Cualquier fecha</option>
            <option value="1">Hoy y ayer</option>
            <option value="3">Últimos 3 días</option>
            <option value="7">Última semana</option>
            <option value="15">Últimos 15 días</option>
          </select>
        </div>
      </section>

      <div className="border-t border-gray-200" />

      {/* External pre-filtered shortcuts (Google Jobs, LinkedIn, Municipal) */}
      {meta?.quick_links && meta.quick_links.length > 0 && (
        <section>
          <h2 className="mb-2 px-1 text-xs font-semibold text-gray-500">
            Accesos directos pre-filtrados
          </h2>
          <div className="space-y-1">
            {meta.quick_links.map((ql) => (
              <a
                key={ql.label}
                href={ql.url}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center justify-between gap-2 rounded-lg px-2 py-1.5 text-xs font-medium text-gray-600 hover:bg-gray-100 hover:text-gray-900 transition"
              >
                <span className="truncate">{ql.label}</span>
                <ArrowSquareOut size={13} className="shrink-0 text-gray-400" />
              </a>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
