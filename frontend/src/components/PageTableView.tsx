import type { Segment } from "../types";

interface PageTableViewProps {
  segment: Segment;
}

/** Renders the page table of one segment: page -> frame mapping with presence bits. */
export default function PageTableView({ segment }: PageTableViewProps) {
  if (segment.pageTable.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        Segment {segment.segId} ({segment.name}) has no pages yet. Allocate
        memory to build its page table.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-slate-800">
            <th className="th">Page</th>
            <th className="th">Global Page ID</th>
            <th className="th">Frame</th>
            <th className="th">Present</th>
          </tr>
        </thead>
        <tbody>
          {segment.pageTable.map((entry) => (
            <tr
              key={entry.page}
              className="border-b border-slate-800/60 hover:bg-slate-800/30"
            >
              <td className="td font-mono">{entry.page}</td>
              <td className="td font-mono">G{entry.globalId}</td>
              <td className="td font-mono">
                {entry.present ? entry.frame : "—"}
              </td>
              <td className="td">
                {entry.present ? (
                  <span className="badge bg-emerald-500/15 text-emerald-300">
                    In memory
                  </span>
                ) : (
                  <span className="badge bg-slate-700/60 text-slate-300">
                    On disk
                  </span>
                )}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
