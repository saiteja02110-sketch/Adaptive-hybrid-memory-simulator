# Architecture

## Overview

The simulator is split into three independent layers:

```
React + TypeScript frontend  --REST/JSON-->  C++20 backend  -->  SQLite
(Vite, Tailwind, Recharts)                   (simulation engine)  (history)
```

The frontend contains **no simulation logic**. Every number it displays —
frame contents, hit ratios, fault counts, adaptive decisions — is computed by
the C++ engine and returned over the REST API.

## Backend modules

| Class | Responsibility |
|---|---|
| `Process`, `Segment`, `PageTableEntry`, `Frame` (`models.hpp`) | Data model: segment tables, page tables, physical frames. |
| `MemoryManager` | Owns configuration, processes and frames. Bulk allocation, deallocation, demand loading with FIFO eviction, process/segment CRUD with validation. |
| `AddressTranslator` | Step-by-step segmented-paging translation: segment validation, limit check, page/displacement split, page-table lookup, demand paging on faults, physical address computation. |
| `PageReplacementAlgorithm` | Abstract strategy interface (polymorphism). |
| `FIFOReplacement`, `LRUReplacement` | Concrete replacement strategies. |
| `AdaptiveReplacementController` | Runs FIFO and LRU trackers in parallel; a deterministic window policy selects which one picks victims. |
| `WorkloadGenerator` | Seeded, reproducible reference-string generators (sequential, random, repeated, locality, mixed). |
| `SimulationEngine` | Runs a reference string against a frame set, records every step and exact metrics (`PerformanceSummary`). |
| `Database` | SQLite persistence (vendored amalgamation — no external dependency). |
| `HttpServer` | Cross-platform socket HTTP server (Winsock on Windows, POSIX on Linux) with pattern routing, CORS and static serving of the built frontend. |
| `Json` | Minimal dependency-free JSON parser/serializer for the API. |

## Memory model

- A process is divided into logical **segments** (Code, Data, Stack, Heap).
- Each segment is divided into fixed-size **pages**; the segment owns a page
  table. Every page also gets a **global page id**, unique across processes,
  which is what workloads and the replacement simulator reference.
- Physical memory is an array of **frames** of the same size as a page.
- A logical address is `(PID, segment, offset)`:
  - `page = offset / pageSize`, `displacement = offset % pageSize`
  - `physical = frame * pageSize + displacement`
- Translation performs demand paging: a non-resident page faults, is loaded
  into a free frame, or evicts the earliest-loaded resident page (FIFO).

## Module 3 simulation model

The page-replacement simulator is deliberately independent of Module 1/2
state: it runs a reference string against a standalone frame set of a chosen
size, so FIFO, LRU and Adaptive can be compared on identical inputs. Results
are reproducible — the same input always produces the same steps and metrics
(verified by the test suite).

## API summary

| Endpoint | Purpose |
|---|---|
| `GET /api/health` | Liveness check |
| `GET /api/state` | Full simulator state (config, processes, frames) |
| `POST /api/config` | Set page size / total memory (resets state) |
| `POST /api/reset` | Clear processes and frames |
| `POST /api/processes`, `DELETE /api/processes/{pid}` | Process CRUD |
| `POST/PUT/DELETE /api/processes/{pid}/segments[/{segId}]` | Segment CRUD |
| `POST /api/allocate`, `POST /api/deallocate` | Bulk allocation |
| `POST /api/translate` | Step-by-step address translation |
| `POST /api/workloads/generate` | Seeded workload generation |
| `POST /api/simulate` | Run one strategy, step by step |
| `POST /api/compare` | FIFO vs LRU vs Adaptive on one workload |
| `GET/POST/DELETE /api/history[/{id}]` | Persisted simulation history (SQLite) |

All inputs are validated; invalid requests return `400` with a JSON
`{"error": "..."}` message.
