import { useEffect, useState } from "react";
import { ArrowLeftRight, CheckCircle2, XCircle } from "lucide-react";
import FrameGrid from "../components/FrameGrid";
import { api, errorMessage } from "../services/api";
import type { SimState, TranslateResult } from "../types";

interface AddressTranslationProps {
  state: SimState;
  refresh: () => Promise<void>;
  onError: (message: string) => void;
}

const STATUS_STYLES: Record<string, string> = {
  ok: "bg-emerald-500/15 text-emerald-300 border-emerald-500/40",
  page_fault_loaded: "bg-amber-500/15 text-amber-300 border-amber-500/40",
  invalid_segment: "bg-red-500/15 text-red-300 border-red-500/40",
  segment_limit_exceeded: "bg-red-500/15 text-red-300 border-red-500/40",
  invalid_process: "bg-red-500/15 text-red-300 border-red-500/40",
};

const STATUS_LABELS: Record<string, string> = {
  ok: "Translation OK",
  page_fault_loaded: "Page fault — page loaded",
  invalid_segment: "Invalid segment",
  segment_limit_exceeded: "Segment limit exceeded",
  invalid_process: "Invalid process",
};

export default function AddressTranslation({
  state,
  refresh,
  onError,
}: AddressTranslationProps) {
  const [pid, setPid] = useState<number | null>(
    state.processes.length > 0 ? state.processes[0].pid : null
  );
  const [segId, setSegId] = useState<number | null>(null);
  const [offset, setOffset] = useState(0);
  const [result, setResult] = useState<TranslateResult | null>(null);
  const [translating, setTranslating] = useState(false);

  const process = state.processes.find((p) => p.pid === pid) ?? null;

  useEffect(() => {
    if (pid === null || !state.processes.some((p) => p.pid === pid)) {
      setPid(state.processes.length > 0 ? state.processes[0].pid : null);
    }
  }, [state.processes, pid]);

  useEffect(() => {
    if (process && process.segments.length > 0) {
      if (
        segId === null ||
        !process.segments.some((s) => s.segId === segId)
      ) {
        setSegId(process.segments[0].segId);
      }
    } else {
      setSegId(null);
    }
  }, [process, segId]);

  const segment =
    process?.segments.find((s) => s.segId === segId) ?? null;

  async function handleTranslate() {
    if (pid === null || segId === null) {
      onError("Select a process and a segment first.");
      return;
    }
    if (!Number.isFinite(offset) || offset < 0) {
      onError("Offset must be a non-negative number.");
      return;
    }
    setTranslating(true);
    try {
      const translation = await api.translate({
        pid,
        segment: segId,
        offset,
      });
      setResult(translation);
      // A page fault may have loaded a page: refresh the frame map.
      await refresh();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setTranslating(false);
    }
  }

  const statusStyle =
    result !== null
      ? STATUS_STYLES[result.status] ??
        "bg-slate-700/60 text-slate-200 border-slate-600"
      : "";
  const statusLabel =
    result !== null
      ? STATUS_LABELS[result.status] ?? result.status
      : "";

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-50">
          Address Translation
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Module 2 — enter a logical address (process, segment, offset) and
          watch the engine translate it step by step into a physical address.
        </p>
      </div>

      <div className="card">
        <h2 className="card-title mb-4">Logical Address</h2>
        {state.processes.length === 0 ? (
          <p className="text-sm text-slate-400">
            No processes configured yet. Create a process in{" "}
            <span className="text-slate-200">Process Configuration</span>{" "}
            first, then come back to translate addresses into it.
          </p>
        ) : (
          <>
            <div className="grid gap-4 sm:grid-cols-3">
              <div>
                <label className="label" htmlFor="tr-process">
                  Process
                </label>
                <select
                  id="tr-process"
                  className="input"
                  value={pid ?? ""}
                  onChange={(e) => setPid(Number(e.target.value))}
                >
                  {state.processes.map((p) => (
                    <option key={p.pid} value={p.pid}>
                      PID {p.pid} · {p.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="tr-segment">
                  Segment
                </label>
                <select
                  id="tr-segment"
                  className="input"
                  value={segId ?? ""}
                  onChange={(e) => setSegId(Number(e.target.value))}
                  disabled={process === null || process.segments.length === 0}
                >
                  {(process?.segments ?? []).map((s) => (
                    <option key={s.segId} value={s.segId}>
                      Seg {s.segId} · {s.name} ({s.type}, {s.size} bytes)
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label" htmlFor="tr-offset">
                  Offset within segment (bytes)
                </label>
                <input
                  id="tr-offset"
                  type="number"
                  min={0}
                  className="input"
                  value={offset}
                  onChange={(e) => setOffset(Number(e.target.value))}
                />
              </div>
            </div>
            {segment && (
              <p className="mt-2 text-xs text-slate-400">
                Segment limit: valid offsets are 0 … {segment.size - 1} (
                {segment.numPages} pages × {state.config.pageSize} bytes per
                page).
              </p>
            )}
            <button
              className="btn-primary mt-4"
              onClick={handleTranslate}
              disabled={translating || segId === null}
            >
              <ArrowLeftRight size={16} />
              {translating ? "Translating…" : "Translate address"}
            </button>
          </>
        )}
      </div>

      {result && (
        <div className="grid gap-6 xl:grid-cols-2">
          {/* Step-by-step translation */}
          <div className="card">
            <h2 className="card-title mb-4">Translation Steps</h2>
            <ol className="relative space-y-5 border-l border-slate-700 pl-6">
              {result.steps.map((step) => (
                <li key={step.step} className="relative">
                  <span className="absolute -left-[31px] flex h-5 w-5 items-center justify-center rounded-full bg-cyan-600 text-[11px] font-bold text-white">
                    {step.step}
                  </span>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-sm font-semibold text-slate-100">
                      {step.title}
                    </span>
                    {step.value !== "" && (
                      <span className="rounded bg-slate-800 px-2 py-0.5 font-mono text-xs text-cyan-200">
                        {step.value}
                      </span>
                    )}
                  </div>
                  <p className="mt-0.5 text-sm text-slate-400">{step.detail}</p>
                </li>
              ))}
            </ol>
          </div>

          {/* Result panel */}
          <div className="card">
            <h2 className="card-title mb-4">Translation Result</h2>
            <div
              className={`inline-flex items-center gap-2 rounded-lg border px-3 py-2 text-sm font-semibold ${statusStyle}`}
            >
              {result.status === "ok" ||
              result.status === "page_fault_loaded" ? (
                <CheckCircle2 size={16} />
              ) : (
                <XCircle size={16} />
              )}
              {statusLabel}
            </div>
            <p className="mt-3 text-sm text-slate-300">{result.message}</p>

            <dl className="mt-4 grid grid-cols-2 gap-3 text-sm">
              <div className="rounded-lg bg-slate-800/50 p-3">
                <dt className="text-xs uppercase tracking-wide text-slate-400">
                  Page number
                </dt>
                <dd className="mt-1 font-mono text-lg text-slate-50">
                  {result.page}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-3">
                <dt className="text-xs uppercase tracking-wide text-slate-400">
                  Displacement
                </dt>
                <dd className="mt-1 font-mono text-lg text-slate-50">
                  {result.displacement}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-3">
                <dt className="text-xs uppercase tracking-wide text-slate-400">
                  Frame number
                </dt>
                <dd className="mt-1 font-mono text-lg text-slate-50">
                  {result.frame >= 0 ? result.frame : "—"}
                </dd>
              </div>
              <div className="rounded-lg bg-slate-800/50 p-3">
                <dt className="text-xs uppercase tracking-wide text-slate-400">
                  Physical address
                </dt>
                <dd className="mt-1 font-mono text-lg text-slate-50">
                  {result.physicalAddress !== null
                    ? result.physicalAddress
                    : "—"}
                </dd>
                {result.physicalAddress !== null && (
                  <dd className="font-mono text-xs text-cyan-300">
                    0x
                    {result.physicalAddress
                      .toString(16)
                      .toUpperCase()
                      .padStart(8, "0")}
                  </dd>
                )}
              </div>
            </dl>
            <p className="mt-3 font-mono text-xs text-slate-500">
              page = offset / pageSize = {result.offset} / {result.pageSize};{" "}
              displacement = offset % pageSize; physical = frame × pageSize +
              displacement
            </p>
          </div>
        </div>
      )}

      <div className="card">
        <h2 className="card-title mb-4">
          Physical Memory After Translation (live)
        </h2>
        <FrameGrid frames={state.frames} />
      </div>
    </div>
  );
}
