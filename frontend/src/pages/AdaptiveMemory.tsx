import { useEffect, useMemo, useState } from "react";
import {
  BrainCircuit,
  Pause,
  Play,
  RotateCcw,
  Save,
  SkipBack,
  SkipForward,
} from "lucide-react";
import FrameGrid from "../components/FrameGrid";
import WorkloadControls from "../components/WorkloadControls";
import { api, errorMessage } from "../services/api";
import type {
  AlgorithmName,
  Frame,
  SimResult,
  SimState,
} from "../types";

interface AdaptiveMemoryProps {
  state: SimState;
  onError: (message: string) => void;
}

const SPEEDS = [0.5, 1, 2, 4];

export default function AdaptiveMemory({
  state,
  onError,
}: AdaptiveMemoryProps) {
  const [references, setReferences] = useState<number[]>([]);
  const [description, setDescription] = useState("");
  const [algorithm, setAlgorithm] = useState<AlgorithmName>("ADAPTIVE");
  const [numFrames, setNumFrames] = useState(state.config.numFrames);
  const [windowSize, setWindowSize] = useState(20);
  const [reuseThreshold, setReuseThreshold] = useState(0.5);
  const [sequentialThreshold, setSequentialThreshold] = useState(0.5);

  const [result, setResult] = useState<SimResult | null>(null);
  const [running, setRunning] = useState(false);
  const [current, setCurrent] = useState(-1);
  const [playing, setPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);

  const [saveName, setSaveName] = useState("");
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  // Map global page id -> owning process/segment/page, from live engine state.
  const lookup = useMemo(() => {
    const map = new Map<number, { pid: number; segId: number; page: number }>();
    for (const process of state.processes) {
      for (const segment of process.segments) {
        for (const entry of segment.pageTable) {
          map.set(entry.globalId, {
            pid: process.pid,
            segId: segment.segId,
            page: entry.page,
          });
        }
      }
    }
    return map;
  }, [state]);

  const step =
    result !== null && current >= 0 && current < result.steps.length
      ? result.steps[current]
      : null;

  // Playback timer.
  useEffect(() => {
    if (!playing || result === null) return;
    const timer = window.setInterval(() => {
      setCurrent((prev) => {
        if (prev >= result.steps.length - 1) {
          setPlaying(false);
          return prev;
        }
        return prev + 1;
      });
    }, 900 / speed);
    return () => window.clearInterval(timer);
  }, [playing, speed, result]);

  useEffect(() => {
    if (result !== null && current >= result.steps.length - 1) {
      setPlaying(false);
    }
  }, [current, result]);

  // Running totals up to and including the current step.
  const runningStats = useMemo(() => {
    if (result === null || current < 0) {
      return { accesses: 0, hits: 0, faults: 0, hitRatio: 0 };
    }
    let hits = 0;
    let faults = 0;
    for (let i = 0; i <= current && i < result.steps.length; i++) {
      if (result.steps[i].hit) hits++;
      if (result.steps[i].fault) faults++;
    }
    const accesses = Math.min(current + 1, result.steps.length);
    return {
      accesses,
      hits,
      faults,
      hitRatio: accesses > 0 ? hits / accesses : 0,
    };
  }, [result, current]);

  // Frame snapshot for the current step, converted to Frame objects.
  const displayFrames: Frame[] = useMemo(() => {
    if (step === null) {
      const count = result !== null ? numFrames : state.config.numFrames;
      return Array.from({ length: count }, (_, i) => ({
        frame: i,
        occupied: false,
        pid: -1,
        segId: -1,
        page: -1,
        globalId: -1,
      }));
    }
    return step.frames.map((globalId, i) => {
      if (globalId < 0) {
        return {
          frame: i,
          occupied: false,
          pid: -1,
          segId: -1,
          page: -1,
          globalId: -1,
        };
      }
      const info = lookup.get(globalId);
      return {
        frame: i,
        occupied: true,
        pid: info?.pid ?? -1,
        segId: info?.segId ?? -1,
        page: info?.page ?? -1,
        globalId,
      };
    });
  }, [step, result, numFrames, state.config.numFrames, lookup]);

  async function handleRun() {
    if (references.length === 0) {
      onError("Generate a workload or load a custom sequence first.");
      return;
    }
    if (numFrames < 1) {
      onError("Number of frames must be at least 1.");
      return;
    }
    setRunning(true);
    setPlaying(false);
    setSavedMessage(null);
    try {
      const simResult = await api.simulate({
        algorithm,
        references,
        numFrames,
        windowSize,
        reuseThreshold,
        sequentialThreshold,
      });
      setResult(simResult);
      setCurrent(simResult.steps.length > 0 ? 0 : -1);
      setSaveName(
        `${algorithm} run · ${references.length} accesses · ${numFrames} frames`
      );
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setRunning(false);
    }
  }

  async function handleSaveRun() {
    if (result === null) return;
    if (saveName.trim() === "") {
      onError("Enter a name for this saved run.");
      return;
    }
    try {
      const saved = await api.saveHistory({
        name: saveName.trim(),
        kind: "simulation",
        algorithm: result.algorithm,
        numFrames,
        references,
        summary: result.summary,
      });
      setSavedMessage(
        `Run saved to history as #${saved.id} (${new Date(
          saved.createdAt
        ).toLocaleString()}).`
      );
    } catch (error) {
      onError(errorMessage(error));
    }
  }

  function restart() {
    setPlaying(false);
    setCurrent(result !== null && result.steps.length > 0 ? 0 : -1);
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-50">
          Adaptive Memory Management
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Module 3 — run a workload against FIFO, LRU, or the adaptive
          controller. The adaptive controller observes reuse, sequentiality and
          fault rate over a sliding window and switches strategy only when the
          measured workload characteristics cross the configured thresholds —
          every switch is explained below.
        </p>
      </div>

      <div className="card">
        <h2 className="card-title mb-4">Workload</h2>
        <WorkloadControls
          references={references}
          description={description}
          onLoad={(refs, desc) => {
            setReferences(refs);
            setDescription(desc);
          }}
          onError={onError}
        />
      </div>

      <div className="card">
        <h2 className="card-title mb-4">Simulation Settings</h2>
        <div className="grid gap-4 sm:grid-cols-3 xl:grid-cols-6">
          <div>
            <label className="label" htmlFor="sim-algo">
              Replacement algorithm
            </label>
            <select
              id="sim-algo"
              className="input"
              value={algorithm}
              onChange={(e) => setAlgorithm(e.target.value as AlgorithmName)}
            >
              <option value="FIFO">FIFO</option>
              <option value="LRU">LRU</option>
              <option value="ADAPTIVE">Adaptive (FIFO ⇄ LRU)</option>
            </select>
          </div>
          <div>
            <label className="label" htmlFor="sim-frames">
              Frames
            </label>
            <input
              id="sim-frames"
              type="number"
              min={1}
              max={256}
              className="input"
              value={numFrames}
              onChange={(e) => setNumFrames(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label" htmlFor="sim-window">
              Adaptive window size
            </label>
            <input
              id="sim-window"
              type="number"
              min={2}
              className="input"
              value={windowSize}
              onChange={(e) => setWindowSize(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label" htmlFor="sim-reuse">
              Reuse threshold (0–1)
            </label>
            <input
              id="sim-reuse"
              type="number"
              min={0}
              max={1}
              step={0.05}
              className="input"
              value={reuseThreshold}
              onChange={(e) => setReuseThreshold(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label" htmlFor="sim-seq">
              Sequential threshold (0–1)
            </label>
            <input
              id="sim-seq"
              type="number"
              min={0}
              max={1}
              step={0.05}
              className="input"
              value={sequentialThreshold}
              onChange={(e) =>
                setSequentialThreshold(Number(e.target.value))
              }
            />
          </div>
          <div className="flex items-end">
            <button
              className="btn-primary w-full"
              onClick={handleRun}
              disabled={running}
            >
              <Play size={16} /> {running ? "Running…" : "Run simulation"}
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs text-slate-400">
          Policy: within each observation window the controller measures the
          reuse ratio (repeated references), the sequential ratio (references
          continuing a stride) and the fault rate. Strong reuse favours LRU;
          strongly sequential, low-reuse streams favour FIFO. The simulation is
          executed by the C++ engine and is fully deterministic for the same
          inputs.
        </p>
      </div>

      {result !== null && (
        <>
          <div className="card">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="card-title">
                Playback — {result.algorithm}
                {result.algorithm === "ADAPTIVE" &&
                  ` · final strategy: ${result.finalAlgorithm}`}
              </h2>
              <div className="flex flex-wrap items-center gap-2">
                <button
                  className="btn-small"
                  onClick={restart}
                  title="Restart"
                >
                  <RotateCcw size={14} />
                </button>
                <button
                  className="btn-small"
                  onClick={() =>
                    setCurrent((c) => Math.max(0, c - 1))
                  }
                  disabled={current <= 0}
                  title="Previous step"
                >
                  <SkipBack size={14} />
                </button>
                <button
                  className="btn-small"
                  onClick={() => {
                    if (current < 0) setCurrent(0);
                    setPlaying((p) => !p);
                  }}
                  title={playing ? "Pause" : "Play"}
                >
                  {playing ? <Pause size={14} /> : <Play size={14} />}
                </button>
                <button
                  className="btn-small"
                  onClick={() =>
                    setCurrent((c) =>
                      Math.min(result.steps.length - 1, c + 1)
                    )
                  }
                  disabled={current >= result.steps.length - 1}
                  title="Next step"
                >
                  <SkipForward size={14} />
                </button>
                <select
                  className="input w-24 py-1.5 text-xs"
                  value={speed}
                  onChange={(e) => setSpeed(Number(e.target.value))}
                  aria-label="Playback speed"
                >
                  {SPEEDS.map((s) => (
                    <option key={s} value={s}>
                      {s}× speed
                    </option>
                  ))}
                </select>
                <span className="font-mono text-xs text-slate-400">
                  Step {Math.max(current + 1, 0)} / {result.steps.length}
                </span>
              </div>
            </div>

            <input
              type="range"
              min={0}
              max={Math.max(result.steps.length - 1, 0)}
              value={Math.max(current, 0)}
              onChange={(e) => {
                setPlaying(false);
                setCurrent(Number(e.target.value));
              }}
              className="mt-4 w-full accent-cyan-500"
              aria-label="Step scrubber"
            />

            {step !== null ? (
              <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-400">
                    Current reference
                  </div>
                  <div className="mt-1 font-mono text-2xl font-bold text-slate-50">
                    Page G{step.page}
                  </div>
                  <div className="text-xs text-slate-400">
                    Access #{step.index + 1}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-400">
                    Result
                  </div>
                  <div className="mt-1">
                    {step.hit ? (
                      <span className="badge bg-emerald-500/15 text-emerald-300">
                        HIT
                      </span>
                    ) : (
                      <span className="badge bg-red-500/15 text-red-300">
                        PAGE FAULT
                      </span>
                    )}
                  </div>
                  <div className="mt-1 text-xs text-slate-400">
                    {step.evicted >= 0
                      ? `Evicted page G${step.evicted}`
                      : "No page evicted"}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-400">
                    Active algorithm
                  </div>
                  <div className="mt-1 inline-flex items-center gap-1.5 text-lg font-bold text-cyan-300">
                    <BrainCircuit size={18} /> {step.activeAlgorithm}
                  </div>
                  {step.decision && (
                    <div className="mt-1 text-xs text-amber-300">
                      {step.decision}
                    </div>
                  )}
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-400">
                    Running totals
                  </div>
                  <div className="mt-1 font-mono text-sm text-slate-100">
                    Hits {runningStats.hits} · Faults {runningStats.faults}
                  </div>
                  <div className="text-xs text-slate-400">
                    Hit ratio {(runningStats.hitRatio * 100).toFixed(1)}% over{" "}
                    {runningStats.accesses} accesses
                  </div>
                </div>
              </div>
            ) : (
              <p className="mt-4 text-sm text-slate-400">
                Press play or step forward to walk through the simulation.
              </p>
            )}

            <div className="mt-5">
              <FrameGrid
                frames={displayFrames}
                highlightGlobalId={step?.page ?? null}
                evictedGlobalId={step && step.evicted >= 0 ? step.evicted : null}
                fault={step?.fault ?? false}
              />
            </div>
          </div>

          <div className="grid gap-6 xl:grid-cols-2">
            <div className="card">
              <h2 className="card-title mb-4">Full Run Summary (engine)</h2>
              <dl className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <dt className="text-xs uppercase tracking-wide text-slate-400">
                    Total accesses
                  </dt>
                  <dd className="mt-1 font-mono text-lg text-slate-50">
                    {result.summary.accesses}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <dt className="text-xs uppercase tracking-wide text-slate-400">
                    Hits / Faults
                  </dt>
                  <dd className="mt-1 font-mono text-lg text-slate-50">
                    {result.summary.hits} / {result.summary.faults}
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <dt className="text-xs uppercase tracking-wide text-slate-400">
                    Hit ratio
                  </dt>
                  <dd className="mt-1 font-mono text-lg text-emerald-300">
                    {(result.summary.hitRatio * 100).toFixed(1)}%
                  </dd>
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <dt className="text-xs uppercase tracking-wide text-slate-400">
                    Replacements
                  </dt>
                  <dd className="mt-1 font-mono text-lg text-slate-50">
                    {result.summary.replacements}
                  </dd>
                </div>
              </dl>

              <div className="mt-5 border-t border-slate-800 pt-4">
                <label className="label" htmlFor="save-name">
                  Save this run to history
                </label>
                <div className="flex gap-2">
                  <input
                    id="save-name"
                    className="input"
                    value={saveName}
                    onChange={(e) => setSaveName(e.target.value)}
                  />
                  <button
                    className="btn-secondary shrink-0"
                    onClick={handleSaveRun}
                  >
                    <Save size={16} /> Save run
                  </button>
                </div>
                {savedMessage && (
                  <p className="mt-2 text-sm text-emerald-300">
                    {savedMessage}
                  </p>
                )}
              </div>
            </div>

            <div className="card">
              <h2 className="card-title mb-4">
                Adaptive Strategy Decisions ({result.decisions.length})
              </h2>
              {result.decisions.length === 0 ? (
                <p className="text-sm text-slate-400">
                  {result.algorithm === "ADAPTIVE"
                    ? "The controller kept a single strategy for the whole run — the observed workload never crossed a switching threshold."
                    : "Decisions are only produced by the ADAPTIVE algorithm. Run with ADAPTIVE selected to see strategy switches and their reasons."}
                </p>
              ) : (
                <ul className="space-y-3">
                  {result.decisions.map((decision, i) => (
                    <li
                      key={i}
                      className="rounded-lg border border-amber-500/25 bg-amber-500/5 p-3"
                    >
                      <div className="flex flex-wrap items-center gap-2 text-sm">
                        <span className="badge bg-amber-500/15 text-amber-300">
                          At access {decision.atIndex}
                        </span>
                        <span className="font-mono font-semibold text-slate-100">
                          {decision.from} → {decision.to}
                        </span>
                      </div>
                      <p className="mt-1.5 text-sm text-slate-300">
                        {decision.reason}
                      </p>
                      <div className="mt-2 flex flex-wrap gap-x-4 gap-y-1 font-mono text-xs text-slate-400">
                        <span>
                          reuse {(decision.reuseRatio * 100).toFixed(0)}%
                        </span>
                        <span>
                          sequential{" "}
                          {(decision.sequentialRatio * 100).toFixed(0)}%
                        </span>
                        <span>
                          distinct {(decision.distinctRatio * 100).toFixed(0)}%
                        </span>
                        <span>
                          fault rate {(decision.faultRate * 100).toFixed(0)}%
                        </span>
                      </div>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          </div>

          <div className="card">
            <h2 className="card-title mb-4">Execution History (this run)</h2>
            <div className="max-h-64 overflow-y-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className="th">#</th>
                    <th className="th">Page</th>
                    <th className="th">Result</th>
                    <th className="th">Algorithm</th>
                    <th className="th">Evicted</th>
                    <th className="th">Frames after access</th>
                  </tr>
                </thead>
                <tbody>
                  {result.steps.map((s) => (
                    <tr
                      key={s.index}
                      onClick={() => {
                        setPlaying(false);
                        setCurrent(s.index);
                      }}
                      className={`cursor-pointer border-b border-slate-800/60 hover:bg-slate-800/40 ${
                        s.index === current ? "bg-cyan-500/10" : ""
                      }`}
                    >
                      <td className="td font-mono">{s.index + 1}</td>
                      <td className="td font-mono">G{s.page}</td>
                      <td className="td">
                        {s.hit ? (
                          <span className="badge bg-emerald-500/15 text-emerald-300">
                            Hit
                          </span>
                        ) : (
                          <span className="badge bg-red-500/15 text-red-300">
                            Fault
                          </span>
                        )}
                      </td>
                      <td className="td">{s.activeAlgorithm}</td>
                      <td className="td font-mono">
                        {s.evicted >= 0 ? `G${s.evicted}` : "—"}
                      </td>
                      <td className="td font-mono text-xs">
                        [{s.frames.map((f) => (f < 0 ? "·" : f)).join(", ")}]
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
