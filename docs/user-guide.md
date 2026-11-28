# User Guide

## Starting the simulator (Windows 10/11)

1. Extract the project ZIP anywhere.
2. Double-click **`run.bat`** in the project root.
   - It starts the C++ backend (prebuilt — no compiler needed) and opens
     **http://localhost:8080** in your browser.
   - Keep the minimized "Memory Simulator Backend" window open while you
     work; close it to stop the server.
3. Optional developer route: run the frontend dev server instead —
   `cd frontend`, `npm install`, `npm run dev`, open
   http://localhost:5173 (it proxies `/api` to the backend on port 8080,
   so the backend must also be running).

## Module 1 — Process Configuration

1. Open **Process Configuration**.
2. Set the page size and total physical memory, click **Apply**
   (this resets all processes — page tables depend on the page size).
3. Create a process: give it a name and add segments (Code, Data, Stack,
   Heap) with sizes in bytes.
4. Click **Allocate Memory** to load all pages into frames. Watch the frame
   grid and the utilization bar; if processes need more pages than there are
   frames, the result message reports how many pages could not be allocated.
5. Segments can be resized or deleted, processes deleted, and memory
   deallocated from the same page. Segment tables and page tables update
   immediately.

## Module 2 — Address Translation

1. Open **Address Translation**.
2. Choose a process and segment, enter a byte offset, click **Translate**.
3. The result shows every step: segment-table lookup, limit check,
   page/displacement split, page-table lookup, and the physical address
   computation `frame × pageSize + displacement`.
4. Try these to see the error paths:
   - An offset equal to the segment size → **segment limit violation**.
   - A segment number that does not exist → **invalid segment**.
   - An offset in a page that was never allocated (use Deallocate first) →
     **page fault**, after which the page is loaded on demand and the
     translation completes.

## Module 3 — Adaptive Memory Management

1. Open **Adaptive Memory Management**.
2. Pick a workload type and length and click **Generate** — or paste your
   own comma-separated page-reference sequence (see
   `samples/workloads.md`).
3. Choose FIFO, LRU or ADAPTIVE, set the number of frames, and (for
   ADAPTIVE) the window size and thresholds.
4. Click **Run**, then use Play / Pause / Step / Restart and the speed
   control to walk through the simulation. The frame grid animates each
   access; hits, faults, evictions and running ratios update per step.
5. When the adaptive controller evaluates a window, its decision and the
   reason (with the measured reuse/sequential ratios) appear in the
   decisions list and on the step where it takes effect.
6. Click **Save Run** to persist the run to the SQLite history.

## Performance Comparison

1. Open **Performance Comparison**, generate or paste a workload, set the
   frame count, click **Compare Algorithms**.
2. FIFO, LRU and Adaptive run the *same* workload in the C++ engine; the
   page shows fault and hit-ratio charts plus a full metrics table.
3. Verification check: paste the classic string from
   `samples/workloads.md` with 3 frames — FIFO must show **15 faults** and
   LRU **12 faults**.

## Simulation History

Saved runs are stored in SQLite (`backend/simulator.db`, created
automatically on first launch). Open **Simulation History** to list, inspect
(references + summary) or delete past runs.

## Troubleshooting

| Problem | Fix |
|---|---|
| "Backend unreachable" banner in the UI | The backend is not running. Start it with `run.bat`, or check that port 8080 is free. |
| Port 8080 already in use | Close the other program using it, or set the `PORT` environment variable before starting the backend (and update the Vite proxy if using the dev server). |
| Page shows "Frontend not built yet" | Run `scripts\build.bat` (needs Node.js) to build `frontend\dist`, or use the Vite dev server on port 5173. |
| Backend window closes instantly | Run `backend\prebuilt\sim_server.exe` from a Command Prompt to see the error message (usually the port is taken). |
| Want a fresh database | Stop the backend and delete `backend\simulator.db`; it is recreated empty on the next launch. |
| Rebuilding from source | Install CMake, a C++20 compiler (MinGW-w64 or Visual Studio Build Tools) and Node.js 18+, then run `scripts\build.bat`. `scripts\test.bat` builds and runs the engine tests. |
