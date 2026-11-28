import type {
  AllocateResult,
  ComparePayload,
  CompareResult,
  ConfigPayload,
  CreateProcessPayload,
  GenerateWorkloadPayload,
  HistoryDetail,
  HistoryItem,
  Process,
  SaveHistoryPayload,
  SegmentInput,
  SimResult,
  SimState,
  SimulatePayload,
  TranslatePayload,
  TranslateResult,
  WorkloadResult,
} from "../types";

// In local development, Vite proxies "/api" to the C++ server. In production,
// VITE_API_BASE_URL points directly to the deployed Render API.
const BASE_URL = (import.meta.env.VITE_API_BASE_URL || "/api").replace(/\/+$/, "");

async function request<T>(path: string, options?: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(`${BASE_URL}${path}`, {
      headers: { "Content-Type": "application/json" },
      ...options,
    });
  } catch {
    throw new Error(
      "Cannot reach the backend server. Make sure the C++ REST API is running on http://localhost:8080."
    );
  }

  const text = await response.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }

  if (!response.ok) {
    const message =
      (data as { error?: string } | null)?.error ??
      `Request failed with status ${response.status}`;
    throw new Error(message);
  }
  return data as T;
}

function post<T>(path: string, body?: unknown): Promise<T> {
  return request<T>(path, {
    method: "POST",
    body: body === undefined ? undefined : JSON.stringify(body),
  });
}

export const api = {
  getState(): Promise<SimState> {
    return request<SimState>("/state");
  },

  setConfig(payload: ConfigPayload): Promise<SimState> {
    return post<SimState>("/config", payload);
  },

  reset(): Promise<SimState> {
    return post<SimState>("/reset");
  },

  createProcess(payload: CreateProcessPayload): Promise<Process> {
    return post<Process>("/processes", payload);
  },

  deleteProcess(pid: number): Promise<SimState> {
    return request<SimState>(`/processes/${pid}`, { method: "DELETE" });
  },

  addSegment(pid: number, segment: SegmentInput): Promise<Process> {
    return post<Process>(`/processes/${pid}/segments`, segment);
  },

  updateSegmentSize(pid: number, segId: number, size: number): Promise<Process> {
    return request<Process>(`/processes/${pid}/segments/${segId}`, {
      method: "PUT",
      body: JSON.stringify({ size }),
    });
  },

  deleteSegment(pid: number, segId: number): Promise<Process> {
    return request<Process>(`/processes/${pid}/segments/${segId}`, {
      method: "DELETE",
    });
  },

  allocate(): Promise<AllocateResult> {
    return post<AllocateResult>("/allocate");
  },

  deallocate(): Promise<SimState> {
    return post<SimState>("/deallocate");
  },

  translate(payload: TranslatePayload): Promise<TranslateResult> {
    return post<TranslateResult>("/translate", payload);
  },

  generateWorkload(payload: GenerateWorkloadPayload): Promise<WorkloadResult> {
    return post<WorkloadResult>("/workloads/generate", payload);
  },

  simulate(payload: SimulatePayload): Promise<SimResult> {
    return post<SimResult>("/simulate", payload);
  },

  compare(payload: ComparePayload): Promise<CompareResult> {
    return post<CompareResult>("/compare", payload);
  },

  getHistory(): Promise<HistoryItem[]> {
    return request<HistoryItem[]>("/history");
  },

  getHistoryItem(id: number): Promise<HistoryDetail> {
    return request<HistoryDetail>(`/history/${id}`);
  },

  saveHistory(
    payload: SaveHistoryPayload
  ): Promise<{ id: number; createdAt: string }> {
    return post<{ id: number; createdAt: string }>("/history", payload);
  },

  deleteHistoryItem(id: number): Promise<{ deleted: boolean }> {
    return request<{ deleted: boolean }>(`/history/${id}`, {
      method: "DELETE",
    });
  },
};

export function errorMessage(error: unknown): string {
  return error instanceof Error ? error.message : String(error);
}
