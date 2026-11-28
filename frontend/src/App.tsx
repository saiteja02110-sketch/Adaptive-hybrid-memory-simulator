import { useCallback, useEffect, useState } from "react";
import { AlertTriangle, RefreshCw, ServerOff, X } from "lucide-react";
import Sidebar from "./components/Sidebar";
import Dashboard from "./pages/Dashboard";
import ProcessConfig from "./pages/ProcessConfig";
import Architecture from "./pages/Architecture";
import AddressTranslation from "./pages/AddressTranslation";
import AdaptiveMemory from "./pages/AdaptiveMemory";
import PerformanceComparison from "./pages/PerformanceComparison";
import SimulationHistory from "./pages/SimulationHistory";
import About from "./pages/About";
import { api, errorMessage } from "./services/api";
import type { PageKey, SimState } from "./types";

const PAGE_TITLES: Record<PageKey, string> = {
  dashboard: "Dashboard",
  processes: "Process Configuration",
  architecture: "Hybrid Memory Architecture",
  translation: "Address Translation",
  adaptive: "Adaptive Memory Management",
  comparison: "Performance Comparison",
  history: "Simulation History",
  about: "About Project",
};

export default function App() {
  const [page, setPage] = useState<PageKey>("dashboard");
  const [state, setState] = useState<SimState | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const reportError = useCallback((message: string) => {
    setError(message);
  }, []);

  const refresh = useCallback(async () => {
    try {
      const next = await api.getState();
      setState(next);
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    refresh();
  }, [refresh]);

  const needsState =
    page !== "history" && page !== "about";

  return (
    <div className="flex min-h-screen bg-[#0b1220]">
      <Sidebar active={page} onNavigate={setPage} />

      <div className="flex min-w-0 flex-1 flex-col">
        <header className="flex items-center justify-between border-b border-slate-800 bg-slate-950/60 px-4 py-3 lg:px-8">
          <div className="text-sm font-semibold text-slate-200">
            {PAGE_TITLES[page]}
          </div>
          <div className="flex items-center gap-3 text-xs">
            {state ? (
              <span className="inline-flex items-center gap-1.5 text-emerald-300">
                <span className="h-2 w-2 rounded-full bg-emerald-400" />
                Backend connected · {state.config.numFrames} frames · page{" "}
                {state.config.pageSize} B
              </span>
            ) : (
              <span className="inline-flex items-center gap-1.5 text-red-300">
                <span className="h-2 w-2 rounded-full bg-red-400" />
                Backend unreachable
              </span>
            )}
            <button
              className="btn-small"
              onClick={refresh}
              title="Reload state from backend"
            >
              <RefreshCw size={13} /> Refresh
            </button>
          </div>
        </header>

        {error && (
          <div className="mx-4 mt-4 flex items-start gap-3 rounded-lg border border-red-500/40 bg-red-500/10 px-4 py-3 text-sm text-red-200 lg:mx-8">
            <AlertTriangle size={18} className="mt-0.5 shrink-0" />
            <div className="flex-1">
              <span className="font-semibold">Backend error: </span>
              {error}
            </div>
            <button
              onClick={() => setError(null)}
              className="shrink-0 text-red-300 hover:text-red-100"
              title="Dismiss"
            >
              <X size={16} />
            </button>
          </div>
        )}

        <main className="flex-1 overflow-y-auto px-4 py-6 lg:px-8">
          {loading && state === null ? (
            <div className="flex h-64 items-center justify-center text-sm text-slate-400">
              Connecting to the simulation engine…
            </div>
          ) : needsState && state === null ? (
            <div className="mx-auto max-w-lg rounded-xl border border-slate-800 bg-slate-900/70 p-8 text-center">
              <ServerOff size={36} className="mx-auto text-red-300" />
              <h2 className="mt-3 text-lg font-semibold text-slate-100">
                Backend unavailable
              </h2>
              <p className="mt-2 text-sm text-slate-400">
                This page needs live data from the C++ simulation engine, and
                the API could not be reached. Start the backend (it listens on
                http://localhost:8080), then press Refresh. No data is faked
                in the meantime.
              </p>
              <button className="btn-primary mt-4" onClick={refresh}>
                <RefreshCw size={16} /> Retry connection
              </button>
            </div>
          ) : (
            <>
              {page === "dashboard" && state && <Dashboard state={state} />}
              {page === "processes" && state && (
                <ProcessConfig
                  state={state}
                  onStateChange={setState}
                  refresh={refresh}
                  onError={reportError}
                />
              )}
              {page === "architecture" && state && (
                <Architecture state={state} />
              )}
              {page === "translation" && state && (
                <AddressTranslation
                  state={state}
                  refresh={refresh}
                  onError={reportError}
                />
              )}
              {page === "adaptive" && state && (
                <AdaptiveMemory state={state} onError={reportError} />
              )}
              {page === "comparison" && state && (
                <PerformanceComparison state={state} onError={reportError} />
              )}
              {page === "history" && (
                <SimulationHistory onError={reportError} />
              )}
              {page === "about" && <About />}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
