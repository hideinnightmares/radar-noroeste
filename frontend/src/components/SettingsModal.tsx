import { useEffect, useState } from "react";
import {
  ArrowSquareOut,
  CheckCircle,
  Key,
  WarningCircle,
  X,
} from "@phosphor-icons/react";
import { testSerpApi } from "../api";
import type { AppSettings, MetaResponse } from "../types";

interface SettingsModalProps {
  open: boolean;
  settings: AppSettings | null;
  meta: MetaResponse | null;
  onClose: () => void;
  onSave: (patch: Partial<AppSettings>, triggerNewSync: boolean) => Promise<void>;
}

export function SettingsModal({
  open,
  settings,
  meta,
  onClose,
  onSave,
}: SettingsModalProps) {
  const [serpKey, setSerpKey] = useState("");
  const [clearKey, setClearKey] = useState(false);
  const [queriesText, setQueriesText] = useState("");
  const [excludedText, setExcludedText] = useState("");
  const [enabledSources, setEnabledSources] = useState<Record<string, boolean>>({});
  const [enabledZones, setEnabledZones] = useState<Record<string, boolean>>({});
  const [autoSyncHours, setAutoSyncHours] = useState(6);

  const [testingKey, setTestingKey] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; message: string } | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open || !settings) return;
    setSerpKey("");
    setClearKey(false);
    setTestResult(null);
    setQueriesText((settings.google_jobs_queries ?? []).join("\n"));
    setExcludedText((settings.excluded_keywords ?? []).join(", "));
    setEnabledSources({ ...settings.enabled_sources });
    setEnabledZones({ ...settings.enabled_zone_groups });
    setAutoSyncHours(settings.auto_sync_hours ?? 6);
  }, [open, settings]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open || !settings) return null;

  const handleTestKey = async () => {
    setTestingKey(true);
    setTestResult(null);
    try {
      const res = await testSerpApi(serpKey.trim());
      setTestResult(res);
    } catch {
      setTestResult({ ok: false, message: "No se pudo verificar la clave." });
    } finally {
      setTestingKey(false);
    }
  };

  const handleSubmit = async (triggerNewSync: boolean) => {
    setSaving(true);
    try {
      const queries = queriesText
        .split("\n")
        .map((s) => s.trim())
        .filter(Boolean);
      const excluded = excludedText
        .split(",")
        .map((s) => s.trim())
        .filter(Boolean);

      const patch: Partial<AppSettings> = {
        enabled_sources: enabledSources,
        enabled_zone_groups: enabledZones,
        google_jobs_queries: queries,
        excluded_keywords: excluded,
        auto_sync_hours: autoSyncHours,
      };
      if (clearKey) {
        patch.serpapi_key = "__CLEAR__";
      } else if (serpKey.trim()) {
        patch.serpapi_key = serpKey.trim();
      }

      await onSave(patch, triggerNewSync);
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-gray-900/40 p-4 backdrop-blur-[1px]">
      <div className="absolute inset-0" onClick={onClose} />
      <div
        role="dialog"
        aria-label="Configuración"
        className="relative z-10 flex max-h-[90dvh] w-full max-w-2xl flex-col rounded-[10px] border border-gray-200 bg-white shadow-xl"
      >
        <div className="flex items-center justify-between border-b border-gray-200 px-5 py-4">
          <div>
            <h2 className="text-base font-bold text-gray-900">
              Configuración de fuentes y zonas
            </h2>
            <p className="text-xs text-gray-500">
              Ajustá Google Jobs, los portales activos y tu filtro geográfico.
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

        <div className="flex-1 overflow-y-auto px-5 py-5 space-y-6">
          {/* Google Jobs via SerpApi */}
          <section className="rounded-[10px] border border-teal-200 bg-teal-50/40 p-4 space-y-3">
            <div className="flex items-start justify-between gap-3">
              <div>
                <h3 className="flex items-center gap-1.5 text-sm font-bold text-gray-900">
                  <Key size={16} className="text-[#0F766E]" />
                  <span>Google Jobs (vía SerpApi)</span>
                </h3>
                <p className="mt-0.5 text-xs text-gray-600">
                  Indexa avisos de LinkedIn, Glassdoor, Indeed, Bumeran, ZonaJobs y portales locales en una sola búsqueda. El plan gratuito alcanza para uso personal diario.
                </p>
              </div>
              <a
                href="https://serpapi.com/users/sign_up"
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex shrink-0 items-center gap-1 rounded-lg border border-teal-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-[#0F766E] hover:bg-teal-50"
              >
                <span>Obtener clave gratis</span>
                <ArrowSquareOut size={13} />
              </a>
            </div>

            <div>
              <label
                htmlFor="serpapi-key-input"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                API Key de SerpApi
              </label>
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  id="serpapi-key-input"
                  type="password"
                  value={serpKey}
                  onChange={(e) => {
                    setSerpKey(e.target.value);
                    setClearKey(false);
                  }}
                  placeholder={
                    settings.has_serpapi_key && !clearKey
                      ? `Guardada (${settings.serpapi_key_preview}) — dejá vacío para conservar`
                      : "Pegá acá tu API Key de SerpApi"
                  }
                  className="h-9 flex-1 rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-500 focus:border-[#0F766E]"
                />
                <button
                  type="button"
                  onClick={handleTestKey}
                  disabled={testingKey || (!serpKey.trim() && !settings.has_serpapi_key)}
                  className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg border border-gray-300 bg-white px-3 text-xs font-semibold text-gray-800 hover:bg-gray-50 disabled:opacity-45 cursor-pointer"
                >
                  {testingKey ? "Probando..." : "Probar clave"}
                </button>
                {settings.has_serpapi_key && !clearKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setClearKey(true);
                      setSerpKey("");
                      setTestResult(null);
                    }}
                    className="inline-flex h-9 items-center justify-center whitespace-nowrap rounded-lg border border-red-200 bg-white px-3 text-xs font-semibold text-red-700 hover:bg-red-50 cursor-pointer"
                  >
                    Quitar
                  </button>
                )}
              </div>

              {testResult && (
                <p
                  className={`mt-2 flex items-center gap-1.5 text-xs font-medium ${
                    testResult.ok ? "text-teal-800" : "text-red-700"
                  }`}
                >
                  {testResult.ok ? (
                    <CheckCircle size={15} weight="fill" />
                  ) : (
                    <WarningCircle size={15} weight="fill" />
                  )}
                  <span>{testResult.message}</span>
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="gjobs-queries"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Consultas para Google Jobs (una por línea)
              </label>
              <textarea
                id="gjobs-queries"
                rows={3}
                value={queriesText}
                onChange={(e) => setQueriesText(e.target.value)}
                className="w-full rounded-[10px] border border-gray-300 bg-white px-3 py-2 font-mono text-xs text-gray-800 focus:border-[#0F766E]"
              />
              <p className="mt-1 text-[11px] text-gray-600">
                Podés sumar rubros específicos, por ejemplo: <code className="font-mono">administrativo en San Miguel Buenos Aires</code>.
              </p>
            </div>
          </section>

          {/* Enabled sources */}
          <section>
            <h3 className="mb-2.5 text-sm font-bold text-gray-900">
              Portales activos
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {(meta?.sources ?? []).map((src) => (
                <label
                  key={src.id}
                  className="flex items-start gap-2.5 rounded-[10px] border border-gray-200 bg-white p-3 hover:border-gray-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(enabledSources[src.id])}
                    onChange={(e) =>
                      setEnabledSources((prev) => ({
                        ...prev,
                        [src.id]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded accent-[#0F766E]"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-900">
                      {src.label}
                    </div>
                    <p className="text-[11px] leading-snug text-gray-500 mt-0.5">
                      {src.description}
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* Enabled geographic zones */}
          <section>
            <h3 className="mb-2.5 text-sm font-bold text-gray-900">
              Zonas geográficas monitoreadas
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              {Object.entries(meta?.zones ?? {}).map(([zk, zmeta]) => (
                <label
                  key={zk}
                  className="flex items-start gap-2.5 rounded-[10px] border border-gray-200 bg-white p-3 hover:border-gray-300 cursor-pointer"
                >
                  <input
                    type="checkbox"
                    checked={Boolean(enabledZones[zk])}
                    onChange={(e) =>
                      setEnabledZones((prev) => ({
                        ...prev,
                        [zk]: e.target.checked,
                      }))
                    }
                    className="mt-0.5 h-4 w-4 rounded accent-[#0F766E]"
                  />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold text-gray-900">
                      {zmeta.label}
                    </div>
                    <p className="text-[11px] leading-snug text-gray-500 mt-0.5">
                      {zmeta.description}
                    </p>
                  </div>
                </label>
              ))}
            </div>
          </section>

          {/* Excluded keywords & Auto sync */}
          <section className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="sm:col-span-2">
              <label
                htmlFor="excluded-keywords"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Ocultar avisos que contengan (separados por coma)
              </label>
              <input
                id="excluded-keywords"
                type="text"
                value={excludedText}
                onChange={(e) => setExcludedText(e.target.value)}
                placeholder="Ej.: telemarketer, comisión, inmobiliario"
                className="h-9 w-full rounded-[10px] border border-gray-300 bg-white px-3 text-sm text-gray-900 placeholder:text-gray-400 focus:border-[#0F766E]"
              />
            </div>

            <div>
              <label
                htmlFor="auto-sync-hours"
                className="mb-1 block text-xs font-semibold text-gray-700"
              >
                Actualización automática
              </label>
              <select
                id="auto-sync-hours"
                value={autoSyncHours}
                onChange={(e) => setAutoSyncHours(Number(e.target.value))}
                className="h-9 w-full rounded-[10px] border border-gray-300 bg-white px-2.5 text-sm text-gray-900 focus:border-[#0F766E]"
              >
                <option value={2}>Cada 2 horas</option>
                <option value={6}>Cada 6 horas</option>
                <option value={12}>Cada 12 horas</option>
                <option value={24}>Cada 24 horas</option>
                <option value={0}>Solo manual</option>
              </select>
            </div>
          </section>
        </div>

        {/* Footer */}
        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-200 px-5 py-3.5 bg-gray-50 rounded-b-[10px]">
          <button
            type="button"
            onClick={onClose}
            className="inline-flex h-9 items-center rounded-lg border border-gray-200 bg-white px-3.5 text-sm font-medium text-gray-700 hover:bg-gray-50 cursor-pointer"
          >
            Cancelar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(false)}
            className="inline-flex h-9 items-center rounded-lg border border-gray-300 bg-white px-3.5 text-sm font-semibold text-gray-900 hover:bg-gray-50 disabled:opacity-50 cursor-pointer"
          >
            Guardar
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => handleSubmit(true)}
            className="inline-flex h-9 items-center rounded-lg bg-[#0F766E] px-4 text-sm font-semibold text-white hover:bg-[#115E59] disabled:opacity-50 active:scale-[0.98] transition cursor-pointer"
          >
            Guardar y actualizar
          </button>
        </div>
      </div>
    </div>
  );
}
