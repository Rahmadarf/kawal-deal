import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  api,
  type AgentStep,
  type ApprovalRequest,
  type HealthResponse,
} from "@/lib/api";
import { cn } from "@/lib/utils";
import { AnimatedIDR } from "@/components/ui/primitives";
import { ApprovalInboxCard } from "@/components/command-center/ApprovalInboxCard";
import { LiveAgentTraceCard } from "@/components/command-center/LiveAgentTraceCard";
import {
  AGENT_PRESETS,
  AgentCommandBox,
  type AgentPreset,
} from "@/components/command-center/AgentCommandBox";
import {
  QuickStartChecklistCard,
  type QuickStartStep,
} from "@/components/command-center/QuickStartChecklistCard";
import type { NavPage } from "@/components/layout/AppShell";
import type { OnboardingProfile } from "@/pages/OnboardingPage";

interface CommandCenterPageProps {
  health?: HealthResponse;
  userEmail?: string;
  onboardingProfile?: OnboardingProfile | null;
  onEditOnboarding?: () => void;
  prefilledPrompt?: { trigger: string; prompt: string; autoRun?: boolean } | null;
  onClearPrefill?: () => void;
  onNavigate?: (page: NavPage) => void;
  onNavigateNotifications: () => void;
}

export function CommandCenterPage({
  health,
  userEmail,
  onboardingProfile,
  onEditOnboarding,
  prefilledPrompt,
  onClearPrefill,
  onNavigate,
  onNavigateNotifications,
}: CommandCenterPageProps) {
  const queryClient = useQueryClient();
  const [triggerType, setTriggerType] = useState<string>(
    AGENT_PRESETS[0].trigger
  );
  const [prompt, setPrompt] = useState<string>(AGENT_PRESETS[0].prompt);
  const [steps, setSteps] = useState<AgentStep[]>([]);
  const [isStreaming, setIsStreaming] = useState(false);
  const [streamError, setStreamError] = useState<string | null>(null);
  const esRef = useRef<EventSource | null>(null);

  useEffect(() => {
    if (prefilledPrompt) {
      const { trigger, prompt: nextPrompt, autoRun } = prefilledPrompt;
      setTriggerType(trigger);
      setPrompt(nextPrompt);
      onClearPrefill?.();
      if (autoRun && nextPrompt.trim()) {
        runMutation.mutate({ trigger, prompt: nextPrompt.trim() });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [prefilledPrompt]);

  useEffect(() => {
    return () => {
      esRef.current?.close();
    };
  }, []);

  const { data: summary } = useQuery({
    queryKey: ["dashboard-summary"],
    queryFn: api.dashboardSummary,
  });

  const { data: pendingApprovals = [], isLoading: loadingPending } = useQuery({
    queryKey: ["approvals", "pending"],
    queryFn: () => api.listApprovals("pending"),
  });

  const { data: executedApprovals = [], isLoading: loadingExecuted } = useQuery(
    {
      queryKey: ["approvals", "executed"],
      queryFn: () => api.listApprovals("executed"),
    }
  );

  const { data: rejectedApprovals = [], isLoading: loadingRejected } = useQuery(
    {
      queryKey: ["approvals", "rejected"],
      queryFn: () => api.listApprovals("rejected"),
    }
  );

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: api.listProjects,
  });

  const { data: rateCards = [] } = useQuery({
    queryKey: ["rate-cards"],
    queryFn: api.listRateCards,
  });

  const { data: telegramStatus } = useQuery({
    queryKey: ["telegram-integration"],
    queryFn: api.getTelegramIntegration,
    retry: false,
  });

  const invalidateAll = () => {
    queryClient.invalidateQueries({ queryKey: ["approvals"] });
    queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
    queryClient.invalidateQueries({ queryKey: ["invoices"] });
    queryClient.invalidateQueries({ queryKey: ["projects"] });
    queryClient.invalidateQueries({ queryKey: ["notifications"] });
  };

  const runMutation = useMutation({
    mutationFn: (override?: { trigger: string; prompt: string }) =>
      api.startAgentRun(
        override?.trigger ?? triggerType,
        (override?.prompt ?? prompt).trim()
      ),
    onSuccess: (run) => {
      esRef.current?.close();
      setSteps([]);
      setStreamError(null);
      setIsStreaming(true);
      toast.info("Agen AI mulai bekerja", {
        description: "Pantau langkah reasoning secara langsung di Aktivitas agen.",
      });

      esRef.current = api.streamRun(
        run.id,
        (step) => {
          setSteps((prev) => {
            if (prev.some((s) => s.id === step.id)) return prev;
            return [...prev, step];
          });
        },
        () => {
          setIsStreaming(false);
          invalidateAll();
        },
        async () => {
          // Fallback to REST GET /agent/runs/:id if SSE disconnects unexpectedly
          try {
            const fullRun = await api.getAgentRun(run.id);
            if (fullRun.steps && fullRun.steps.length > 0) {
              setSteps(fullRun.steps);
            }
          } catch {
            setStreamError(
              "Koneksi live trace terputus. Coba muat ulang atau jalankan kembali."
            );
          }
        }
      );
    },
  });

  const handleSelectPreset = (preset: AgentPreset) => {
    setTriggerType(preset.trigger);
    setPrompt(preset.prompt);
  };

  const handleApprove = async (
    req: ApprovalRequest,
    editedPayload: Record<string, unknown>,
    decisionNote?: string
  ) => {
    const res = await api.approveRequest(req.id, editedPayload, decisionNote);
    invalidateAll();
    return res.result;
  };

  const handleReject = async (id: string, decisionNote?: string) => {
    await api.rejectRequest(id, decisionNote);
    invalidateAll();
  };

  // Compute 4-step workflow bar state
  const hasApprovalGateStep = steps.some(
    (s) => s.step_type === "approval_gate"
  );
  const currentStepIndex = isStreaming
    ? 2
    : pendingApprovals.length > 0 || hasApprovalGateStep
    ? 3
    : executedApprovals.length > 0 && steps.length > 0
    ? 4
    : 1;

  const showProgressBar =
    isStreaming || pendingApprovals.length > 0 || steps.length > 0;

  const scrollToTourTarget = (tourId: string, focusSelector?: string) => {
    const el = document.querySelector(`[data-tour="${tourId}"]`);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center" });
    }
    if (focusSelector) {
      window.setTimeout(() => {
        const input = document.querySelector<HTMLElement>(focusSelector);
        input?.focus();
      }, 320);
    }
  };

  const quickStartSteps: QuickStartStep[] = [
    {
      id: "rate-card",
      title: "Atur Rate Card Layanan",
      description:
        "Tambahkan minimal 1 tarif jasa supaya AI Agent bisa menghitung penawaran otomatis.",
      completed: rateCards.length > 0,
      actionLabel: "Atur Rate Card",
      onAction: () => onNavigate?.("rate-cards"),
    },
    {
      id: "telegram",
      title: "Hubungkan Bot Telegram",
      description:
        "Pairing akun Telegram agar kamu bisa menyetujui atau menolak aksi AI langsung dari chat.",
      completed: Boolean(telegramStatus?.connected),
      actionLabel: "Hubungkan",
      onAction: () => onNavigate?.("telegram"),
    },
    {
      id: "first-brief",
      title: "Kirim Brief Klien Pertama",
      description:
        "Jalankan AI Agent untuk memecah brief menjadi proyek, termin, dan draf quotation.",
      completed: projects.length > 0,
      actionLabel: "Mulai Brief",
      onAction: () => {
        handleSelectPreset(AGENT_PRESETS[0]);
        scrollToTourTarget("agent-command", "#agent-prompt-input");
      },
    },
    {
      id: "approval-gate",
      title: "Setujui Aksi di Approval Gate",
      description:
        "Tinjau draf Email, WhatsApp, atau Invoice lalu klik Setujui & Kirim.",
      completed: executedApprovals.length > 0,
      actionLabel: "Lihat Approval",
      onAction: () => scrollToTourTarget("approval-inbox"),
    },
    {
      id: "first-paid",
      title: "Terima Pembayaran Lunas Pertama",
      description:
        "Pantau pembayaran klien lewat link Midtrans hingga status invoice berubah Lunas.",
      completed: (summary?.total_paid_idr ?? 0) > 0,
      actionLabel: "Lihat Invoice",
      onAction: () => onNavigate?.("invoices"),
    },
  ];

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917]">
            Command Center
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B645E]">
            {onboardingProfile ? (
              <>
                <span className="font-medium text-[#1C1917]">
                  {onboardingProfile.profession}
                </span>{" "}
                • {onboardingProfile.weeklyClients} • Tarif{" "}
                {onboardingProfile.priceRange}
                {onEditOnboarding && (
                  <>
                    {" "}
                    —{" "}
                    <button
                      type="button"
                      onClick={onEditOnboarding}
                      className="font-medium text-[#1D4ED8] hover:underline"
                    >
                      Ubah profil
                    </button>
                  </>
                )}
              </>
            ) : (
              <>
                Pantau arus kas, jalankan agen AI, dan setujui aksi klien dari
                satu layar.
                {onEditOnboarding && (
                  <>
                    {" "}
                    <button
                      type="button"
                      onClick={onEditOnboarding}
                      className="font-medium text-[#1D4ED8] hover:underline"
                    >
                      Atur profil kerja
                    </button>
                  </>
                )}
              </>
            )}
          </p>
        </div>
      </div>

      {/* Quick Start 5-Step Checklist (auto-hides when 5/5 completed or dismissed) */}
      <QuickStartChecklistCard userEmail={userEmail} steps={quickStartSteps} />

      {/* 4-Column KPI Grid */}
      <section
        data-tour="cashflow-kpi"
        className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4"
      >
        <KpiCard
          index={0}
          label="Total masuk"
          amountIDR={summary?.total_paid_idr ?? 0}
          sub="Invoice berstatus lunas"
        />
        <KpiCard
          index={1}
          label="Menunggu bayar"
          amountIDR={summary?.total_pending_idr ?? 0}
          sub={`${summary?.active_projects ?? 0} proyek aktif`}
        />
        <KpiCard
          index={2}
          label="Jatuh tempo"
          amountIDR={summary?.total_overdue_idr ?? 0}
          sub={
            (summary?.total_overdue_idr ?? 0) > 0
              ? "Perlu tindak lanjut"
              : "Tidak ada keterlambatan"
          }
          tone={(summary?.total_overdue_idr ?? 0) > 0 ? "danger" : "default"}
        />
        <KpiCard
          index={3}
          label="Perlu persetujuan"
          textValue={`${pendingApprovals.length} aksi`}
          sub={
            pendingApprovals.length > 0
              ? "Menunggu kamu"
              : "Tidak ada yang menunggu"
          }
          tone={pendingApprovals.length > 0 ? "warning" : "default"}
        />
      </section>

      {/* Visual Cashflow Health Bar + Collection Rate */}
      <CashflowHealthBar
        paid={summary?.total_paid_idr ?? 0}
        pending={summary?.total_pending_idr ?? 0}
        overdue={summary?.total_overdue_idr ?? 0}
      />

      {/* Contextual 4-Step Workflow Progress Bar (only shown when active/pending) */}
      <AnimatePresence>
        {showProgressBar && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden"
          >
            <WorkflowProgressBar currentStep={currentStepIndex} />
          </motion.div>
        )}
      </AnimatePresence>

      {health && health.database !== "connected" && (
        <div
          role="alert"
          className="rounded-xl border border-[#F3DFAE] bg-[#FFFBEB] px-4 py-3 text-[13px] text-[#B45309]"
        >
          <strong>Database Supabase belum tersambung:</strong> Backend Go sedang
          berjalan dalam mode fallback. Kartu persetujuan (Approval Gate) dan
          data master baru akan tampil setelah koneksi PostgreSQL aktif.
        </div>
      )}

      {/* Main 2-Column Workspace */}
      <section className="grid gap-4 lg:grid-cols-12">
        {/* Left: Approval Gate Inbox */}
        <div data-tour="approval-inbox" className="lg:col-span-7">
          <ApprovalInboxCard
            pendingApprovals={pendingApprovals}
            executedApprovals={executedApprovals}
            rejectedApprovals={rejectedApprovals}
            projects={projects}
            isLoading={loadingPending || loadingExecuted || loadingRejected}
            onApprove={handleApprove}
            onReject={handleReject}
            onNavigateNotifications={onNavigateNotifications}
          />
        </div>

        {/* Right Rail: Command Box (top for immediate discovery) + Live Agent Trace */}
        <div className="space-y-4 lg:col-span-5">
          <AgentCommandBox
            triggerType={triggerType}
            prompt={prompt}
            onSelectPreset={handleSelectPreset}
            onPromptChange={setPrompt}
            onRun={() => runMutation.mutate()}
            isRunning={runMutation.isPending || isStreaming}
            errorMessage={
              runMutation.isError
                ? runMutation.error instanceof Error
                  ? runMutation.error.message
                  : "Gagal menjalankan agen."
                : null
            }
          />
          <LiveAgentTraceCard
            steps={steps}
            isStreaming={isStreaming}
            streamError={streamError}
          />
        </div>
      </section>
    </div>
  );
}

function KpiCard({
  index,
  label,
  amountIDR,
  textValue,
  sub,
  tone = "default",
}: {
  index: number;
  label: string;
  amountIDR?: number;
  textValue?: string;
  sub: string;
  tone?: "default" | "danger" | "warning";
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.28,
        delay: index * 0.04,
        ease: [0.22, 1, 0.36, 1],
      }}
      className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white px-[18px] py-3.5"
    >
      <div className="text-[13px] font-medium text-[#6B645E]">{label}</div>
      <div
        className={cn(
          "font-display mt-1 text-2xl font-semibold leading-tight tracking-[-0.01em] tabular-nums",
          tone === "danger" && "text-[#B91C1C]",
          tone === "warning" && "text-[#B45309]",
          tone === "default" && "text-[#1C1917]"
        )}
      >
        {amountIDR !== undefined ? <AnimatedIDR value={amountIDR} /> : textValue}
      </div>
      <div
        className={cn(
          "mt-1 text-xs",
          tone === "danger" && "text-[#B91C1C]",
          tone === "warning" && "text-[#B45309]",
          tone === "default" && "text-[#6B645E]"
        )}
      >
        {sub}
      </div>
    </motion.div>
  );
}

function CashflowHealthBar({
  paid,
  pending,
  overdue,
}: {
  paid: number;
  pending: number;
  overdue: number;
}) {
  const total = Math.max(0, paid) + Math.max(0, pending) + Math.max(0, overdue);
  const paidPct = total > 0 ? (paid / total) * 100 : 0;
  const pendingPct = total > 0 ? (pending / total) * 100 : 0;
  const overduePct = total > 0 ? (overdue / total) * 100 : 0;
  const collectionRate = Math.round(paidPct);

  return (
    <section className="rounded-xl border border-[#ECE8E4] bg-white px-4 py-3.5 sm:px-5">
      <div className="flex flex-wrap items-baseline justify-between gap-2">
        <div className="flex items-center gap-2">
          <span className="text-[13px] font-semibold text-[#1C1917]">
            Kesehatan Arus Kas
          </span>
          <span className="text-xs text-[#6B645E]">
            {total > 0
              ? `Total portofolio ${new Intl.NumberFormat("id-ID", {
                  style: "currency",
                  currency: "IDR",
                  maximumFractionDigits: 0,
                })
                  .format(total)
                  .replace(/\s+/g, "")}`
              : "Belum ada transaksi invoice"}
          </span>
        </div>

        <div className="text-xs font-medium text-[#6B645E]">
          Tingkat tertagih:{" "}
          <span
            className={cn(
              "font-display text-sm font-bold tabular-nums",
              collectionRate >= 60
                ? "text-[#047857]"
                : collectionRate > 0
                ? "text-[#1D4ED8]"
                : "text-[#6B645E]"
            )}
          >
            {collectionRate}%
          </span>
        </div>
      </div>

      {/* 3-Segment Animated Bar */}
      <div className="mt-2.5 flex h-2.5 w-full overflow-hidden rounded-md bg-[#F5F3F0]">
        {paidPct > 0 && (
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${paidPct}%` }}
            transition={{ duration: 0.55, ease: [0.22, 1, 0.36, 1] }}
            title={`Lunas: ${Math.round(paidPct)}%`}
            className="h-full bg-[#047857]"
          />
        )}
        {pendingPct > 0 && (
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${pendingPct}%` }}
            transition={{
              duration: 0.55,
              delay: 0.06,
              ease: [0.22, 1, 0.36, 1],
            }}
            title={`Menunggu bayar: ${Math.round(pendingPct)}%`}
            className="h-full bg-[#1D4ED8]"
          />
        )}
        {overduePct > 0 && (
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${overduePct}%` }}
            transition={{
              duration: 0.55,
              delay: 0.12,
              ease: [0.22, 1, 0.36, 1],
            }}
            title={`Jatuh tempo: ${Math.round(overduePct)}%`}
            className="h-full bg-[#B91C1C]"
          />
        )}
      </div>

      {/* Compact Legend */}
      <div className="mt-2.5 flex flex-wrap items-center gap-x-5 gap-y-1 text-xs text-[#6B645E]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-xs bg-[#047857]" />
          Lunas{" "}
          <strong className="font-semibold text-[#1C1917] tabular-nums">
            {Math.round(paidPct)}%
          </strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-xs bg-[#1D4ED8]" />
          Menunggu bayar{" "}
          <strong className="font-semibold text-[#1C1917] tabular-nums">
            {Math.round(pendingPct)}%
          </strong>
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-xs bg-[#B91C1C]" />
          Jatuh tempo{" "}
          <strong className="font-semibold text-[#1C1917] tabular-nums">
            {Math.round(overduePct)}%
          </strong>
        </span>
      </div>
    </section>
  );
}

const WORKFLOW_STEPS = [
  { num: 1, label: "Instruksi" },
  { num: 2, label: "Agen bekerja" },
  { num: 3, label: "Persetujuan" },
  { num: 4, label: "Terkirim" },
];

function WorkflowProgressBar({ currentStep }: { currentStep: number }) {
  return (
    <div className="rounded-xl border border-[#ECE8E4] bg-white px-4 py-3 sm:px-[18px]">
      <ol className="grid grid-cols-2 gap-2.5 sm:flex sm:items-center sm:justify-between sm:gap-2">
        {WORKFLOW_STEPS.map((step, idx) => {
          const isDone = step.num < currentStep;
          const isCurrent = step.num === currentStep;
          const isApprovalCurrent = isCurrent && step.num === 3;

          return (
            <li
              key={step.num}
              className="flex items-center gap-2 sm:flex-1 sm:last:flex-none"
            >
              <div className="flex min-w-0 items-center gap-2">
                <span
                  className={cn(
                    "flex h-[22px] w-[22px] shrink-0 items-center justify-center rounded-md text-xs font-semibold tabular-nums",
                    isDone && "bg-[#1D4ED8] text-white",
                    isApprovalCurrent &&
                      "border-[1.5px] border-[#B45309] bg-[#FFFBEB] text-[#B45309]",
                    isCurrent &&
                      !isApprovalCurrent &&
                      "bg-[#1D4ED8] text-white",
                    !isDone &&
                      !isCurrent &&
                      "border border-[#DAD5CF] bg-white text-[#6B645E]"
                  )}
                >
                  {step.num}
                </span>
                <span
                  className={cn(
                    "truncate text-[13px]",
                    isCurrent || isDone
                      ? "font-semibold text-[#1C1917]"
                      : "font-medium text-[#6B645E]"
                  )}
                >
                  {step.label}
                </span>
              </div>

              {idx < WORKFLOW_STEPS.length - 1 && (
                <div
                  className={cn(
                    "mx-2 hidden h-[2px] flex-1 sm:block",
                    step.num < currentStep ? "bg-[#1D4ED8]" : "bg-[#DAD5CF]"
                  )}
                />
              )}
            </li>
          );
        })}
      </ol>
    </div>
  );
}
