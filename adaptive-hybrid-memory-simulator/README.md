# Adaptive Hybrid Paging and Segmentation Memory Management Simulator

An interactive capstone application that demonstrates how an operating system
manages memory with **segmented paging**, demand paging, page replacement
(**FIFO**, **LRU**) and a **deterministic adaptive controller** that switches
strategy based on measured workload behaviour — all computed by a real C++20
simulation engine and visualised in a React dashboard.

## Quick start (Windows 10/11, nothing to install)

1. Extract the ZIP.
2. Double-click **`run.bat`**.
3. Your browser opens at **http://localhost:8080**.

`run.bat` uses the prebuilt backend in `backend\prebuilt\sim_server.exe`
(cross-compiled from the C++ source in this repo) and the prebuilt frontend in
`frontend\dist`. No compiler, Node.js, cloud account or API key is required.
The SQLite database is created automatically on first launch.

## The three modules

1. **Process & Segment Configuration** — create processes with Code / Data /
   Stack / Heap segments, configure page size and physical memory, allocate
   pages into frames, and inspect segment tables, page tables and the frame
   map live.
2. **Hybrid Paging, Segmentation & Address Translation** — enter a logical
   address `(PID, segment, offset)` and watch every translation step:
   segment validation, limit check, page/displacement split, page-table
   lookup, page-fault handling with demand paging, and physical address
   computation. Invalid segments and limit violations are reported as
   segmentation faults.
3. **Adaptive Memory Management & Performance Evaluation** — generate
   workloads (sequential, random, repeated, locality, mixed) or paste your
   own reference string; run FIFO, LRU or the adaptive controller step by
   step with an animated frame grid; see *why* the adaptive controller
   switches strategy (measured reuse and sequential ratios over a
   configurable observation window); compare all three strategies on the
   same workload with charts; save runs to a persistent SQLite history.

## Verification you can repeat

- Engine test suite: `scripts\test.bat` — 125 checks covering process /
  segment creation, page creation, allocation limits, valid and invalid
  translation, segment-limit violations, page faults, FIFO and LRU
  correctness, adaptive selection, metric calculations and multi-process
  isolation.
- Textbook check: paste the classic Silberschatz reference string from
  `samples\workloads.md` into a comparison with 3 frames — FIFO reports
  **15 faults**, LRU **12 faults**.

## Rebuilding from source

Requirements: CMake 3.16+, a C++20 compiler (MinGW-w64 or Visual Studio
Build Tools), Node.js 18+.

```
scripts\install.bat   :: checks the tools above
scripts\build.bat     :: builds backend (CMake) and frontend (npm)
scripts\test.bat      :: builds and runs the C++ tests
```

Backend only, manually:

```
cmake -S backend -B backend\build -DCMAKE_BUILD_TYPE=Release
cmake --build backend\build
backend\build\sim_server.exe        :: serves API + frontend on port 8080
```

Frontend dev mode (proxies `/api` to the backend):

```
cd frontend
npm install
npm run dev                         :: http://localhost:5173
```

## Project structure

```
backend/    C++20 engine + REST API (CMake), vendored SQLite, tests
frontend/   React + TypeScript + Vite + Tailwind + Recharts
database/   schema.sql (tables are also auto-created by the backend)
docs/       architecture.md, algorithms.md, user-guide.md
samples/    example configuration + sample workloads
scripts/    install.bat, build.bat, run.bat, test.bat
run.bat     one-click launcher
```

See `docs/architecture.md` for the design, `docs/algorithms.md` for the
adaptive selection policy, and `docs/user-guide.md` for a walkthrough and
troubleshooting.
