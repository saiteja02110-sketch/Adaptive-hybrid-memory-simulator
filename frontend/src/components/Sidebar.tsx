import {
  ArrowLeftRight,
  BarChart3,
  BrainCircuit,
  Cpu,
  History,
  Info,
  LayoutDashboard,
  Layers,
  Settings2,
} from "lucide-react";
import type { LucideIcon } from "lucide-react";
import type { PageKey } from "../types";

interface NavItem {
  key: PageKey;
  label: string;
  icon: LucideIcon;
}

const NAV_ITEMS: NavItem[] = [
  { key: "dashboard", label: "Dashboard", icon: LayoutDashboard },
  { key: "processes", label: "Process Configuration", icon: Settings2 },
  { key: "architecture", label: "Hybrid Architecture", icon: Layers },
  { key: "translation", label: "Address Translation", icon: ArrowLeftRight },
  { key: "adaptive", label: "Adaptive Memory", icon: BrainCircuit },
  { key: "comparison", label: "Performance Comparison", icon: BarChart3 },
  { key: "history", label: "Simulation History", icon: History },
  { key: "about", label: "About Project", icon: Info },
];

interface SidebarProps {
  active: PageKey;
  onNavigate: (page: PageKey) => void;
}

export default function Sidebar({ active, onNavigate }: SidebarProps) {
  return (
    <aside className="flex w-16 shrink-0 flex-col border-r border-slate-800 bg-slate-950/80 lg:w-64">
      <div className="flex items-center gap-3 border-b border-slate-800 px-3 py-4 lg:px-5">
        <div className="rounded-lg bg-cyan-500/15 p-2 text-cyan-300">
          <Cpu size={22} />
        </div>
        <div className="hidden lg:block">
          <div className="text-sm font-bold leading-tight text-slate-50">
            Adaptive Hybrid Memory
          </div>
          <div className="text-xs text-slate-400">
            Paging + Segmentation Simulator
          </div>
        </div>
      </div>

      <nav className="flex-1 space-y-1 overflow-y-auto px-2 py-4 lg:px-3">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const isActive = active === item.key;
          return (
            <button
              key={item.key}
              onClick={() => onNavigate(item.key)}
              title={item.label}
              className={`flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition ${
                isActive
                  ? "bg-cyan-600/20 text-cyan-200 ring-1 ring-cyan-500/40"
                  : "text-slate-300 hover:bg-slate-800/70 hover:text-slate-100"
              }`}
            >
              <Icon size={18} className="shrink-0" />
              <span className="hidden truncate lg:inline">{item.label}</span>
            </button>
          );
        })}
      </nav>

      <div className="hidden border-t border-slate-800 px-5 py-3 text-[11px] leading-relaxed text-slate-500 lg:block">
        C++20 simulation engine · REST API on :8080 · All values shown come from
        live simulation runs.
      </div>
    </aside>
  );
}
