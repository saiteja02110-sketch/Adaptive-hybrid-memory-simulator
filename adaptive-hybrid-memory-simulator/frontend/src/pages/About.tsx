import {
  ArrowLeftRight,
  BrainCircuit,
  Cpu,
  Database,
  Globe,
  Layers,
  Settings2,
  Users,
} from "lucide-react";

function Section({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof Cpu;
  title: string;
  children: React.ReactNode;
}) {
  return (
    <div className="card">
      <h2 className="card-title mb-3 flex items-center gap-2">
        <Icon size={16} className="text-cyan-300" /> {title}
      </h2>
      <div className="space-y-2 text-sm leading-relaxed text-slate-300">
        {children}
      </div>
    </div>
  );
}

export default function About() {
  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-50">
          Adaptive Hybrid Paging and Segmentation Memory Management Simulator
        </h1>
        <p className="mt-1 text-sm text-slate-400">
          A capstone project demonstrating how an operating system manages
          memory by combining segmentation with paging — and how the
          page-replacement strategy can adapt itself to the workload it
          observes.
        </p>
      </div>

      <Section icon={Cpu} title="Project Objectives">
        <ul className="list-inside list-disc space-y-1">
          <li>
            Demonstrate hybrid memory management: processes divided into
            logical segments, each segment divided into fixed-size pages,
            mapped onto physical frames.
          </li>
          <li>
            Perform real logical-to-physical address translation with segment
            limit checks, page-fault detection and page loading.
          </li>
          <li>
            Implement FIFO and LRU page replacement correctly and measure
            them on identical workloads.
          </li>
          <li>
            Adapt the replacement strategy automatically from observed access
            patterns — reuse, sequentiality, working-set behaviour and fault
            rate — with a deterministic, explainable policy.
          </li>
          <li>
            Visualise every operation (allocation, translation, faults,
            evictions, strategy switches) from live engine data, and persist
            simulation history for later analysis.
          </li>
        </ul>
      </Section>

      <div className="grid gap-6 xl:grid-cols-3">
        <Section icon={Settings2} title="Module 1 — Configuration">
          <p>
            Processes are created with Code, Data, Stack and Heap segments of
            configurable sizes. The engine builds segment tables and page
            tables, allocates pages into physical frames, and reports
            allocated and unallocated memory. Invalid configurations are
            rejected with explicit errors.
          </p>
        </Section>
        <Section icon={ArrowLeftRight} title="Module 2 — Translation">
          <p>
            A logical address (segment, offset) is validated against the
            segment table, split into page number and displacement, resolved
            through the segment&apos;s page table to a frame, and combined
            into a physical address — with page faults and protection errors
            handled and shown step by step.
          </p>
        </Section>
        <Section icon={BrainCircuit} title="Module 3 — Adaptive Management">
          <p>
            Workloads run against FIFO, LRU and an adaptive controller. Over a
            sliding observation window the controller measures reuse ratio,
            sequential ratio, distinct-page ratio and fault rate; strong
            temporal locality selects LRU, sequential low-reuse streams select
            FIFO, and every switch is recorded with its reason.
          </p>
        </Section>
      </div>

      <Section icon={Layers} title="How It Works">
        <p>
          <span className="font-mono text-cyan-300">
            page = offset / pageSize
          </span>{" "}
          ·{" "}
          <span className="font-mono text-cyan-300">
            displacement = offset % pageSize
          </span>{" "}
          ·{" "}
          <span className="font-mono text-cyan-300">
            physical = frame × pageSize + displacement
          </span>
        </p>
        <p>
          The C++20 engine owns all memory-management logic: Process, Segment,
          PageTable, PhysicalMemory, AddressTranslator, the replacement
          algorithms and the SimulationEngine are plain C++ classes with no
          dependency on the frontend. The React UI only sends requests and
          renders what the engine returns, so every chart, table and frame
          shown in this application is the result of an actual simulation.
        </p>
      </Section>

      <div className="grid gap-6 xl:grid-cols-2">
        <Section icon={Globe} title="Technology Stack">
          <ul className="list-inside list-disc space-y-1">
            <li>Backend / engine: C++20, object-oriented design, CMake</li>
            <li>REST API: C++ HTTP server, JSON request/response</li>
            <li>Database: SQLite (configurations, workloads, history, results)</li>
            <li>Frontend: React + TypeScript + Vite</li>
            <li>Styling: Tailwind CSS · Charts: Recharts · Icons: Lucide</li>
            <li>Runs fully locally on Windows 10/11 — no cloud services</li>
          </ul>
        </Section>
        <Section icon={Database} title="Data & Honesty Guarantees">
          <ul className="list-inside list-disc space-y-1">
            <li>No performance figure is hardcoded in the frontend.</li>
            <li>
              The same workload and configuration always produce the same
              result (deterministic engine, seeded workload generation).
            </li>
            <li>
              If the backend is unreachable, the UI shows an error banner
              instead of invented data.
            </li>
            <li>
              Saved runs in Simulation History are the actual engine summaries
              stored in SQLite.
            </li>
          </ul>
        </Section>
      </div>

      <Section icon={Users} title="Team">
        <p>Team: add member names here</p>
        <p className="text-slate-400">
          Guided by: add guide name here
        </p>
      </Section>
    </div>
  );
}
