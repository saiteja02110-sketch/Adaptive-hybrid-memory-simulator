import type { Process } from "../types";

interface SegmentTableViewProps {
  process: Process;
}

/** Renders the segment table of one process exactly as reported by the backend. */
export default function SegmentTableView({ process }: SegmentTableViewProps) {
  if (process.segments.length === 0) {
    return (
      <p className="text-sm text-slate-500">
        Process {process.pid} has no segments.
      </p>
    );
  }

  return (
    <div className="overflow-x-auto">
      <table className="w-full border-collapse">
        <thead>
          <tr className="border-b border-slate-800">
            <th className="th">Seg ID</th>
            <th className="th">Name</th>
            <th className="th">Type</th>
            <th className="th">Size (bytes)</th>
            <th className="th">Pages</th>
            <th className="th">Base (first page)</th>
          </tr>
        </thead>
        <tbody>
          {process.segments.map((segment) => (
            <tr
              key={segment.segId}
              className="border-b border-slate-800/60 hover:bg-slate-800/30"
            >
              <td className="td font-mono">{segment.segId}</td>
              <td className="td font-medium">{segment.name}</td>
              <td className="td">
                <span className="badge bg-blue-500/15 text-blue-300">
                  {segment.type}
                </span>
              </td>
              <td className="td font-mono">{segment.size}</td>
              <td className="td font-mono">{segment.numPages}</td>
              <td className="td font-mono">
                {segment.pageTable.length > 0
                  ? `G${segment.pageTable[0].globalId}`
                  : "—"}
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
