// Shared types for the Adaptive Hybrid Paging & Segmentation Memory Simulator.
// These mirror the C++ backend REST API contract exactly.

export type PageKey =
  | "dashboard"
  | "processes"
  | "architecture"
  | "translation"
  | "adaptive"
  | "comparison"
  | "history"
  | "about";

export interface Config {
  pageSize: number;
  totalMemory: number;
  numFrames: number;
}

export interface PageEntry {
  page: number;
  globalId: number;
  frame: number;
  present: boolean;
}

export interface Segment {
  segId: number;
  name: string;
  type: string;
  size: number;
  numPages: number;
  pageTable: PageEntry[];
}

export interface Process {
  pid: number;
  name: string;
  size: number;
  segments: Segment[];
}

export interface Frame {
  frame: number;
  occupied: boolean;
  pid: number;
  segId: number;
  page: number;
  globalId: number;
}

export interface SimState {
  config: Config;
  processes: Process[];
  frames: Frame[];
  allocatedFrames: number;
  freeFrames: number;
  totalSegments: number;
  totalPages: number;
}

export type TranslateStatus =
  | "ok"
  | "page_fault_loaded"
  | "invalid_segment"
  | "segment_limit_exceeded"
  | "invalid_process";

export interface TranslateStep {
  step: number;
  title: string;
  detail: string;
  value: string;
}

export interface TranslateResult {
  pid: number;
  segId: number;
  offset: number;
  pageSize: number;
  status: string;
  page: number;
  displacement: number;
  frame: number;
  physicalAddress: number | null;
  message: string;
  steps: TranslateStep[];
}

export interface SimStep {
  index: number;
  page: number;
  hit: boolean;
  fault: boolean;
  frames: number[];
  evicted: number;
  activeAlgorithm: string;
  decision: string | null;
}

export interface SimSummary {
  accesses: number;
  hits: number;
  faults: number;
  replacements: number;
  hitRatio: number;
  faultRatio: number;
}

export interface AdaptiveDecision {
  atIndex: number;
  from: string;
  to: string;
  reason: string;
  reuseRatio: number;
  sequentialRatio: number;
  distinctRatio: number;
  faultRate: number;
}

export type AlgorithmName = "FIFO" | "LRU" | "ADAPTIVE";

export interface SimResult {
  algorithm: string;
  steps: SimStep[];
  summary: SimSummary;
  decisions: AdaptiveDecision[];
  finalAlgorithm: string;
}

export interface AllocateResult {
  state: SimState;
  allocatedPages: number;
  unallocatedPages: number;
  message: string;
}

export type WorkloadType =
  | "sequential"
  | "random"
  | "repeated"
  | "locality"
  | "mixed";

export interface WorkloadResult {
  type: string;
  length: number;
  references: number[];
  description: string;
}

export interface CompareAlgorithmSummary extends SimSummary {
  algorithm: string;
}

export interface CompareAdaptiveSummary extends SimSummary {
  algorithm: string;
  finalAlgorithm: string;
}

export interface CompareResult {
  FIFO: CompareAlgorithmSummary;
  LRU: CompareAlgorithmSummary;
  ADAPTIVE: CompareAdaptiveSummary;
  adaptiveDecisions: AdaptiveDecision[];
  memoryUtilization: number;
}

export interface HistoryItem {
  id: number;
  name: string;
  kind: string;
  algorithm: string;
  numFrames: number;
  accesses: number;
  hits: number;
  faults: number;
  hitRatio: number;
  createdAt: string;
}

export interface HistoryDetail extends HistoryItem {
  references: number[];
  summary: SimSummary;
}

// ---- Request payloads ----

export interface ConfigPayload {
  pageSize: number;
  totalMemory: number;
}

export interface SegmentInput {
  name: string;
  type: string;
  size: number;
}

export interface CreateProcessPayload {
  name: string;
  segments: SegmentInput[];
}

export interface TranslatePayload {
  pid: number;
  segment: number;
  offset: number;
}

export interface GenerateWorkloadPayload {
  type: WorkloadType;
  length: number;
  seed: number;
}

export interface SimulatePayload {
  algorithm: AlgorithmName;
  references: number[];
  numFrames: number;
  windowSize?: number;
  reuseThreshold?: number;
  sequentialThreshold?: number;
}

export interface ComparePayload {
  references: number[];
  numFrames: number;
  windowSize?: number;
  reuseThreshold?: number;
  sequentialThreshold?: number;
}

export interface SaveHistoryPayload {
  name: string;
  kind: string;
  algorithm: string;
  numFrames: number;
  references: number[];
  summary: SimSummary;
}
