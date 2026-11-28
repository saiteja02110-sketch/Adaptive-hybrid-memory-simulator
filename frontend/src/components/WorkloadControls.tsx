import { useState } from "react";
import { Dices, ListPlus } from "lucide-react";
import { api, errorMessage } from "../services/api";
import type { WorkloadType } from "../types";

interface WorkloadControlsProps {
  references: number[];
  description: string;
  onLoad: (references: number[], description: string) => void;
  onError: (message: string) => void;
}

const WORKLOAD_TYPES: { value: WorkloadType; label: string }[] = [
  { value: "sequential", label: "Sequential access" },
  { value: "random", label: "Random access" },
  { value: "repeated", label: "Repeated page access" },
  { value: "locality", label: "Locality-based access" },
  { value: "mixed", label: "Mixed workload" },
];

/**
 * Shared workload picker: generate a predefined workload from the backend
 * engine, or load a custom user-typed page-reference sequence.
 */
export default function WorkloadControls({
  references,
  description,
  onLoad,
  onError,
}: WorkloadControlsProps) {
  const [type, setType] = useState<WorkloadType>("locality");
  const [length, setLength] = useState(24);
  const [seed, setSeed] = useState(42);
  const [customText, setCustomText] = useState("");
  const [generating, setGenerating] = useState(false);

  async function handleGenerate() {
    if (length < 1) {
      onError("Workload length must be at least 1.");
      return;
    }
    setGenerating(true);
    try {
      const result = await api.generateWorkload({ type, length, seed });
      onLoad(result.references, result.description);
    } catch (error) {
      onError(errorMessage(error));
    } finally {
      setGenerating(false);
    }
  }

  function handleLoadCustom() {
    const tokens = customText.split(/[\s,]+/).filter((t) => t.length > 0);
    if (tokens.length === 0) {
      onError("Enter at least one page id in the custom sequence.");
      return;
    }
    const parsed: number[] = [];
    for (const token of tokens) {
      const value = Number(token);
      if (!Number.isInteger(value) || value < 0) {
        onError(`"${token}" is not a valid page id (use non-negative integers).`);
        return;
      }
      parsed.push(value);
    }
    onLoad(parsed, "Custom user-defined reference sequence");
  }

  return (
    <div className="space-y-4">
      <div className="grid gap-3 sm:grid-cols-4">
        <div className="sm:col-span-2">
          <label className="label" htmlFor="wl-type">
            Workload type
          </label>
          <select
            id="wl-type"
            className="input"
            value={type}
            onChange={(e) => setType(e.target.value as WorkloadType)}
          >
            {WORKLOAD_TYPES.map((t) => (
              <option key={t.value} value={t.value}>
                {t.label}
              </option>
            ))}
          </select>
        </div>
        <div>
          <label className="label" htmlFor="wl-length">
            Length
          </label>
          <input
            id="wl-length"
            type="number"
            min={1}
            max={500}
            className="input"
            value={length}
            onChange={(e) => setLength(Number(e.target.value))}
          />
        </div>
        <div>
          <label className="label" htmlFor="wl-seed">
            Seed
          </label>
          <input
            id="wl-seed"
            type="number"
            className="input"
            value={seed}
            onChange={(e) => setSeed(Number(e.target.value))}
          />
        </div>
      </div>

      <button
        className="btn-primary"
        onClick={handleGenerate}
        disabled={generating}
      >
        <Dices size={16} />
        {generating ? "Generating…" : "Generate workload"}
      </button>

      <div>
        <label className="label" htmlFor="wl-custom">
          Or enter a custom page-reference sequence (comma / space separated
          global page ids)
        </label>
        <textarea
          id="wl-custom"
          className="input font-mono"
          rows={2}
          placeholder="e.g. 0, 1, 2, 1, 3, 0, 4, 1, 2, 3"
          value={customText}
          onChange={(e) => setCustomText(e.target.value)}
        />
        <button className="btn-secondary mt-2" onClick={handleLoadCustom}>
          <ListPlus size={16} /> Load custom sequence
        </button>
      </div>

      {references.length > 0 && (
        <div className="rounded-lg border border-slate-800 bg-slate-800/30 p-3">
          <div className="text-xs font-semibold uppercase tracking-wide text-slate-400">
            Current reference string · {references.length} accesses
          </div>
          <div className="mt-1 text-sm text-slate-300">{description}</div>
          <div className="mt-2 flex flex-wrap gap-1">
            {references.slice(0, 60).map((ref, i) => (
              <span
                key={i}
                className="rounded bg-slate-800 px-1.5 py-0.5 font-mono text-xs text-cyan-200"
              >
                {ref}
              </span>
            ))}
            {references.length > 60 && (
              <span className="px-1 py-0.5 text-xs text-slate-400">
                … and {references.length - 60} more
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
