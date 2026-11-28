import type { Frame } from "../types";

interface FrameGridProps {
  frames: Frame[];
  /** Global page id of the page referenced in the current step (highlighted). */
  highlightGlobalId?: number | null;
  /** Global page id that was evicted in the current step (shown in red). */
  evictedGlobalId?: number | null;
  /** When true, the highlighted cell flashes as a page fault. */
  fault?: boolean;
}

/**
 * Visual grid of physical memory frames. Works both with live backend frames
 * and with frame snapshots converted from simulation steps.
 */
export default function FrameGrid({
  frames,
  highlightGlobalId = null,
  evictedGlobalId = null,
  fault = false,
}: FrameGridProps) {
  if (frames.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        No frames configured. Set the memory configuration first.
      </p>
    );
  }

  return (
    <div
      className="grid gap-2"
      style={{
        gridTemplateColumns: "repeat(auto-fill, minmax(118px, 1fr))",
      }}
    >
      {frames.map((frame) => {
        const isHighlight =
          frame.occupied &&
          highlightGlobalId !== null &&
          frame.globalId === highlightGlobalId;
        const isEvicted =
          evictedGlobalId !== null && frame.globalId === evictedGlobalId;

        let classes =
          "rounded-lg border p-2 transition-colors duration-300 min-h-[86px] flex flex-col ";
        if (!frame.occupied) {
          classes += "border-slate-800 bg-slate-800/30 text-slate-500";
        } else if (isEvicted) {
          classes += "border-red-500/70 bg-red-500/10 text-red-200";
        } else if (isHighlight && fault) {
          classes +=
            "border-red-400 bg-red-500/15 text-red-100 fault-flash";
        } else if (isHighlight) {
          classes +=
            "border-emerald-400 bg-emerald-500/15 text-emerald-100 frame-pop";
        } else {
          classes += "border-cyan-500/40 bg-cyan-500/10 text-cyan-100";
        }

        return (
          <div key={frame.frame} className={classes}>
            <div className="flex items-center justify-between">
              <span className="text-[11px] font-bold uppercase tracking-wide opacity-80">
                Frame {frame.frame}
              </span>
              <span
                className={`h-2 w-2 rounded-full ${
                  frame.occupied ? "bg-cyan-400" : "bg-slate-600"
                }`}
              />
            </div>
            {frame.occupied ? (
              <div className="mt-1.5 space-y-0.5">
                <div className="font-mono text-sm font-semibold">
                  Page G{frame.globalId}
                </div>
                <div className="text-[11px] leading-tight opacity-90">
                  PID {frame.pid} · Seg {frame.segId}
                </div>
                <div className="text-[11px] leading-tight opacity-90">
                  Page {frame.page}
                  {isEvicted ? " · evicted" : ""}
                </div>
              </div>
            ) : (
              <div className="mt-2 text-xs font-medium">Free</div>
            )}
          </div>
        );
      })}
    </div>
  );
}
