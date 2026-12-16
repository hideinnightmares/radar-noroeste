import { useEffect, useRef, useState } from "react";
import {
  CheckCircle,
  DownloadSimple,
  ShieldCheck,
  Trash,
  UploadSimple,
  X,
} from "@phosphor-icons/react";
import type { LocalUserState } from "../staticStore";

interface PublicPrefsModalProps {
  open: boolean;
  userState: LocalUserState;
  onClose: () => void;
  onSave: (next: LocalUserState) => void;
  onResetTracking: () => void;
}

export function PublicPrefsModal({
  open,
  userState,
  onClose,
  onSave,
  onResetTracking,
}: PublicPrefsModalProps) {
  const [excludedText, setExcludedText] = useState("");
  const [includeExtended, setIncludeExtended] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!open) return;
    setExcludedText((userState.excludedKeywords ?? []).join(", "));
    setIncludeExtended(Boolean(userState.includeExtendedZones));
    setFeedback(null);
  }, [open, userState]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;

  const handleSave = () => {
    const excluded = excludedText
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean);
    onSave({
      ...userState,
      excludedKeywords: excluded,
      includeExtendedZones: includeExtended,
    });
    onClose();
  };

  const handleExportBackup = () => {
    const blob = new Blob([JSON.stringify(userState, null, 2)], {
      type: "application/json",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = "mi-seguimiento-radar-noroeste.json";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    setFeedback("Respaldo descargado correctamente.");
  };

  const handleImportFile = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const parsed = JSON.parse(String(reader.result)) as Partial<LocalUserState>;
        onSave({
          statuses: parsed.statuses && typeof parsed.statuses === "object" ? parsed.statuses : {},
          notes: parsed.notes && typeof parsed.notes === "object" ? parsed.notes : {},
          appliedAt: parsed.appliedAt && typeof parsed.appliedAt === "object" ? parsed.appliedAt : {},
          excludedKeywords: Array.isArray(parsed.excludedKeywords)
            ? parsed.excludedKeywords
            : userState.excludedKeywords,
          includeExtendedZones:
            typeof parsed.includeExtendedZones === "boolean"
              ? parsed.includeExtendedZones
              : userState.includeExtendedZones,
        });
        setFeedback("Seguimiento importado correctamente.");
      } catch {
        setFeedback("El archivo no es un respaldo válido.");
      }
    };
    reader.readAsText(file);
    e.target.value = "";
  };

  const trackedCount = Object.values(userState.statuses).filter(
    (s) => s !== "nuevo"
  ).length;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-[1px]">
      <div className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-label="Mis preferencias"
        className="relative z-10 flex max-h-[90dvh] w-full max-w-lg flex-col rounded-[10px] border border-gray-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Mis preferencias
            </h2>
            <p className="text-xs text-gray-500">
              Ajustes personales guardados solo en tu navegador.
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-gray-500 hover:bg-gray-100 hover:text-gray-900 cursor-pointer"
            aria-label="Cerrar"
          >
            <X size={18} />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-5">
          <div className="flex items-start gap-2.5 rounded-[10px] border border-teal-200 bg-teal-50/50 p-3.5 text-xs text-gray-700">
            <ShieldCheck size={18} weight="fill" className="mt-0.5 shrink-0 text-[#0F766E]" />
            <p>
              <strong className="font-semibold text-gray-900">Seguimiento privado:</strong>{" "}
              tus guardados, postulados, descartados y notas se guardan únicamente en este navegador. Ninguna otra persona con el link los ve ni los modifica.
            </p>
          </div>

          <section>
            <label className="flex items-start gap-2.5 rounded-[10px] border border-gray-200 bg-white p-3.5 hover:border-gray-300 cursor-pointer">
              <input
                type="checkbox"
                checked={includeExtended}
                onChange={(e) => setIncludeExtended(e.target.checked)}
                className="mt-0.5 h-4 w-4 rounded accent-[#0F766E]"
              />
              <div>
                <div className="text-xs font-semibold text-gray-900">
                  Incluir zonas cercanas en el listado general
                </div>
                <p className="mt-0.5 text-[11px] text-gray-500">
                  Suma Garín, Hurlingham, Ing. Maschwitz y Don Torcuato además de San Miguel, Bella Vista, Pilar, Moreno, Malvinas Argentinas y José C. Paz.
                </p>
              </div>
            </label>
          </section>

          <section>
            <label
              htmlFor="public-excluded-keywords"
              className="mb-1 block text-xs font-semibold text-gray-700"
            >
              Ocultar avisos que contengan (separados por coma)
            </label>
            <input
              id="public-excluded-keywords"
              type="text"
              value={excludedText}
              onChange={(e) => setExcludedText(e.target.value)}
              placeholder="Ej.: telemarketer, comisión, inmobiliario"
              className="h-9 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#0F766E]"
            />
            <p className="mt-1 text-[11px] text-gray-500">
              Filtra automáticamente ofertas con esas palabras solo en tu vista.
            </p>
          </section>

          <section className="border-t border-gray-200 pt-4 space-y-2.5">
            <div className="flex items-center justify-between">
              <h3 className="text-xs font-semibold text-gray-700">
                Respaldo de tu seguimiento ({trackedCount} avisos marcados)
              </h3>
            </div>
            <p className="text-[11px] text-gray-500">
              Si cambiás de celular o compu, podés exportar tus guardados, postulados y notas e importarlos en otro dispositivo.
            </p>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={handleExportBackup}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-800 hover:bg-gray-50 cursor-pointer"
              >
                <DownloadSimple size={14} />
                <span>Exportar respaldo</span>
              </button>

              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-gray-200 bg-white px-3 text-xs font-semibold text-gray-800 hover:bg-gray-50 cursor-pointer"
              >
                <UploadSimple size={14} />
                <span>Importar respaldo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="application/json"
                onChange={handleImportFile}
                className="hidden"
              />

              {trackedCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    onResetTracking();
                    setFeedback("Seguimiento local restablecido.");
                  }}
                  className="inline-flex h-8 items-center gap-1.5 rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                >
                  <Trash size={14} />
                  <span>Limpiar marcas</span>
                </button>
              )}
            </div>

            {feedback && (
              <p className="flex items-center gap-1.5 text-xs font-medium text-teal-800 pt-1">
                <CheckCircle size={14} weight="fill" />
                <span>{feedback}</span>
              </p>
            )}
          </section>
        </div>

        <div className="flex items-center justify-end gap-2 border-t border-gray-200 bg-gray-50 px-5 py-3.5 rounded-b-[10px]">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            onClick={handleSave}
            className="inline-flex h-9 items-center rounded-lg bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59] active:scale-[0.98] transition cursor-pointer"
          >
            Guardar preferencias
          </button>
        </div>
      </div>
    </div>
  );
}
