# Algorithms

## Segmented paging translation

```
logical address = (segment s, offset o)
segment table[s] -> page table, limit
if s invalid            -> segmentation fault (invalid segment)
if o >= limit           -> segmentation fault (limit violation)
page        = o / pageSize
displacement = o % pageSize
if page table[page] not present -> page fault, load page (demand paging)
physical address = frame * pageSize + displacement
```

## FIFO (First In First Out)

Frames form a queue in load order. On a fault with no free frame, the page
that has been resident longest is evicted. Simple and cheap; ignores how
recently or often a page is used, and can suffer Belady's anomaly (more
frames → more faults on some strings — see `samples/workloads.md`).

## LRU (Least Recently Used)

Every access updates a recency timestamp. On a fault, the resident page with
the oldest timestamp is evicted. Exploits temporal locality; never suffers
Belady's anomaly, but needs per-access bookkeeping.

## Adaptive Replacement Selection

The controller runs **both** trackers on every access (FIFO load order and
LRU recency are both maintained), but only the *active* strategy selects
victims. Selection is re-evaluated at deterministic observation-window
boundaries — never randomly.

**Configurable parameters** (sent with `/api/simulate` and `/api/compare`):

| Parameter | Default | Meaning |
|---|---|---|
| `windowSize` | 20 | References per observation window (min 4) |
| `reuseThreshold` | 0.40 | Reuse ratio at/above which LRU is selected |
| `sequentialThreshold` | 0.50 | Sequential ratio at/above which FIFO is selected |

**Metrics computed over each completed window:**

- **Reuse ratio** — fraction of references whose page already appeared
  earlier in the same window (temporal locality / page reuse).
- **Sequential ratio** — fraction of adjacent pairs `(a, b)` with `b = a + 1`.
- **Distinct ratio** — distinct pages / window length (working-set spread).
- **Fault rate** — faults / window length.

**Policy (evaluated in this order):**

1. `reuseRatio >= reuseThreshold` → select **LRU**
   ("strong temporal locality and repeated page reuse").
2. Else `sequentialRatio >= sequentialThreshold` → select **FIFO**
   ("sequential streaming with low reuse").
3. Else keep the current strategy ("mixed pattern — insufficient evidence
   to switch").

The controller starts as FIFO. Every evaluation — switch or keep — is
recorded with its metrics and a human-readable reason, returned in the
`decisions` array of the simulation result and shown in the UI next to the
step at which it takes effect. Because both trackers observe every access,
switching strategies never loses history, and results are fully
reproducible for a given input.

## Workload generators

All generators are seeded (`std::mt19937`) so a workload is reproducible:

- **Sequential** — pages in increasing order, wrapping.
- **Random** — uniform over existing pages.
- **Repeated** — a hot subset (~20% of pages) receives ~80% of references.
- **Locality** — references cluster in a working set of ≤4 pages that drifts
  slowly across the page space.
- **Mixed** — sequential, random, repeated and locality phases concatenated.
