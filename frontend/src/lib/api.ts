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
  paid_amount_idr?: number;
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

export interface ScheduledBilling {
  id: string;
  client_name: string;
  client_email: string;
  client_phone: string;
  order_item: string;
  quantity: number;
  unit_price_idr: number;
  total_idr: number;
  billing_date: string; // YYYY-MM-DD
  due_date: string; // YYYY-MM-DD
  auto_wa_on_paid: boolean;
  pre_approved: boolean;
  notes?: string;
  status: "scheduled" | "sent" | "paid" | "cancelled" | string;
  created_at: string;
}

export interface CreateScheduledBillingInput {
  client_name: string;
  client_email: string;
  client_phone: string;
  order_item: string;
  quantity: number;
  unit_price_idr: number;
  total_idr: number;
  billing_date: string;
  due_date: string;
  auto_wa_on_paid: boolean;
  pre_approved: boolean;
  notes?: string;
}

export interface ScheduledBillingsResult {
  items: ScheduledBilling[];
  mode: "live" | "local_preview";
}

export interface TelegramConnectionInfo {
  chat_id: number;
  username?: string;
  first_name?: string;
  connected_at: string;
}

export interface TelegramActiveCode {
  code: string;
  deep_link: string;
  expires_at: string;
  bot_username?: string;
}

export interface TelegramIntegrationStatus {
  bot_configured: boolean;
  bot_username?: string;
  connected: boolean;
  connection: TelegramConnectionInfo | null;
  active_code: TelegramActiveCode | null;
}

export interface TelegramPairCodeResponse {
  code: string;
  deep_link: string;
  expires_at: string;
  bot_username: string;
}

const LOCAL_SCHEDULES_KEY = "kawaldeal_scheduled_billings_v1";

function readLocalSchedules(): ScheduledBilling[] {
  try {
    const raw = localStorage.getItem(LOCAL_SCHEDULES_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as ScheduledBilling[]) : [];
  } catch {
    return [];
  }
}

function writeLocalSchedules(items: ScheduledBilling[]): void {
  try {
    localStorage.setItem(LOCAL_SCHEDULES_KEY, JSON.stringify(items));
  } catch {
    // ignore storage quota errors
  }
}

const AUTH_TOKEN_KEY = "kawaldeal_auth_token_v1";

export function getAuthToken(): string | null {
  try {
    return localStorage.getItem(AUTH_TOKEN_KEY);
  } catch {
    return null;
  }
}

export function setAuthToken(token: string): void {
  try {
    if (token) {
      localStorage.setItem(AUTH_TOKEN_KEY, token);
    }
  } catch {
    // ignore storage errors
  }
}

export function clearAuthToken(): void {
  try {
    localStorage.removeItem(AUTH_TOKEN_KEY);
  } catch {
    // ignore storage errors
  }
}

async function request<T>(path: string, init?: RequestInit): Promise<T> {
  const token = getAuthToken();
  const authHeader: Record<string, string> = token
    ? { Authorization: `Bearer ${token}` }
    : {};

  const res = await fetch(`${API_BASE}${path}`, {
    headers: {
      "Content-Type": "application/json",
      ...authHeader,
      ...init?.headers,
    },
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

export interface AuthUserDTO {
  id: string;
  name: string;
  email: string;
  business_name: string;
}

export interface AuthResponse {
  token: string;
  user: AuthUserDTO;
  demo_mode: boolean;
}

export interface AuthProvidersResponse {
  google_enabled: boolean;
  google_client_id: string;
  github_enabled: boolean;
  github_client_id: string;
}

export interface OAuthAuthResponse {
  token: string;
  user: AuthUserDTO;
  is_new_account: boolean;
  provider: "google" | "github" | string;
}

export interface MeResponse {
  user: AuthUserDTO;
  demo_mode: boolean;
}

export interface RegisterInput {
  name: string;
  business_name: string;
  email: string;
  password: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export const api = {
  health: () => request<HealthResponse>("/health"),
  register: (input: RegisterInput) =>
    request<AuthResponse>("/auth/register", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  login: (input: LoginInput) =>
    request<AuthResponse>("/auth/login", {
      method: "POST",
      body: JSON.stringify(input),
    }),
  getMe: () => request<MeResponse>("/auth/me"),
  getAuthProviders: () => request<AuthProvidersResponse>("/auth/providers"),
  loginWithGoogle: (accessToken: string) =>
    request<OAuthAuthResponse>("/auth/google", {
      method: "POST",
      body: JSON.stringify({ access_token: accessToken }),
    }),
  loginWithGitHub: (code: string, redirectUri: string) =>
    request<OAuthAuthResponse>("/auth/github", {
      method: "POST",
      body: JSON.stringify({ code, redirect_uri: redirectUri }),
    }),
  demoLogin: () =>
    request<AuthResponse>("/auth/demo-login", {
      method: "POST",
    }),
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
    const token = getAuthToken();
    const qs = token ? `?token=${encodeURIComponent(token)}` : "";
    const es = new EventSource(`${API_BASE}/agent/runs/${runId}/stream${qs}`);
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

  // Scheduled Billings (Contract-first: auto-falls back to local preview until backend endpoint is deployed)
  listScheduledBillings: async (): Promise<ScheduledBillingsResult> => {
    try {
      const items = await request<ScheduledBilling[]>("/scheduled-billings");
      return { items, mode: "live" };
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        return { items: readLocalSchedules(), mode: "local_preview" };
      }
      throw err;
    }
  },
  createScheduledBilling: async (
    input: CreateScheduledBillingInput
  ): Promise<{ item: ScheduledBilling; mode: "live" | "local_preview" }> => {
    try {
      const item = await request<ScheduledBilling>("/scheduled-billings", {
        method: "POST",
        body: JSON.stringify(input),
      });
      return { item, mode: "live" };
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        const localItem: ScheduledBilling = {
          ...input,
          id: `local-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
          status: "scheduled",
          created_at: new Date().toISOString(),
        };
        const current = readLocalSchedules();
        writeLocalSchedules([localItem, ...current]);
        return { item: localItem, mode: "local_preview" };
      }
      throw err;
    }
  },
  updateScheduledBillingStatus: async (
    id: string,
    status: "scheduled" | "cancelled"
  ): Promise<{ mode: "live" | "local_preview" }> => {
    try {
      await request<{ status: string }>(`/scheduled-billings/${id}/status`, {
        method: "PATCH",
        body: JSON.stringify({ status }),
      });
      return { mode: "live" };
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        const updated = readLocalSchedules().map((item) =>
          item.id === id ? { ...item, status } : item
        );
        writeLocalSchedules(updated);
        return { mode: "local_preview" };
      }
      throw err;
    }
  },
  deleteScheduledBilling: async (
    id: string
  ): Promise<{ mode: "live" | "local_preview" }> => {
    try {
      await request<{ status: string }>(`/scheduled-billings/${id}`, {
        method: "DELETE",
      });
      return { mode: "live" };
    } catch (err) {
      if (err instanceof ApiError && err.status === 404) {
        const remaining = readLocalSchedules().filter((item) => item.id !== id);
        writeLocalSchedules(remaining);
        return { mode: "local_preview" };
      }
      throw err;
    }
  },

  // Telegram Dynamic Account Pairing (Section 1.5)
  getTelegramIntegration: () =>
    request<TelegramIntegrationStatus>("/integrations/telegram"),
  createTelegramPairCode: () =>
    request<TelegramPairCodeResponse>("/integrations/telegram/pair-code", {
      method: "POST",
    }),
  testTelegramIntegration: () =>
    request<{ status?: string; message?: string }>(
      "/integrations/telegram/test",
      {
        method: "POST",
      }
    ),
  disconnectTelegramIntegration: () =>
    request<{ status?: string }>("/integrations/telegram", {
      method: "DELETE",
    }),
};
