import { useState } from "react";
import {
  ChevronDown,
  ChevronRight,
  Eraser,
  Play,
  Plus,
  Save,
  Trash2,
} from "lucide-react";
import FrameGrid from "../components/FrameGrid";
import PageTableView from "../components/PageTableView";
import SegmentTableView from "../components/SegmentTableView";
import { api, errorMessage } from "../services/api";
import type { Process, SegmentInput, SimState } from "../types";

interface ProcessConfigProps {
  state: SimState;
  onStateChange: (state: SimState) => void;
  refresh: () => Promise<void>;
  onError: (message: string) => void;
}

const PAGE_SIZES = [256, 512, 1024, 2048, 4096];
const SEGMENT_TYPES = ["Code", "Data", "Stack", "Heap"];

interface SegmentRow {
  name: string;
  type: string;
  size: string;
}

const emptyRow = (): SegmentRow => ({ name: "", type: "Code", size: "1024" });

export default function ProcessConfig({
  state,
  onStateChange,
  refresh,
  onError,
}: ProcessConfigProps) {
  // Memory configuration form
  const [pageSize, setPageSize] = useState(state.config.pageSize);
  const [totalMemoryKB, setTotalMemoryKB] = useState(
    Math.round(state.config.totalMemory / 1024)
  );
  const [configMessage, setConfigMessage] = useState<string | null>(null);

  // Create-process form
  const [processName, setProcessName] = useState("");
  const [rows, setRows] = useState<SegmentRow[]>([
    { name: "Code", type: "Code", size: "2048" },
    { name: "Data", type: "Data", size: "1024" },
  ]);
  const [creating, setCreating] = useState(false);

  // Per-process UI state
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const [newSegment, setNewSegment] = useState<Record<number, SegmentRow>>({});
  const [sizeEdits, setSizeEdits] = useState<Record<string, string>>({});

  const [allocMessage, setAllocMessage] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const utilization =
    state.config.numFrames > 0
      ? (state.allocatedFrames / state.config.numFrames) * 100
      : 0;

  async function handleApplyConfig() {
    const totalMemory = totalMemoryKB * 1024;
    if (!PAGE_SIZES.includes(pageSize)) {
      onError("Choose a valid page size.");
      return;
    }
    if (totalMemory < pageSize) {
      onError("Total memory must be at least one page.");
      return;
    }
    const confirmed = window.confirm(
      "Applying a new memory configuration resets everything: all processes, allocations and frame contents will be cleared. Continue?"
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const next = await api.setConfig({ pageSize, totalMemory });
      onStateChange(next);
      setConfigMessage(
        `Configuration applied: page size ${pageSize} bytes, total memory ${totalMemory} bytes (${next.config.numFrames} frames). All previous state was reset.`
      );
      setAllocMessage(null);
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleReset() {
    const confirmed = window.confirm(
      "Reset the simulator to a fresh state? All processes and allocations will be removed."
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const next = await api.reset();
      onStateChange(next);
      setAllocMessage(null);
      setConfigMessage("Simulator reset to a fresh state.");
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function updateRow(index: number, patch: Partial<SegmentRow>) {
    setRows((prev) =>
      prev.map((row, i) => (i === index ? { ...row, ...patch } : row))
    );
  }

  async function handleCreateProcess() {
    if (processName.trim() === "") {
      onError("Enter a process name.");
      return;
    }
    const segments: SegmentInput[] = [];
    for (const row of rows) {
      const size = Number(row.size);
      if (row.name.trim() === "") {
        onError("Every segment needs a name.");
        return;
      }
      if (!Number.isFinite(size) || size <= 0) {
        onError(`Segment "${row.name}" needs a size greater than 0 bytes.`);
        return;
      }
      segments.push({ name: row.name.trim(), type: row.type, size });
    }
    if (segments.length === 0) {
      onError("Add at least one segment to the process.");
      return;
    }
    setCreating(true);
    try {
      await api.createProcess({ name: processName.trim(), segments });
      setProcessName("");
      setRows([emptyRow()]);
      await refresh();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setCreating(false);
    }
  }

  async function handleDeleteProcess(process: Process) {
    const confirmed = window.confirm(
      `Delete process ${process.pid} (${process.name}) and all of its segments?`
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      const next = await api.deleteProcess(process.pid);
      onStateChange(next);
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  function getNewSegment(pid: number): SegmentRow {
    return newSegment[pid] ?? emptyRow();
  }

  async function handleAddSegment(pid: number) {
    const row = getNewSegment(pid);
    const size = Number(row.size);
    if (row.name.trim() === "") {
      onError("Enter a name for the new segment.");
      return;
    }
    if (!Number.isFinite(size) || size <= 0) {
      onError("Segment size must be greater than 0 bytes.");
      return;
    }
    setBusy(true);
    try {
      await api.addSegment(pid, {
        name: row.name.trim(),
        type: row.type,
        size,
      });
      setNewSegment((prev) => ({ ...prev, [pid]: emptyRow() }));
      await refresh();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleModifySize(process: Process, segId: number) {
    const key = `${process.pid}-${segId}`;
    const raw = sizeEdits[key];
    const size = Number(raw);
    if (raw === undefined || !Number.isFinite(size) || size <= 0) {
      onError("Enter a valid new segment size in bytes (greater than 0).");
      return;
    }
    setBusy(true);
    try {
      await api.updateSegmentSize(process.pid, segId, size);
      await refresh();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleDeleteSegment(process: Process, segId: number) {
    const confirmed = window.confirm(
      `Delete segment ${segId} from process ${process.pid} (${process.name})?`
    );
    if (!confirmed) return;
    setBusy(true);
    try {
      await api.deleteSegment(process.pid, segId);
      await refresh();
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleAllocate() {
    setBusy(true);
    try {
      const result = await api.allocate();
      onStateChange(result.state);
      setAllocMessage(
        `${result.message} Allocated pages: ${result.allocatedPages}. Unallocated pages: ${result.unallocatedPages}.`
      );
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  async function handleDeallocate() {
    setBusy(true);
    try {
      const next = await api.deallocate();
      onStateChange(next);
      setAllocMessage("All memory deallocated. Every frame is free again.");
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-50">
          Process &amp; Segment Configuration
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Module 1 — configure physical memory, create processes with logical
          segments, and allocate frames.
        </p>
      </div>

      {/* Memory configuration */}
      <div className="card">
        <h2 className="card-title mb-4">Memory Configuration</h2>
        <div className="grid gap-4 sm:grid-cols-3">
          <div>
            <label className="label" htmlFor="cfg-pagesize">
              Page size (bytes)
            </label>
            <select
              id="cfg-pagesize"
              className="input"
              value={pageSize}
              onChange={(e) => setPageSize(Number(e.target.value))}
            >
              {PAGE_SIZES.map((size) => (
                <option key={size} value={size}>
                  {size} bytes
                </option>
              ))}
            </select>
          </div>
          <div>
            <label className="label" htmlFor="cfg-memory">
              Total physical memory (KB)
            </label>
            <input
              id="cfg-memory"
              type="number"
              min={1}
              className="input"
              value={totalMemoryKB}
              onChange={(e) => setTotalMemoryKB(Number(e.target.value))}
            />
          </div>
          <div className="flex items-end gap-2">
            <button
              className="btn-primary"
              onClick={handleApplyConfig}
              disabled={busy}
            >
              <Save size={16} /> Apply configuration
            </button>
            <button
              className="btn-secondary"
              onClick={handleReset}
              disabled={busy}
            >
              <Eraser size={16} /> Reset all
            </button>
          </div>
        </div>
        <p className="mt-3 text-xs text-amber-300/90">
          Warning: applying a new configuration resets all processes,
          allocations and frame contents.
        </p>
        <p className="mt-1 text-xs text-slate-400">
          Current engine configuration: page size {state.config.pageSize}{" "}
          bytes · total memory {state.config.totalMemory} bytes ·{" "}
          {state.config.numFrames} frames.
        </p>
        {configMessage && (
          <div className="mt-3 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-3 py-2 text-sm text-cyan-200">
            {configMessage}
          </div>
        )}
      </div>

      {/* Create process */}
      <div className="card">
        <h2 className="card-title mb-4">Create Process</h2>
        <div className="max-w-md">
          <label className="label" htmlFor="proc-name">
            Process name
          </label>
          <input
            id="proc-name"
            className="input"
            placeholder="e.g. TextEditor"
            value={processName}
            onChange={(e) => setProcessName(e.target.value)}
          />
        </div>

        <div className="mt-4 space-y-2">
          <div className="grid gap-2 text-xs font-semibold uppercase tracking-wide text-slate-400 sm:grid-cols-[1fr_160px_160px_40px]">
            <span>Segment name</span>
            <span>Type</span>
            <span>Size (bytes)</span>
            <span />
          </div>
          {rows.map((row, index) => (
            <div
              key={index}
              className="grid items-center gap-2 sm:grid-cols-[1fr_160px_160px_40px]"
            >
              <input
                className="input"
                placeholder="Segment name"
                value={row.name}
                onChange={(e) => updateRow(index, { name: e.target.value })}
              />
              <select
                className="input"
                value={row.type}
                onChange={(e) => updateRow(index, { type: e.target.value })}
              >
                {SEGMENT_TYPES.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </select>
              <input
                type="number"
                min={1}
                className="input"
                value={row.size}
                onChange={(e) => updateRow(index, { size: e.target.value })}
              />
              <button
                className="btn-small"
                title="Remove segment row"
                onClick={() =>
                  setRows((prev) => prev.filter((_, i) => i !== index))
                }
                disabled={rows.length <= 1}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
          <button
            className="btn-small"
            onClick={() => setRows((prev) => [...prev, emptyRow()])}
          >
            <Plus size={14} /> Add segment row
          </button>
        </div>

        <button
          className="btn-primary mt-4"
          onClick={handleCreateProcess}
          disabled={creating}
        >
          <Plus size={16} /> {creating ? "Creating…" : "Create process"}
        </button>
      </div>

      {/* Allocation controls */}
      <div className="card">
        <h2 className="card-title mb-4">Memory Allocation</h2>
        <div className="flex flex-wrap gap-2">
          <button
            className="btn-primary"
            onClick={handleAllocate}
            disabled={busy}
          >
            <Play size={16} /> Allocate memory
          </button>
          <button
            className="btn-secondary"
            onClick={handleDeallocate}
            disabled={busy}
          >
            <Eraser size={16} /> Deallocate all
          </button>
        </div>
        {allocMessage && (
          <div className="mt-3 rounded-lg border border-emerald-500/30 bg-emerald-500/10 px-3 py-2 text-sm text-emerald-200">
            {allocMessage}
          </div>
        )}
        <div className="mt-4">
          <div className="flex items-center justify-between text-xs text-slate-400">
            <span>
              Utilization: {state.allocatedFrames} / {state.config.numFrames}{" "}
              frames
            </span>
            <span className="font-mono text-cyan-300">
              {utilization.toFixed(1)}%
            </span>
          </div>
          <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-slate-800">
            <div
              className="h-full rounded-full bg-gradient-to-r from-cyan-500 to-blue-500 transition-all duration-500"
              style={{ width: `${utilization}%` }}
            />
          </div>
        </div>
        <div className="mt-4">
          <FrameGrid frames={state.frames} />
        </div>
      </div>

      {/* Process list */}
      <div className="space-y-4">
        <h2 className="text-lg font-semibold text-slate-100">
          Configured Processes ({state.processes.length})
        </h2>
        {state.processes.length === 0 && (
          <div className="card text-sm text-slate-400">
            No processes configured yet. Create one above — its segment table
            and page tables will appear here immediately.
          </div>
        )}
        {state.processes.map((process) => (
          <div key={process.pid} className="card">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="text-base font-bold text-slate-50">
                  PID {process.pid} · {process.name}
                </span>
                <span className="ml-3 text-sm text-slate-400">
                  Total size {process.size} bytes · {process.segments.length}{" "}
                  segments
                </span>
              </div>
              <button
                className="btn-danger"
                onClick={() => handleDeleteProcess(process)}
                disabled={busy}
              >
                <Trash2 size={14} /> Delete process
              </button>
            </div>

            <div className="mt-4">
              <SegmentTableView process={process} />
            </div>

            {/* Per-segment page tables + segment management */}
            <div className="mt-4 space-y-3">
              {process.segments.map((segment) => {
                const key = `${process.pid}-${segment.segId}`;
                const isOpen = expanded[key] ?? false;
                return (
                  <div
                    key={segment.segId}
                    className="rounded-lg border border-slate-800 bg-slate-800/20"
                  >
                    <div className="flex flex-wrap items-center gap-2 px-3 py-2">
                      <button
                        className="flex items-center gap-1 text-sm font-medium text-slate-200 hover:text-cyan-300"
                        onClick={() =>
                          setExpanded((prev) => ({ ...prev, [key]: !isOpen }))
                        }
                      >
                        {isOpen ? (
                          <ChevronDown size={16} />
                        ) : (
                          <ChevronRight size={16} />
                        )}
                        Segment {segment.segId} · {segment.name} ({segment.type}
                        ) — page table
                      </button>
                      <span className="ml-auto flex flex-wrap items-center gap-2">
                        <input
                          type="number"
                          min={1}
                          className="input w-28 py-1 text-xs"
                          placeholder={`${segment.size}`}
                          value={sizeEdits[key] ?? ""}
                          onChange={(e) =>
                            setSizeEdits((prev) => ({
                              ...prev,
                              [key]: e.target.value,
                            }))
                          }
                        />
                        <button
                          className="btn-small"
                          onClick={() => handleModifySize(process, segment.segId)}
                          disabled={busy}
                        >
                          Modify size
                        </button>
                        <button
                          className="btn-danger"
                          onClick={() =>
                            handleDeleteSegment(process, segment.segId)
                          }
                          disabled={busy}
                        >
                          <Trash2 size={12} /> Delete
                        </button>
                      </span>
                    </div>
                    {isOpen && (
                      <div className="border-t border-slate-800 px-3 py-2">
                        <PageTableView segment={segment} />
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            {/* Add segment */}
            <div className="mt-4 grid items-end gap-2 border-t border-slate-800 pt-4 sm:grid-cols-[1fr_160px_160px_auto]">
              <div>
                <label className="label">New segment name</label>
                <input
                  className="input"
                  placeholder="e.g. Heap"
                  value={getNewSegment(process.pid).name}
                  onChange={(e) =>
                    setNewSegment((prev) => ({
                      ...prev,
                      [process.pid]: {
                        ...getNewSegment(process.pid),
                        name: e.target.value,
                      },
                    }))
                  }
                />
              </div>
              <div>
                <label className="label">Type</label>
                <select
                  className="input"
                  value={getNewSegment(process.pid).type}
                  onChange={(e) =>
                    setNewSegment((prev) => ({
                      ...prev,
                      [process.pid]: {
                        ...getNewSegment(process.pid),
                        type: e.target.value,
                      },
                    }))
                  }
                >
                  {SEGMENT_TYPES.map((t) => (
                    <option key={t} value={t}>
                      {t}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="label">Size (bytes)</label>
                <input
                  type="number"
                  min={1}
                  className="input"
                  value={getNewSegment(process.pid).size}
                  onChange={(e) =>
                    setNewSegment((prev) => ({
                      ...prev,
                      [process.pid]: {
                        ...getNewSegment(process.pid),
                        size: e.target.value,
                      },
                    }))
                  }
                />
              </div>
              <button
                className="btn-secondary"
                onClick={() => handleAddSegment(process.pid)}
                disabled={busy}
              >
                <Plus size={16} /> Add segment
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}
