const API_BASE =
  import.meta.env.VITE_API_BASE_URL || "http://localhost:8080/api";

export class ApiError extends Error {
  status: number;

  constructor(message: string, status: number) {
    super(message);
    this.name = "ApiError";
    this.status = status;
  }
}

export interface HealthResponse {
  status: string;
  service: string;
  database: string;
  openai_ready: boolean;
  midtrans_ready: boolean;
  resend_ready: boolean;
  whatsapp_ready?: boolean;
  telegram_ready?: boolean;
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
  created_at?: string;
}

export interface ApprovalExecutionResult {
  invoice_number?: string;
  quotation_number?: string;
  payment_url?: string;
  pdf_url?: string;
  email_id?: string;
  whatsapp_id?: string;
  whatsapp_status?: string;
  [key: string]: unknown;
}

export interface ApprovalRequest {
  id: string;
  run_id: string;
  tool_name: string;
  title: string;
  description: string;
  payload: Record<string, unknown>;
  status: "pending" | "approved" | "rejected" | "executed";
  decision_note?: string;
  result?: ApprovalExecutionResult;
  created_at: string;
  decided_at?: string | null;
}

export interface RateCard {
  id: string;
  user_id: string;
  service_name: string;
  unit: string;
  rate_idr: number;
  description: string;
  created_at: string;
}

export interface CreateRateCardInput {
  service_name: string;
  unit: string;
  rate_idr: number;
  description: string;
}

export interface Milestone {
  id: string;
  project_id: string;
  name: string;
  percentage: number;
  amount_idr: number;
  due_date?: string | null;
  status: "pending" | "invoiced" | "paid" | string;
}

export interface ProjectWithDetails {
  id: string;
  user_id: string;
  client_id: string;
  title: string;
  brief_summary: string;
  total_amount: number;
  status: "draft" | "quoted" | "active" | "completed" | string;
  created_at: string;
  client_name: string;
  client_email: string;
  milestones: Milestone[];
}

export interface Invoice {
  id: string;
  user_id: string;
  client_id: string;
  client_name?: string;
  client_email?: string;
  client_phone?: string;
  milestone_id?: string | null;
  invoice_number: string;
  amount_idr: number;
  status: "paid" | "unpaid" | "overdue" | string;
  due_date: string;
  pdf_url?: string;
  midtrans_order_id?: string;
  payment_url?: string;
  paid_at?: string | null;
  created_at: string;
}

export interface NotificationLog {
  id: string;
  user_id: string;
  client_id?: string | null;
  client_name?: string;
  invoice_id?: string | null;
  approval_request_id?: string | null;
  channel: "email" | "whatsapp" | string;
  recipient: string;
  subject?: string;
  message_body: string;
  status: "sent" | "failed" | string;
  provider_ref?: string;
  error_message?: string;
  created_at: string;
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    headers: { "Content-Type": "application/json", ...init?.headers },
    ...init,
  });
  if (!res.ok) {
    const err = await res.json().catch(() => ({ error: res.statusText }));
    throw new ApiError(
      err.error || `Permintaan gagal (${res.status})`,
      res.status
    );
  }
  return res.json();
}

export const api = {
  health: () => request<HealthResponse>("/health"),
  dashboardSummary: () => request<DashboardSummary>("/dashboard/summary"),

  // Agent Runs & Live Trace
  startAgentRun: (triggerType: string, prompt: string) =>
    request<AgentRun>("/agent/runs", {
      method: "POST",
      body: JSON.stringify({ trigger_type: triggerType, prompt }),
    }),
  getAgentRun: (runId: string) => request<AgentRun>(`/agent/runs/${runId}`),
  streamRun: (
    runId: string,
    onStep: (step: AgentStep) => void,
    onDone: () => void,
    onError?: () => void
  ): EventSource => {
    const es = new EventSource(`${API_BASE}/agent/runs/${runId}/stream`);
    let finished = false;

    es.addEventListener("step", (e) => {
      try {
        const parsed = JSON.parse((e as MessageEvent).data) as AgentStep;
        onStep(parsed);
      } catch {
        // ignore malformed SSE chunks
      }
    });
    es.addEventListener("done", () => {
      finished = true;
      es.close();
      onDone();
    });
    es.onerror = () => {
      es.close();
      if (!finished) {
        onError?.();
        onDone();
      }
    };
    return es;
  },

  // Approvals
  listApprovals: (status: "pending" | "executed" | "rejected" = "pending") =>
    request<ApprovalRequest[]>(`/approvals?status=${status}`),
  approveRequest: (
    id: string,
    editedPayload?: Record<string, unknown>,
    decisionNote?: string
  ) =>
    request<{ status: string; result: ApprovalExecutionResult }>(
      `/approvals/${id}/approve`,
      {
        method: "POST",
        body: JSON.stringify({
          edited_payload: editedPayload,
          decision_note: decisionNote,
        }),
      }
    ),
  rejectRequest: (id: string, decisionNote?: string) =>
    request<{ status: string }>(`/approvals/${id}/reject`, {
      method: "POST",
      body: JSON.stringify({ decision_note: decisionNote }),
    }),

  // Master Data
  listRateCards: () => request<RateCard[]>("/rate-cards"),
  createRateCard: (input: CreateRateCardInput) =>
    request<RateCard>("/rate-cards", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  deleteRateCard: (id: string) =>
    request<{ status: string }>(`/rate-cards/${id}`, {
      method: "DELETE",
    }),
  listProjects: () => request<ProjectWithDetails[]>("/projects"),
  listInvoices: (status?: string) =>
    request<Invoice[]>(
      status && status !== "all" ? `/invoices?status=${status}` : "/invoices"
    ),
  listNotifications: (channel?: string) =>
    request<NotificationLog[]>(
      channel && channel !== "all"
        ? `/notifications?channel=${channel}`
        : "/notifications"
    ),
};
