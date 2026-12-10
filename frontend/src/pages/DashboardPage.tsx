import { useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  Activity,
  AlertTriangle,
  Bot,
  CheckCircle2,
  Clock,
  FileText,
  Play,
  ShieldCheck,
  Wallet,
  XCircle,
} from "lucide-react";
import { api, type AgentStep, type ApprovalRequest } from "@/lib/api";
import { formatIDR } from "@/lib/utils";

const PRESET_PROMPTS = [
  {
    label: "1. Brief Klien → Quotation",
    trigger: "brief_intake",
    prompt:
      "Klien baru: Andi Wijaya (andi@kopisenja.demo) butuh pembuatan Landing Page + Integrasi Payment Gateway untuk toko kopinya, deadline 2 minggu. Cek rate card saya, pecah jadi 2 milestone (DP 40%, Pelunasan 60%), lalu siapkan quotation untuk dikirim ke email klien.",
  },
  {
    label: "2. Terbitkan Invoice + Payment Link",
    trigger: "issue_invoice",
    prompt:
      "Terbitkan invoice DP 40% sebesar Rp2.000.000 untuk Andi Wijaya (andi@kopisenja.demo) proyek Landing Page Kopi Senja, jatuh tempo 2027-01-15, lengkapi dengan Payment Link Midtrans.",
  },
  {
    label: "3. Cek Invoice Overdue & Follow-Up",
    trigger: "check_overdue",
    prompt:
      "Periksa semua invoice yang mendekati atau melewati jatuh tempo di database, lalu siapkan email pengingat penagihan yang sesuai untuk klien yang terlambat.",
  },
];

export function DashboardPage() {
  const queryClient = useQueryClient();
  const [prompt, setPrompt] = useState(PRESET_PROMPTS[0].prompt);
  const [triggerType, setTriggerType] = useState(PRESET_PROMPTS[0].trigger);
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);

  const { data: health } = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
  });

  const { data: summary } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: api.dashboardSummary,
  });

  const { data: approvals = [] } = useQuery({
    queryKey: ["approvals"],
    queryFn: () => api.listApprovals("pending"),
  });

  const runMutation = useMutation({
    mutationFn: () => api.startAgentRun(triggerType, prompt),
    onSuccess: (run) => {
      setSteps([]);
      setIsStreaming(true);
      api.streamRun(
        run.id,
        (step) => setSteps((prev) => [...prev, step]),
        () => {
          setIsStreaming(false);
          queryClient.invalidateQueries({ queryKey: ["approvals"] });
          queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
        }
      );
    },
  });

  const approveMutation = useMutation({
    mutationFn: (req: ApprovalRequest) => api.approveRequest(req.id),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });

  const rejectMutation = useMutation({
    mutationFn: (id: string) =>
      api.rejectRequest(id, "Dibatalkan oleh freelancer dari Approval Inbox"),
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["approvals"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    },
  });

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {/* Top Bar */}
      <header className="border-b border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl items-center justify-between px-6 py-4">
          <div className="flex items-center gap-3">
            <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-blue-600 text-white">
              <Bot className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-lg font-bold leading-tight">KawalDeal</h1>
              <p className="text-xs text-slate-500">
                Human-in-the-Loop AI Agent untuk Freelancer
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 text-xs">
            <StatusBadge
              label="Backend Go"
              ok={health?.status === "ok"}
            />
            <StatusBadge
              label="Supabase DB"
              ok={health?.database === "connected"}
            />
            <StatusBadge label="OpenAI" ok={Boolean(health?.openai_ready)} />
            <StatusBadge
              label="Midtrans"
              ok={Boolean(health?.midtrans_ready)}
            />
            <StatusBadge label="Resend" ok={Boolean(health?.resend_ready)} />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-6xl space-y-6 px-6 py-6">
        {/* Cashflow Summary Cards */}
        <section className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <SummaryCard
            title="Total Masuk (Paid)"
            value={formatIDR(summary?.total_paid_idr ?? 0)}
            icon={<Wallet className="h-4 w-4 text-emerald-600" />}
          />
          <SummaryCard
            title="Menunggu Bayar"
            value={formatIDR(summary?.total_pending_idr ?? 0)}
            icon={<Clock className="h-4 w-4 text-blue-600" />}
          />
          <SummaryCard
            title="Jatuh Tempo (Overdue)"
            value={formatIDR(summary?.total_overdue_idr ?? 0)}
            icon={<AlertTriangle className="h-4 w-4 text-amber-600" />}
          />
          <SummaryCard
            title="Approval Gate Pending"
            value={`${approvals.length} Aksi`}
            icon={<ShieldCheck className="h-4 w-4 text-indigo-600" />}
          />
        </section>

        {/* Main 2-Column Workspace */}
        <section className="grid gap-6 lg:grid-cols-5">
          {/* Left: Agent Prompt + Live Agent Trace */}
          <div className="space-y-6 lg:col-span-3">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <div className="mb-3 flex items-center justify-between">
                <h2 className="flex items-center gap-2 text-sm font-semibold">
                  <FileText className="h-4 w-4 text-blue-600" />
                  Instruksi Agen AI (Brief / Invoice / Follow-Up)
                </h2>
              </div>

              <div className="mb-3 flex flex-wrap gap-2">
                {PRESET_PROMPTS.map((preset) => (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() => {
                      setPrompt(preset.prompt);
                      setTriggerType(preset.trigger);
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100"
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <textarea
                rows={4}
                value={prompt}
                onChange={(e) => setPrompt(e.target.value)}
                className="w-full rounded-lg border border-slate-300 p-3 text-sm focus:border-blue-500 focus:outline-none"
                placeholder="Tempel brief klien atau ketik perintah untuk agen AI..."
              />

              <div className="mt-3 flex items-center justify-between">
                <span className="text-xs text-slate-500">
                  Aksi eksternal/finansial akan otomatis berhenti di Approval
                  Gate.
                </span>
                <button
                  type="button"
                  disabled={runMutation.isPending || isStreaming}
                  onClick={() => runMutation.mutate()}
                  className="inline-flex items-center gap-2 rounded-lg bg-blue-600 px-4 py-2 text-sm font-medium text-white hover:bg-blue-700 disabled:opacity-50"
                >
                  <Play className="h-4 w-4" />
                  {isStreaming ? "Agen Bekerja..." : "Jalankan Agen"}
                </button>
              </div>
            </div>

            {/* Live Agent Trace */}
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <Activity className="h-4 w-4 text-blue-600" />
                Live Agent Trace (Real-Time SSE)
              </h2>

              {steps.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Belum ada eksekusi. Klik <strong>Jalankan Agen</strong> untuk
                  melihat langkah reasoning, tool calling, dan approval gate
                  secara langsung.
                </p>
              ) : (
                <ol className="space-y-3">
                  {steps.map((step) => (
                    <li
                      key={step.id}
                      className="rounded-lg border border-slate-200 bg-slate-50 p-3 text-xs"
                    >
                      <div className="flex items-center justify-between">
                        <span className="font-semibold uppercase tracking-wide text-blue-700">
                          #{step.step_number} • {step.step_type}
                          {step.tool_name ? ` (${step.tool_name})` : ""}
                        </span>
                      </div>
                      <p className="mt-1 text-slate-700">{step.content}</p>
                      {step.payload !== undefined && (
                        <pre className="mt-2 max-h-40 overflow-auto rounded bg-slate-900 p-2 text-[11px] text-slate-100">
                          {JSON.stringify(step.payload, null, 2)}
                        </pre>
                      )}
                    </li>
                  ))}
                </ol>
              )}
            </div>
          </div>

          {/* Right: Human-in-the-Loop Approval Inbox */}
          <div className="lg:col-span-2">
            <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-xs">
              <h2 className="mb-3 flex items-center gap-2 text-sm font-semibold">
                <ShieldCheck className="h-4 w-4 text-indigo-600" />
                Approval Gate Inbox (Human-in-the-Loop)
              </h2>

              {approvals.length === 0 ? (
                <p className="rounded-lg border border-dashed border-slate-200 p-6 text-center text-xs text-slate-500">
                  Tidak ada aksi agen yang menunggu persetujuan saat ini.
                </p>
              ) : (
                <div className="space-y-4">
                  {approvals.map((req) => (
                    <div
                      key={req.id}
                      className="rounded-lg border border-amber-200 bg-amber-50/60 p-4"
                    >
                      <div className="text-xs font-semibold text-amber-900">
                        {req.title}
                      </div>
                      <p className="mt-1 text-xs text-amber-800">
                        {req.description}
                      </p>
                      <pre className="mt-2 max-h-44 overflow-auto rounded bg-white p-2 text-[11px] text-slate-800 ring-1 ring-amber-200">
                        {JSON.stringify(req.payload, null, 2)}
                      </pre>
                      <div className="mt-3 flex gap-2">
                        <button
                          type="button"
                          disabled={approveMutation.isPending}
                          onClick={() => approveMutation.mutate(req)}
                          className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-emerald-600 px-3 py-2 text-xs font-medium text-white hover:bg-emerald-700 disabled:opacity-50"
                        >
                          <CheckCircle2 className="h-4 w-4" />
                          Approve & Eksekusi
                        </button>
                        <button
                          type="button"
                          disabled={rejectMutation.isPending}
                          onClick={() => rejectMutation.mutate(req.id)}
                          className="inline-flex items-center justify-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-700 hover:bg-slate-100"
                        >
                          <XCircle className="h-4 w-4" />
                          Tolak
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </section>
      </main>
    </div>
  );
}

function SummaryCard({
  title,
  value,
  icon,
}: {
  title: string;
  value: string;
  icon: React.ReactNode;
}) {
  return (
    <div className="rounded-xl border border-slate-200 bg-white p-4 shadow-xs">
      <div className="flex items-center justify-between text-xs text-slate-500">
        <span>{title}</span>
        {icon}
      </div>
      <div className="mt-2 text-xl font-bold text-slate-900">{value}</div>
    </div>
  );
}

function StatusBadge({ label, ok }: { label: string; ok: boolean }) {
  return (
    <span
      className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 font-medium ${
        ok
          ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
          : "bg-slate-100 text-slate-500 ring-1 ring-slate-200"
      }`}
    >
      <span
        className={`h-1.5 w-1.5 rounded-full ${
          ok ? "bg-emerald-500" : "bg-slate-400"
        }`}
      />
      {label}
    </span>
  );
}
