import { useEffect, useState } from "react";
import {
  ArrowSquareOut,
  BookmarkSimple,
  Briefcase,
  Buildings,
  CheckCircle,
  Clock,
  CurrencyDollar,
  EyeSlash,
  FloppyDisk,
  MapPin,
  X,
} from "@phosphor-icons/react";
import type { JobItem, UserJobStatus } from "../types";
import { formatRelativeDate } from "../utils";

interface JobDrawerProps {
  job: JobItem | null;
  isStaticMode?: boolean;
  onClose: () => void;
  onUpdate: (
    jobId: number,
    patch: { user_status?: UserJobStatus; user_notes?: string }
  ) => Promise<void>;
}

const STATUS_OPTIONS: Array<{
  value: UserJobStatus;
  label: string;
  icon: React.ReactNode;
}> = [
  { value: "nuevo", label: "Pendiente", icon: <Clock size={14} /> },
  { value: "guardado", label: "Guardado", icon: <BookmarkSimple size={14} /> },
  { value: "postulado", label: "Postulado", icon: <CheckCircle size={14} /> },
  { value: "descartado", label: "Descartado", icon: <EyeSlash size={14} /> },
];

export function JobDrawer({ job, isStaticMode = false, onClose, onUpdate }: JobDrawerProps) {
  const [notes, setNotes] = useState("");
  const [savingNotes, setSavingNotes] = useState(false);
  const [notesSaved, setNotesSaved] = useState(false);

  useEffect(() => {
    setNotes(job?.user_notes ?? "");
    setNotesSaved(false);
  }, [job?.id, job?.user_notes]);

  useEffect(() => {
    if (!job) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [job, onClose]);

  if (!job) return null;

  const handleSaveNotes = async () => {
    setSavingNotes(true);
    try {
      await onUpdate(job.id, { user_notes: notes });
      setNotesSaved(true);
      setTimeout(() => setNotesSaved(false), 2000);
    } finally {
      setSavingNotes(false);
    }
  };

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-gray-900/35 backdrop-blur-[1px]">
      <div className="absolute inset-0" onClick={onClose} />
      <aside
        role="dialog"
        aria-label="Detalle del aviso"
        className="relative z-10 flex h-full w-full max-w-xl flex-col bg-white shadow-xl border-l border-gray-200"
      >
        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-gray-200 px-5 py-4">
          <div className="min-w-0">
            <h2 className="text-lg font-bold leading-snug text-gray-900">
              {job.title}
            </h2>
            <p className="mt-1 flex items-center gap-1.5 text-sm font-medium text-gray-700">
              <Buildings size={15} className="text-gray-400 shrink-0" />
              <span>{job.company}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 cursor-pointer"
            aria-label="Cerrar panel"
          >
            <X size={18} />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Quick metadata */}
          <div className="grid grid-cols-2 gap-3 rounded-[10px] border border-gray-200 bg-gray-50 p-3.5 text-xs">
            <div className="flex items-start gap-2">
              <MapPin size={15} className="mt-0.5 text-[#0F766E] shrink-0" />
              <div>
                <div className="text-gray-500">Ubicación</div>
                <div className="font-semibold text-gray-900">{job.locality}</div>
                {job.raw_location && job.raw_location !== job.locality && (
                  <div className="text-[11px] text-gray-500">{job.raw_location}</div>
                )}
              </div>
            </div>

            <div className="flex items-start gap-2">
              <Clock size={15} className="mt-0.5 text-gray-500 shrink-0" />
              <div>
                <div className="text-gray-500">Publicado</div>
                <div className="font-semibold text-gray-900">
                  {formatRelativeDate(job.published_at)}
                </div>
                <div className="font-mono text-[11px] text-gray-500">
                  {job.published_at}
                </div>
              </div>
            </div>

            {job.modality && (
              <div className="flex items-start gap-2">
                <Briefcase size={15} className="mt-0.5 text-gray-500 shrink-0" />
                <div>
                  <div className="text-gray-500">Modalidad</div>
                  <div className="font-semibold text-gray-900">
                    {job.modality}
                    {job.work_type ? ` · ${job.work_type}` : ""}
                  </div>
                </div>
              </div>
            )}

            {job.salary && (
              <div className="flex items-start gap-2">
                <CurrencyDollar size={15} className="mt-0.5 text-gray-500 shrink-0" />
                <div>
                  <div className="text-gray-500">Remuneración</div>
                  <div className="font-semibold text-gray-900">{job.salary}</div>
                </div>
              </div>
            )}
          </div>

          {/* Portal apply links */}
          <section>
            <h3 className="mb-2 text-xs font-semibold text-gray-500">
              {job.sources.length > 1
                ? `Encontrado en ${job.sources.length} portales (duplicado fusionado)`
                : "Enlace oficial para postularse"}
            </h3>
            <div className="flex flex-wrap gap-2">
              {job.sources.map((src, idx) => (
                <a
                  key={`${src.source}-${src.url}`}
                  href={src.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className={`inline-flex h-9 items-center gap-1.5 whitespace-nowrap rounded-lg px-3.5 text-sm font-semibold active:scale-[0.98] transition ${
                    idx === 0
                      ? "bg-[#0F766E] text-white hover:bg-[#115E59]"
                      : "border border-gray-200 bg-white text-gray-800 hover:bg-gray-50"
                  }`}
                >
                  <span>
                    Abrir en {src.source_label}
                    {src.via ? ` (${src.via.replace(/^v[ií]a\s+/i, "")})` : ""}
                  </span>
                  <ArrowSquareOut size={15} weight="bold" />
                </a>
              ))}
            </div>
          </section>

          {/* Status tracker */}
          <section>
            <h3 className="mb-2 text-xs font-semibold text-gray-500">
              Estado de seguimiento
            </h3>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {STATUS_OPTIONS.map((opt) => {
                const active = job.user_status === opt.value;
                return (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => onUpdate(job.id, { user_status: opt.value })}
                    className={`inline-flex h-9 items-center justify-center gap-1.5 rounded-lg border text-xs font-semibold transition cursor-pointer active:scale-[0.98] ${
                      active
                        ? "border-[#0F766E] bg-teal-50 text-[#0F766E]"
                        : "border-gray-200 bg-white text-gray-700 hover:bg-gray-50"
                    }`}
                  >
                    {opt.icon}
                    <span>{opt.label}</span>
                  </button>
                );
              })}
            </div>
          </section>

          {/* Personal notes */}
          <section>
            <label
              htmlFor="job-personal-notes"
              className="mb-1.5 block text-xs font-semibold text-gray-500"
            >
              Mis notas personales
            </label>
            <textarea
              id="job-personal-notes"
              rows={3}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Ej.: Mandé CV por Bumeran, horario 9 a 18, queda a 15 min de San Miguel..."
              className="w-full rounded-[10px] border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#0F766E]"
            />
            <div className="mt-2 flex items-center justify-between">
              <span className="text-xs text-gray-500">
                {notesSaved
                  ? "Nota guardada."
                  : isStaticMode
                  ? "Privado: se guarda solo en tu navegador."
                  : "Se guarda localmente en tu PC."}
              </span>
              <button
                type="button"
                onClick={handleSaveNotes}
                disabled={savingNotes || notes === (job.user_notes ?? "")}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-45 cursor-pointer"
              >
                <FloppyDisk size={14} />
                <span>{savingNotes ? "Guardando..." : "Guardar nota"}</span>
              </button>
            </div>
          </section>

          {/* Description */}
          <section className="border-t border-gray-200 pt-5">
            <h3 className="mb-2 text-xs font-semibold text-gray-500">
              Descripción del aviso
            </h3>
            {job.description ? (
              <div className="whitespace-pre-line text-sm leading-relaxed text-gray-700">
                {job.description}
              </div>
            ) : (
              <div className="rounded-[10px] border border-gray-200 bg-gray-50 p-4 text-sm text-gray-600">
                Este portal muestra la descripción completa únicamente dentro de la página oficial del aviso. Usá el botón{" "}
                <strong className="font-semibold text-gray-900">
                  Abrir en {job.sources[0]?.source_label ?? "el portal"}
                </strong>{" "}
                arriba para leer los requisitos completos y postularte.
              </div>
            )}
          </section>
        </div>
      </aside>
    </div>
  );
}
