import { useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { BarChart3, Save } from "lucide-react";
import WorkloadControls from "../components/WorkloadControls";
import { api, errorMessage } from "../services/api";
import type {
  CompareResult,
  SimState,
  SimSummary,
} from "../types";

interface PerformanceComparisonProps {
  state: SimState;
  onError: (message: string) => void;
}

const BAR_COLORS: Record<string, string> = {
  FIFO: "#38bdf8",
  LRU: "#818cf8",
  Adaptive: "#34d399",
};

const tooltipStyle = {
  backgroundColor: "#0f172a",
  border: "1px solid #1e293b",
  borderRadius: 8,
  color: "#e2e8f0",
};

export default function PerformanceComparison({
  state,
  onError,
}: PerformanceComparisonProps) {
  const [references, setReferences] = useState<number[]>([]);
  const [description, setDescription] = useState("");
  const [numFrames, setNumFrames] = useState(state.config.numFrames);
  const [windowSize, setWindowSize] = useState(20);
  const [reuseThreshold, setReuseThreshold] = useState(0.5);
  const [sequentialThreshold, setSequentialThreshold] = useState(0.5);

  const [result, setResult] = useState<CompareResult | null>(null);
  const [comparing, setComparing] = useState(false);
  const [saveName, setSaveName] = useState("");
  const [savedMessage, setSavedMessage] = useState<string | null>(null);

  async function handleCompare() {
    if (references.length === 0) {
      onError("Generate a workload or load a custom sequence first.");
      return;
    }
    if (numFrames < 1) {
      onError("Number of frames must be at least 1.");
      return;
    }
    setComparing(true);
    setSavedMessage(null);
    try {
      const compareResult = await api.compare({
        references,
        numFrames,
        windowSize,
        reuseThreshold,
        sequentialThreshold,
      });
      setResult(compareResult);
      setSaveName(
        `Comparison · ${references.length} accesses · ${numFrames} frames`
      );
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setComparing(false);
    }
  }

  async function handleSaveComparison() {
    if (result === null) return;
    if (saveName.trim() === "") {
      onError("Enter a name for this saved comparison.");
      return;
    }
    const adaptiveSummary: SimSummary = {
      accesses: result.ADAPTIVE.accesses,
      hits: result.ADAPTIVE.hits,
      faults: result.ADAPTIVE.faults,
      replacements: result.ADAPTIVE.replacements,
      hitRatio: result.ADAPTIVE.hitRatio,
      faultRatio: result.ADAPTIVE.faultRatio,
    };
    try {
      const saved = await api.saveHistory({
        name: saveName.trim(),
        kind: "comparison",
        algorithm: `ADAPTIVE (final: ${result.ADAPTIVE.finalAlgorithm})`,
        numFrames,
        references,
        summary: adaptiveSummary,
      });
      setSavedMessage(
        `Comparison saved to history as #${saved.id} (adaptive summary recorded).`
      );
    } catch (error) {
      onError(errorMessage(error));
    }
  }

  const faultData =
    result === null
      ? []
      : [
          { name: "FIFO", faults: result.FIFO.faults },
          { name: "LRU", faults: result.LRU.faults },
          { name: "Adaptive", faults: result.ADAPTIVE.faults },
        ];

  const hitData =
    result === null
      ? []
      : [
          {
            name: "FIFO",
            hitRatio: Number((result.FIFO.hitRatio * 100).toFixed(2)),
          },
          {
            name: "LRU",
            hitRatio: Number((result.LRU.hitRatio * 100).toFixed(2)),
          },
          {
            name: "Adaptive",
            hitRatio: Number((result.ADAPTIVE.hitRatio * 100).toFixed(2)),
          },
        ];

  const rows =
    result === null
      ? []
      : [
          { label: "FIFO", summary: result.FIFO as SimSummary },
          { label: "LRU", summary: result.LRU as SimSummary },
          { label: "Adaptive", summary: result.ADAPTIVE as SimSummary },
        ];

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-50">
          Performance Comparison
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Module 3 — the same workload and frame count are executed by the C++
          engine under FIFO, LRU and the adaptive strategy. Every number below
          is calculated by the engine from that run; nothing is precomputed in
          the frontend.
        </p>
      </div>

      <div className="card">
        <h2 className="card-title mb-4">Workload &amp; Configuration</h2>
        <WorkloadControls
          references={references}
          description={description}
          onLoad={(refs, desc) => {
            setReferences(refs);
            setDescription(desc);
          }}
          onError={onError}
        />
        <div className="mt-5 grid gap-4 border-t border-slate-800 pt-4 sm:grid-cols-4">
          <div>
            <label className="label" htmlFor="cmp-frames">
              Frames
            </label>
            <input
              id="cmp-frames"
              type="number"
              min={1}
              max={256}
              className="input"
              value={numFrames}
              onChange={(e) => setNumFrames(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label" htmlFor="cmp-window">
              Adaptive window size
            </label>
            <input
              id="cmp-window"
              type="number"
              min={2}
              className="input"
              value={windowSize}
              onChange={(e) => setWindowSize(Number(e.target.value))}
            />
          </div>
          <div>
            <label className="label" htmlFor="cmp-reuse">
              Reuse threshold (0–1)
            </label>
            <input
              id="cmp-reuse"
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
            <label className="label" htmlFor="cmp-seq">
              Sequential threshold (0–1)
            </label>
            <input
              id="cmp-seq"
              type="number"
              min={0}
              max={1}
              step={0.05}
              className="input"
              value={sequentialThreshold}
              onChange={(e) => setSequentialThreshold(Number(e.target.value))}
            />
          </div>
        </div>
        <button
          className="btn-primary mt-4"
          onClick={handleCompare}
          disabled={comparing}
        >
          <BarChart3 size={16} />
          {comparing ? "Comparing…" : "Compare FIFO vs LRU vs Adaptive"}
        </button>
      </div>

      {result !== null && (
        <>
          <div className="grid gap-6 xl:grid-cols-2">
            <div className="card">
              <h2 className="card-title mb-4">Page Faults Comparison</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={faultData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" tick={{ fill: "#94a3b8" }} />
                    <YAxis tick={{ fill: "#94a3b8" }} allowDecimals={false} />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="faults" name="Page faults" radius={[6, 6, 0, 0]}>
                      {faultData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={BAR_COLORS[entry.name]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="card">
              <h2 className="card-title mb-4">Hit Ratio Comparison (%)</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={hitData}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#1e293b" />
                    <XAxis dataKey="name" tick={{ fill: "#94a3b8" }} />
                    <YAxis
                      tick={{ fill: "#94a3b8" }}
                      domain={[0, 100]}
                      unit="%"
                    />
                    <Tooltip contentStyle={tooltipStyle} />
                    <Bar dataKey="hitRatio" name="Hit ratio %" radius={[6, 6, 0, 0]}>
                      {hitData.map((entry) => (
                        <Cell
                          key={entry.name}
                          fill={BAR_COLORS[entry.name]}
                        />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="card">
            <h2 className="card-title mb-4">Metrics (engine results)</h2>
            <div className="overflow-x-auto">
              <table className="w-full border-collapse">
                <thead>
                  <tr className="border-b border-slate-800">
                    <th className="th">Strategy</th>
                    <th className="th">Accesses</th>
                    <th className="th">Hits</th>
                    <th className="th">Faults</th>
                    <th className="th">Replacements</th>
                    <th className="th">Hit ratio</th>
                    <th className="th">Fault ratio</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((row) => (
                    <tr
                      key={row.label}
                      className="border-b border-slate-800/60 hover:bg-slate-800/30"
                    >
                      <td className="td font-semibold">
                        {row.label}
                        {row.label === "Adaptive" && (
                          <span className="ml-2 badge bg-emerald-500/15 text-emerald-300">
                            final: {result.ADAPTIVE.finalAlgorithm}
                          </span>
                        )}
                      </td>
                      <td className="td font-mono">{row.summary.accesses}</td>
                      <td className="td font-mono">{row.summary.hits}</td>
                      <td className="td font-mono">{row.summary.faults}</td>
                      <td className="td font-mono">
                        {row.summary.replacements}
                      </td>
                      <td className="td font-mono">
                        {(row.summary.hitRatio * 100).toFixed(1)}%
                      </td>
                      <td className="td font-mono">
                        {(row.summary.faultRatio * 100).toFixed(1)}%
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            <p className="mt-3 text-sm text-slate-400">
              Memory utilization for this comparison:{" "}
              <span className="font-mono text-cyan-300">
                {(result.memoryUtilization * 100).toFixed(1)}%
              </span>{" "}
              of the {numFrames} frames ended the run occupied.
            </p>

            <div className="mt-5 border-t border-slate-800 pt-4">
              <label className="label" htmlFor="cmp-save-name">
                Save this comparison to history
              </label>
              <div className="flex gap-2">
                <input
                  id="cmp-save-name"
                  className="input"
                  value={saveName}
                  onChange={(e) => setSaveName(e.target.value)}
                />
                <button
                  className="btn-secondary shrink-0"
                  onClick={handleSaveComparison}
                >
                  <Save size={16} /> Save comparison
                </button>
              </div>
              {savedMessage && (
                <p className="mt-2 text-sm text-emerald-300">{savedMessage}</p>
              )}
            </div>
          </div>

          <div className="card">
            <h2 className="card-title mb-4">
              Adaptive Decisions During Comparison (
              {result.adaptiveDecisions.length})
            </h2>
            {result.adaptiveDecisions.length === 0 ? (
              <p className="text-sm text-slate-400">
                The adaptive controller kept one strategy for this workload —
                no threshold was crossed.
              </p>
            ) : (
              <ul className="space-y-3">
                {result.adaptiveDecisions.map((decision, i) => (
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
        </>
      )}
    </div>
  );
}
