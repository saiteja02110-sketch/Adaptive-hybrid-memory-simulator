import { useEffect, useState } from "react";
import {
  ArrowRight,
  Boxes,
  Cpu,
  Database,
  FileStack,
  Grid3X3,
  Layers,
  MemoryStick,
  PlayCircle,
} from "lucide-react";
import FrameGrid from "../components/FrameGrid";
import StatCard from "../components/StatCard";
import { api } from "../services/api";
import type { HistoryItem, SimState } from "../types";

interface DashboardProps {
  state: SimState;
}

function FlowBox({
  title,
  lines,
  accent,
}: {
  title: string;
  lines: string[];
  accent: string;
}) {
  return (
    <div className={`flex-1 rounded-lg border p-3 text-center ${accent}`}>
      <div className="text-sm font-bold text-slate-50">{title}</div>
      {lines.map((line) => (
        <div key={line} className="mt-0.5 text-xs text-slate-300">
          {line}
        </div>
      ))}
    </div>
  );
}

export default function Dashboard({ state }: DashboardProps) {
  const [latestRun, setLatestRun] = useState<HistoryItem | null>(null);
  const [historyLoaded, setHistoryLoaded] = useState(false);

  useEffect(() => {
    let cancelled = false;
    api
      .getHistory()
      .then((items) => {
        if (cancelled) return;
        const latest =
          items.length > 0
            ? items.reduce((a, b) => (b.id > a.id ? b : a))
            : null;
        setLatestRun(latest);
        setHistoryLoaded(true);
      })
      .catch(() => {
        if (!cancelled) setHistoryLoaded(true);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const utilization =
    state.config.numFrames > 0
      ? (state.allocatedFrames / state.config.numFrames) * 100
      : 0;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-50">Dashboard</h1>
        <p className="mt-1 text-sm text-slate-400">
          Live overview of the hybrid paging + segmentation memory managed by
          the C++ simulation engine.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        <StatCard
          title="Configured Processes"
          value={state.processes.length}
          subtitle="Processes known to the memory manager"
          icon={Cpu}
        />
        <StatCard
          title="Total Segments"
          value={state.totalSegments}
          subtitle="Code / Data / Stack / Heap segments"
          icon={Layers}
          accentClass="bg-blue-500/15 text-blue-300"
        />
        <StatCard
          title="Total Physical Frames"
          value={state.config.numFrames}
          subtitle={`${state.config.totalMemory} bytes · page size ${state.config.pageSize} bytes`}
          icon={Grid3X3}
          accentClass="bg-indigo-500/15 text-indigo-300"
        />
        <StatCard
          title="Allocated Frames"
          value={state.allocatedFrames}
          subtitle="Frames currently holding a page"
          icon={MemoryStick}
          accentClass="bg-emerald-500/15 text-emerald-300"
        />
        <StatCard
          title="Free Frames"
          value={state.freeFrames}
          subtitle="Frames available for page loads"
          icon={Boxes}
          accentClass="bg-amber-500/15 text-amber-300"
        />
        <StatCard
          title="Total Pages"
          value={state.totalPages}
          subtitle="Pages across all segments"
          icon={FileStack}
          accentClass="bg-fuchsia-500/15 text-fuchsia-300"
        />
      </div>

      <div className="card">
        <div className="flex items-center justify-between">
          <h2 className="card-title">Memory Utilization</h2>
          <span className="font-mono text-sm text-cyan-300">
            {utilization.toFixed(1)}%
          </span>
        </div>
        <div className="mt-3 h-4 overflow-hidden rounded-full bg-slate-800">
          <div
            className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
            style={{ width: `${utilization}%` }}
          />
        </div>
        <div className="mt-2 text-xs text-slate-400">
          {state.allocatedFrames} of {state.config.numFrames} frames allocated
        </div>
      </div>

      <div className="card">
        <h2 className="card-title mb-4">Hybrid Memory Architecture Overview</h2>
        <div className="flex flex-col items-stretch gap-2 md:flex-row md:items-center">
          <FlowBox
            title="Process"
            lines={["Logical address space", "(segment, offset)"]}
            accent="border-blue-500/40 bg-blue-500/10"
          />
          <ArrowRight className="mx-auto shrink-0 rotate-90 text-slate-500 md:rotate-0" size={20} />
          <FlowBox
            title="Segments"
            lines={["Code · Data", "Stack · Heap"]}
            accent="border-cyan-500/40 bg-cyan-500/10"
          />
          <ArrowRight className="mx-auto shrink-0 rotate-90 text-slate-500 md:rotate-0" size={20} />
          <FlowBox
            title="Pages"
            lines={["Each segment is split", "into fixed-size pages"]}
            accent="border-teal-500/40 bg-teal-500/10"
          />
          <ArrowRight className="mx-auto shrink-0 rotate-90 text-slate-500 md:rotate-0" size={20} />
          <FlowBox
            title="Frames"
            lines={["Pages are loaded into", "physical frames on demand"]}
            accent="border-indigo-500/40 bg-indigo-500/10"
          />
          <ArrowRight className="mx-auto shrink-0 rotate-90 text-slate-500 md:rotate-0" size={20} />
          <FlowBox
            title="Physical Memory"
            lines={[`${state.config.totalMemory} bytes total`, `${state.config.numFrames} frames`]}
            accent="border-violet-500/40 bg-violet-500/10"
          />
        </div>
        <p className="mt-4 text-sm leading-relaxed text-slate-400">
          A logical address names a segment and an offset. The segment table
          locates the segment&apos;s page table, the offset is split into a page
          number and a displacement, and the page table yields the frame that
          holds the page in physical memory.
        </p>
      </div>

      <div className="grid gap-6 xl:grid-cols-2">
        <div className="card">
          <h2 className="card-title mb-4">Physical Memory Map</h2>
          <FrameGrid frames={state.frames} />
        </div>

        <div className="card">
          <h2 className="card-title mb-4">
            <span className="inline-flex items-center gap-2">
              <PlayCircle size={16} className="text-cyan-300" />
              Latest Saved Simulation Run
            </span>
          </h2>
          {!historyLoaded ? (
            <p className="text-sm text-slate-500">Loading history…</p>
          ) : latestRun === null ? (
            <div className="rounded-lg border border-dashed border-slate-700 p-4 text-sm text-slate-400">
              <Database size={18} className="mb-2 text-slate-500" />
              No simulation run yet. Run a workload in{" "}
              <span className="text-slate-200">Adaptive Memory</span> or{" "}
              <span className="text-slate-200">Performance Comparison</span>{" "}
              and save it — the most recent saved run will appear here.
            </div>
          ) : (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="badge bg-cyan-500/15 text-cyan-300">
                  {latestRun.algorithm}
                </span>
                <span className="badge bg-slate-700/60 text-slate-300">
                  {latestRun.kind}
                </span>
                <span className="text-xs text-slate-500">
                  {new Date(latestRun.createdAt).toLocaleString()}
                </span>
              </div>
              <div className="text-sm font-medium text-slate-200">
                {latestRun.name}
              </div>
              <div className="grid grid-cols-2 gap-3 text-sm">
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-400">
                    Page faults (latest saved run)
                  </div>
                  <div className="mt-1 text-xl font-bold text-red-300">
                    {latestRun.faults}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-400">
                    Hit ratio (latest saved run)
                  </div>
                  <div className="mt-1 text-xl font-bold text-emerald-300">
                    {(latestRun.hitRatio * 100).toFixed(1)}%
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-400">
                    Accesses / Hits
                  </div>
                  <div className="mt-1 font-mono text-base text-slate-100">
                    {latestRun.accesses} / {latestRun.hits}
                  </div>
                </div>
                <div className="rounded-lg bg-slate-800/50 p-3">
                  <div className="text-xs uppercase tracking-wide text-slate-400">
                    Frames used
                  </div>
                  <div className="mt-1 font-mono text-base text-slate-100">
                    {latestRun.numFrames}
                  </div>
                </div>
              </div>
              <p className="text-xs text-slate-500">
                The adaptive algorithm of the latest saved run is shown by its
                algorithm label above (for adaptive runs this is the strategy
                recorded when the run was saved).
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
