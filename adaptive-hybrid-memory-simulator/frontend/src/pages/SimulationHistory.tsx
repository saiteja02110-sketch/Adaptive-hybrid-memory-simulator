import { useCallback, useEffect, useState } from "react";
import { Eye, RefreshCw, Trash2, X } from "lucide-react";
import { api, errorMessage } from "../services/api";
import type { HistoryDetail, HistoryItem } from "../types";

interface SimulationHistoryProps {
  onError: (message: string) => void;
}

export default function SimulationHistory({
  onError,
}: SimulationHistoryProps) {
  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [detail, setDetail] = useState<HistoryDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const history = await api.getHistory();
      setItems(history);
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setLoading(false);
    }
  }, [onError]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleView(id: number) {
    setDetailLoading(true);
    try {
      const record = await api.getHistoryItem(id);
      setDetail(record);
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setDetailLoading(false);
    }
  }

  async function handleDelete(item: HistoryItem) {
    const confirmed = window.confirm(
      `Delete saved run #${item.id} ("${item.name}") from history? This cannot be undone.`
    );
    if (!confirmed) return;
    try {
      await api.deleteHistoryItem(item.id);
      if (detail?.id === item.id) setDetail(null);
      await load();
    } catch (error) {
      onError(errorMessage(error));
    }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold text-slate-50">
            Simulation History
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Runs and comparisons saved to the SQLite database by the backend.
            Reloading the page or restarting the server keeps this history.
          </p>
        </div>
        <button className="btn-secondary" onClick={load} disabled={loading}>
          <RefreshCw size={16} /> Refresh
        </button>
      </div>

      <div className="card">
        {loading ? (
          <p className="text-sm text-slate-400">Loading history…</p>
        ) : items.length === 0 ? (
          <p className="text-sm text-slate-400">
            No saved runs yet. Execute a simulation in{" "}
            <span className="text-slate-200">Adaptive Memory</span> or a
            comparison in{" "}
            <span className="text-slate-200">Performance Comparison</span> and
            use its Save button — the record will be stored here.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full border-collapse">
              <thead>
                <tr className="border-b border-slate-800">
                  <th className="th">ID</th>
                  <th className="th">Name</th>
                  <th className="th">Kind</th>
                  <th className="th">Algorithm</th>
                  <th className="th">Frames</th>
                  <th className="th">Accesses</th>
                  <th className="th">Hits</th>
                  <th className="th">Faults</th>
                  <th className="th">Hit ratio</th>
                  <th className="th">Saved at</th>
                  <th className="th">Actions</th>
                </tr>
              </thead>
              <tbody>
                {items.map((item) => (
                  <tr
                    key={item.id}
                    className="border-b border-slate-800/60 hover:bg-slate-800/30"
                  >
                    <td className="td font-mono">{item.id}</td>
                    <td className="td font-medium">{item.name}</td>
                    <td className="td">
                      <span className="badge bg-slate-700/60 text-slate-200">
                        {item.kind}
                      </span>
                    </td>
                    <td className="td">{item.algorithm}</td>
                    <td className="td font-mono">{item.numFrames}</td>
                    <td className="td font-mono">{item.accesses}</td>
                    <td className="td font-mono">{item.hits}</td>
                    <td className="td font-mono">{item.faults}</td>
                    <td className="td font-mono">
                      {(item.hitRatio * 100).toFixed(1)}%
                    </td>
                    <td className="td text-xs text-slate-400">
                      {new Date(item.createdAt).toLocaleString()}
                    </td>
                    <td className="td">
                      <div className="flex gap-1.5">
                        <button
                          className="btn-small"
                          onClick={() => handleView(item.id)}
                          disabled={detailLoading}
                          title="View details"
                        >
                          <Eye size={14} /> View
                        </button>
                        <button
                          className="btn-danger"
                          onClick={() => handleDelete(item)}
                          title="Delete record"
                        >
                          <Trash2 size={14} />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {detail !== null && (
        <div className="card">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="card-title">
              Run #{detail.id} — {detail.name}
            </h2>
            <button
              className="btn-small"
              onClick={() => setDetail(null)}
              title="Close details"
            >
              <X size={14} /> Close
            </button>
          </div>

          <dl className="mt-4 grid grid-cols-2 gap-3 text-sm sm:grid-cols-3 xl:grid-cols-6">
            <div className="rounded-lg bg-slate-800/50 p-3">
              <dt className="text-xs uppercase tracking-wide text-slate-400">
                Accesses
              </dt>
              <dd className="mt-1 font-mono text-lg text-slate-50">
                {detail.summary.accesses}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3">
              <dt className="text-xs uppercase tracking-wide text-slate-400">
                Hits
              </dt>
              <dd className="mt-1 font-mono text-lg text-emerald-300">
                {detail.summary.hits}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3">
              <dt className="text-xs uppercase tracking-wide text-slate-400">
                Faults
              </dt>
              <dd className="mt-1 font-mono text-lg text-red-300">
                {detail.summary.faults}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3">
              <dt className="text-xs uppercase tracking-wide text-slate-400">
                Replacements
              </dt>
              <dd className="mt-1 font-mono text-lg text-slate-50">
                {detail.summary.replacements}
              </dd>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3">
              <dt className="text-xs uppercase tracking-wide text-slate-400">
                Hit ratio
              </dt>
              <dd className="mt-1 font-mono text-lg text-slate-50">
                {(detail.summary.hitRatio * 100).toFixed(1)}%
              </dd>
            </div>
            <div className="rounded-lg bg-slate-800/50 p-3">
              <dt className="text-xs uppercase tracking-wide text-slate-400">
                Fault ratio
              </dt>
              <dd className="mt-1 font-mono text-lg text-slate-50">
                {(detail.summary.faultRatio * 100).toFixed(1)}%
              </dd>
            </div>
          </dl>

          <div className="mt-4">
            <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
              Reference string ({detail.references.length} accesses) ·{" "}
              {detail.algorithm} · {detail.numFrames} frames
            </div>
            <div className="mt-2 flex flex-wrap gap-1">
              {detail.references.map((ref, i) => (
                <span
                  key={i}
                  className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-cyan-200"
                >
                  {ref}
                </span>
              ))}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
