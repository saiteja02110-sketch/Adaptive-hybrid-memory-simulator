import { useEffect, useState } from "react";
import { ArrowDown, ArrowRight } from "lucide-react";
import FrameGrid from "../components/FrameGrid";
import PageTableView from "../components/PageTableView";
import SegmentTableView from "../components/SegmentTableView";
import type { SimState } from "../types";

interface ArchitectureProps {
  state: SimState;
}

/**
 * Module 2 explanation page: how segmented paging works, backed by the live
 * segment tables, page tables and frame map of a selected process.
 */
export default function Architecture({ state }: ArchitectureProps) {
  const [selectedPid, setSelectedPid] = useState<number | null>(
    state.processes.length > 0 ? state.processes[0].pid : null
  );

  useEffect(() => {
    if (
      selectedPid === null ||
      !state.processes.some((p) => p.pid === selectedPid)
    ) {
      setSelectedPid(
        state.processes.length > 0 ? state.processes[0].pid : null
      );
    }
  }, [state.processes, selectedPid]);

  const process =
    state.processes.find((p) => p.pid === selectedPid) ?? null;

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-50">
          Hybrid Memory Architecture
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          Module 2 — segmented paging: processes are divided into logical
          segments, and every segment is divided into fixed-size pages that are
          mapped onto physical frames.
        </p>
      </div>

      {/* Logical address structure */}
      <div className="card">
        <h2 className="card-title mb-4">Logical Address Structure</h2>
        <div className="flex flex-col gap-2 md:flex-row">
          <div className="flex-1 rounded-lg border border-blue-500/40 bg-blue-500/10 p-3 text-center">
            <div className="text-sm font-bold text-slate-50">
              Segment Number (s)
            </div>
            <div className="mt-1 text-xs text-slate-300">
              Selects an entry in the segment table
            </div>
          </div>
          <div className="flex-[2] rounded-lg border border-cyan-500/40 bg-cyan-500/10 p-3 text-center">
            <div className="text-sm font-bold text-slate-50">
              Offset within Segment
            </div>
            <div className="mt-1 flex flex-col gap-2 sm:flex-row">
              <span className="flex-1 rounded bg-slate-900/60 px-2 py-1 text-xs text-cyan-200">
                Page Number p = offset / page size
              </span>
              <span className="flex-1 rounded bg-slate-900/60 px-2 py-1 text-xs text-cyan-200">
                Displacement d = offset % page size
              </span>
            </div>
          </div>
        </div>

        <div className="mt-5 space-y-2 text-sm leading-relaxed text-slate-300">
          <p>
            <span className="font-semibold text-slate-100">Translation:</span>{" "}
            the segment number indexes the segment table, which gives the base
            of that segment&apos;s page table and its limit. If the offset is
            within the limit, it is split into a page number and a displacement.
            The page table entry yields the frame number, and the physical
            address is{" "}
            <span className="font-mono text-cyan-300">
              (frame × page size) + displacement
            </span>
            .
          </p>
          <p>
            If the segment number is invalid, the access is rejected. If the
            offset exceeds the segment limit, a segment boundary violation is
            raised. If the page is not present, a page fault occurs and the
            engine loads the page into a free frame — replacing another page
            when memory is full.
          </p>
        </div>

        <div className="mt-4 flex flex-col items-center gap-1 text-xs text-slate-400">
          <div className="rounded bg-slate-800 px-3 py-1.5 font-mono">
            (segment, offset)
          </div>
          <ArrowDown size={14} />
          <div className="rounded bg-slate-800 px-3 py-1.5">
            Segment table → page table base + limit check
          </div>
          <ArrowDown size={14} />
          <div className="rounded bg-slate-800 px-3 py-1.5">
            Page table → frame number (or page fault)
          </div>
          <ArrowDown size={14} />
          <div className="rounded bg-cyan-500/15 px-3 py-1.5 font-mono text-cyan-200">
            physical address = frame × page size + displacement
          </div>
        </div>
      </div>

      {/* Live tables */}
      <div className="card">
        <h2 className="card-title mb-4">Live Tables from the Engine</h2>
        {state.processes.length === 0 ? (
          <p className="text-sm text-slate-400">
            No processes configured yet. Create a process in{" "}
            <span className="text-slate-200">Process Configuration</span> and
            allocate memory — its real segment table and page tables will be
            shown here.
          </p>
        ) : (
          <>
            <div className="max-w-sm">
              <label className="label" htmlFor="arch-process">
                Process
              </label>
              <select
                id="arch-process"
                className="input"
                value={selectedPid ?? ""}
                onChange={(e) => setSelectedPid(Number(e.target.value))}
              >
                {state.processes.map((p) => (
                  <option key={p.pid} value={p.pid}>
                    PID {p.pid} · {p.name}
                  </option>
                ))}
              </select>
            </div>

            {process && (
              <div className="mt-5 space-y-6">
                <div>
                  <h3 className="mb-2 text-sm font-semibold text-slate-200">
                    Segment Table — PID {process.pid} ({process.name})
                  </h3>
                  <SegmentTableView process={process} />
                </div>

                {process.segments.map((segment) => (
                  <div key={segment.segId}>
                    <h3 className="mb-2 flex items-center gap-2 text-sm font-semibold text-slate-200">
                      Page Table — Segment {segment.segId} ({segment.name},{" "}
                      {segment.type})
                      <ArrowRight size={14} className="text-slate-500" />
                      <span className="font-normal text-slate-400">
                        {segment.numPages} pages of {state.config.pageSize}{" "}
                        bytes
                      </span>
                    </h3>
                    <PageTableView segment={segment} />
                  </div>
                ))}
              </div>
            )}
          </>
        )}
      </div>

      <div className="card">
        <h2 className="card-title mb-4">Physical Memory Frame Map (live)</h2>
        <FrameGrid frames={state.frames} />
        <p className="mt-3 text-xs text-slate-400">
          {state.allocatedFrames} of {state.config.numFrames} frames allocated
          · {state.freeFrames} free · page size {state.config.pageSize} bytes
        </p>
      </div>
    </div>
  );
}
