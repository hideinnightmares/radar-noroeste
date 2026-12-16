import {
  ArrowSquareOut,
  BookmarkSimple,
  Briefcase,
  Buildings,
  CheckCircle,
  Clock,
  CurrencyDollar,
  Eye,
  EyeSlash,
  MapPin,
  NotePencil,
} from "@phosphor-icons/react";
import type { JobItem, UserJobStatus } from "../types";
import { formatRelativeDate, SOURCE_STYLE } from "../utils";

interface JobCardProps {
  job: JobItem;
  selected: boolean;
  onSelect: (job: JobItem) => void;
  onStatusChange: (job: JobItem, status: UserJobStatus) => void;
}

export function JobCard({
  job,
  selected,
  onSelect,
  onStatusChange,
}: JobCardProps) {
  const isSaved = job.user_status === "guardado";
  const isApplied = job.user_status === "postulado";
  const isDiscarded = job.user_status === "descartado";

  return (
    <article
      onClick={() => onSelect(job)}
      className={`group relative rounded-[10px] border bg-white p-4 transition cursor-pointer ${
        selected
          ? "border-[#0F766E] ring-1 ring-[#0F766E]/20"
          : "border-gray-200 hover:border-gray-300"
      }`}
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="min-w-0 flex-1 space-y-1.5">
          {/* Top badges row */}
          <div className="flex flex-wrap items-center gap-1.5">
            {job.is_new && !isApplied && !isDiscarded && (
              <span className="inline-flex items-center rounded-md bg-teal-50 px-2 py-0.5 text-[11px] font-semibold text-[#0F766E] border border-teal-200">
                Nuevo
              </span>
            )}
            {isApplied && (
              <span className="inline-flex items-center gap-1 rounded-md bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-800 border border-emerald-200">
                <CheckCircle size={12} weight="fill" />
                Postulado
              </span>
            )}
            {isSaved && (
              <span className="inline-flex items-center gap-1 rounded-md bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-800 border border-amber-200">
                <BookmarkSimple size={12} weight="fill" />
                Guardado
              </span>
            )}
            {job.badges.includes("Urgente") && (
              <span className="inline-flex items-center rounded-md bg-rose-50 px-2 py-0.5 text-[11px] font-semibold text-rose-700 border border-rose-200">
                Urgente
              </span>
            )}
            {job.sources.map((src) => {
              const style = SOURCE_STYLE[src.source] ?? SOURCE_STYLE.bumeran;
              return (
                <span
                  key={`${src.source}-${src.url}`}
                  className={`inline-flex items-center rounded-md border px-2 py-0.5 text-[11px] font-medium ${style.bg} ${style.text} ${style.border}`}
                >
                  {src.source_label}
                  {src.via ? ` · ${src.via.replace(/^v[ií]a\s+/i, "")}` : ""}
                </span>
              );
            })}
          </div>

          {/* Title */}
          <h3 className="text-[15px] font-semibold leading-snug text-gray-900 group-hover:text-[#0F766E] transition">
            {job.title}
          </h3>

          {/* Metadata row */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-gray-600">
            <span className="inline-flex items-center gap-1.5 font-medium text-gray-800">
              <Buildings size={14} className="text-gray-400 shrink-0" />
              <span className="truncate max-w-[240px]">{job.company}</span>
            </span>

            <span className="inline-flex items-center gap-1 text-gray-700">
              <MapPin size={14} className="text-[#0F766E] shrink-0" />
              <span>{job.locality}</span>
            </span>

            {job.modality && (
              <span className="inline-flex items-center gap-1 text-gray-600">
                <Briefcase size={14} className="text-gray-400 shrink-0" />
                <span>{job.modality}</span>
              </span>
            )}

            {job.salary && (
              <span className="inline-flex items-center gap-1 font-medium text-gray-800">
                <CurrencyDollar size={14} className="text-gray-400 shrink-0" />
                <span>{job.salary}</span>
              </span>
            )}

            <span
              className="inline-flex items-center gap-1 font-mono text-[11px] text-gray-500"
              title={`Publicado: ${job.published_at}`}
            >
              <Clock size={13} className="text-gray-400 shrink-0" />
              <span>{formatRelativeDate(job.published_at)}</span>
            </span>
          </div>

          {/* Description snippet if available */}
          {job.description && (
            <p className="line-clamp-2 text-xs leading-relaxed text-gray-500 pt-0.5">
              {job.description}
            </p>
          )}

          {/* User note preview */}
          {job.user_notes && (
            <div className="inline-flex items-center gap-1.5 rounded-md bg-gray-50 border border-gray-200 px-2 py-1 text-xs text-gray-700 mt-1">
              <NotePencil size={13} className="text-[#0F766E] shrink-0" />
              <span className="line-clamp-1">{job.user_notes}</span>
            </div>
          )}
        </div>

        {/* Action controls */}
        <div
          className="flex sm:flex-col items-center sm:items-end justify-between gap-2 shrink-0"
          onClick={(e) => e.stopPropagation()}
        >
          <a
            href={job.primary_url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-lg bg-[#0F766E] px-3 text-xs font-semibold text-white hover:bg-[#115E59] active:scale-[0.98] transition"
          >
            <span>Abrir aviso</span>
            <ArrowSquareOut size={13} weight="bold" />
          </a>

          <div className="flex items-center gap-1">
            <button
              type="button"
              onClick={() =>
                onStatusChange(job, isSaved ? "nuevo" : "guardado")
              }
              title={isSaved ? "Quitar de guardados" : "Guardar para revisar"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer active:scale-[0.97] ${
                isSaved
                  ? "border-amber-300 bg-amber-50 text-amber-700"
                  : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <BookmarkSimple size={15} weight={isSaved ? "fill" : "regular"} />
            </button>

            <button
              type="button"
              onClick={() =>
                onStatusChange(job, isApplied ? "nuevo" : "postulado")
              }
              title={isApplied ? "Desmarcar postulación" : "Marcar como postulado"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer active:scale-[0.97] ${
                isApplied
                  ? "border-emerald-300 bg-emerald-50 text-emerald-700"
                  : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              <CheckCircle size={15} weight={isApplied ? "fill" : "regular"} />
            </button>

            <button
              type="button"
              onClick={() =>
                onStatusChange(job, isDiscarded ? "nuevo" : "descartado")
              }
              title={isDiscarded ? "Restaurar aviso" : "Descartar / ocultar"}
              className={`inline-flex h-8 w-8 items-center justify-center rounded-lg border transition cursor-pointer active:scale-[0.97] ${
                isDiscarded
                  ? "border-gray-400 bg-gray-100 text-gray-800"
                  : "border-gray-200 bg-white text-gray-500 hover:bg-gray-50 hover:text-gray-900"
              }`}
            >
              {isDiscarded ? <Eye size={15} /> : <EyeSlash size={15} />}
            </button>
          </div>
        </div>
      </div>
    </article>
  );
}
