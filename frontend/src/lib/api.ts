const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api";

export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  openai_ready: boolean;
  midtrans_ready: boolean;
  resend_ready: boolean;
}

export interface DashboardSummary {
  total_paid_idr: number;
  total_pending_idr: number;
  total_overdue_idr: number;
  pending_approvals: number;
  active_projects: number;
}

export interface AgentStep {
  id: string;
  run_id: string;
  step_number: number;
  step_type: "thought" | "tool_call" | "tool_result" | "approval_gate" | "final";
  tool_name?: string;
  content: string;
  payload?: unknown;
  created_at: string;
}

export interface AgentRun {
  id: string;
  trigger_type: string;
  prompt: string;
  status: string;
  final_answer?: string;
  steps?: AgentStep[];
}

export interface ApprovalRequest {
  id: string;
  run_id: string;
  tool_name: string;
  title: string;
  description: string;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "rejected" | "executed";
  created_at: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new Error(err.error || `Request failed (${res.status})`);
  }
  return res.json();
}

export const api = {
  health: () => request<HealthResponse>("/health"),
  dashboardSummary: () => request<DashboardSummary>("/dashboard/summary"),
  startAgentRun: (triggerType: string, prompt: string) =>
    request<AgentRun>("/agent/runs", {
      method: "POST",
      body: JSON.stringify({ trigger_type: triggerType, prompt }),
    }),
  listApprovals: (status = "pending") =>
    request<ApprovalRequest[]>(`/approvals?status=${status}`),
  approveRequest: (id: string, editedPayload?: unknown, decisionNote?: string) =>
    request<{ status: string; result: unknown }>(`/approvals/${id}/approve`, {
      method: "POST",
      body: JSON.stringify({
        edited_payload: editedPayload,
        decision_note: decisionNote,
      }),
    }),
  rejectRequest: (id: string, decisionNote?: string) =>
    request<{ status: string }>(`/approvals/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ decision_note: decisionNote }),
    }),
  streamRun: (
    runId: string,
    onStep: (step: AgentStep) => void,
    onDone: () => void
  ): EventSource => {
    const es = new EventSource(`${API_BASE}/agent/runs/${runId}/stream`);
    es.addEventListener("step", (e) => {
      const parsed = JSON.parse((e as MessageEvent).data) as AgentStep;
      onStep(parsed);
    });
    es.addEventListener("done", () => {
      es.close();
      onDone();
    });
    es.onerror = () => {
      es.close();
      onDone();
    };
    return es;
  },
};
