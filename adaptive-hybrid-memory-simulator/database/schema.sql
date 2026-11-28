-- Adaptive Hybrid Paging and Segmentation Memory Management Simulator
-- SQLite schema. The backend creates these tables automatically on first
-- launch (Database constructor); this file documents the schema and can be
-- used to initialise a database manually:
--   sqlite3 simulator.db < schema.sql

CREATE TABLE IF NOT EXISTS simulations (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    name            TEXT    NOT NULL,
    kind            TEXT    NOT NULL,           -- simulation | comparison
    algorithm       TEXT    NOT NULL,           -- FIFO | LRU | ADAPTIVE
    num_frames      INTEGER NOT NULL,
    references_json TEXT    NOT NULL,           -- JSON array of page ids
    summary_json    TEXT    NOT NULL,           -- JSON performance summary
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS configurations (
    id          INTEGER PRIMARY KEY AUTOINCREMENT,
    config_json TEXT NOT NULL,                  -- {pageSize, totalMemory, numFrames}
    created_at  TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS workloads (
    id              INTEGER PRIMARY KEY AUTOINCREMENT,
    type            TEXT    NOT NULL,           -- sequential|random|repeated|locality|mixed
    length          INTEGER NOT NULL,
    seed            INTEGER NOT NULL,
    references_json TEXT    NOT NULL,
    created_at      TEXT    NOT NULL DEFAULT (datetime('now'))
);

CREATE TABLE IF NOT EXISTS adaptive_decisions (
    id               INTEGER PRIMARY KEY AUTOINCREMENT,
    simulation_id    INTEGER,
    at_index         INTEGER NOT NULL,
    from_algo        TEXT    NOT NULL,
    to_algo          TEXT    NOT NULL,
    reason           TEXT    NOT NULL,
    reuse_ratio      REAL    NOT NULL,
    sequential_ratio REAL    NOT NULL,
    distinct_ratio   REAL    NOT NULL,
    fault_rate       REAL    NOT NULL,
    created_at       TEXT    NOT NULL DEFAULT (datetime('now'))
);
