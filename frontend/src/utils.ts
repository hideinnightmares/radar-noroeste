export function formatRelativeDate(isoDate?: string | null): string {
  if (!isoDate) return "Reciente";
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate);
  if (!match) return isoDate;

  const year = Number(match[1]);
  const month = Number(match[2]) - 1;
  const day = Number(match[3]);
  const target = new Date(year, month, day);
  const now = new Date();
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((today.getTime() - target.getTime()) / 86_400_000);

  if (diffDays <= 0) return "Hoy";
  if (diffDays === 1) return "Ayer";
  if (diffDays < 7) return `Hace ${diffDays} días`;
  if (diffDays < 14) return "Hace 1 semana";
  if (diffDays < 30) return `Hace ${Math.floor(diffDays / 7)} semanas`;
  return `${String(day).padStart(2, "0")}/${String(month + 1).padStart(2, "0")}/${year}`;
}

export function formatSyncTimestamp(iso?: string | null): string {
  if (!iso) return "Sin actualizar aún";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return new Intl.DateTimeFormat("es-AR", {
    day: "2-digit",
    month: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
  }).format(d);
}

export const SOURCE_STYLE: Record<string, { bg: string; text: string; border: string }> = {
  bumeran: { bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200" },
  zonajobs: { bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200" },
  computrabajo: { bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200" },
  indeed: { bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200" },
  google_jobs: { bg: "bg-teal-50", text: "text-teal-800", border: "border-teal-200" },
  linkedin: { bg: "bg-slate-100", text: "text-slate-700", border: "border-slate-200" },
};

export const ZONE_SHORT_LABELS: Record<string, string> = {
  san_miguel: "San Miguel / Bella Vista",
  pilar: "Pilar",
  moreno: "Moreno",
  alrededores: "Malvinas / J.C. Paz",
  extendida: "Cercanos",
};
