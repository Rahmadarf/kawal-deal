import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  CheckCheck,
  CheckCircle2,
  Eye,
  ExternalLink,
  FileText,
  Mail,
  MessageSquare,
  Pencil,
  Sparkles,
  XCircle,
} from "lucide-react";
import {
  ApiError,
  type ApprovalExecutionResult,
  type ApprovalRequest,
  type ProjectWithDetails,
} from "@/lib/api";
import {
  cn,
  formatDateTimeWIB,
  formatIDR,
} from "@/lib/utils";
import {
  getEmailTemplates,
  getWhatsAppTemplates,
} from "@/lib/messageTemplates";
import {
  AnimatedIDR,
  Button,
  CardSkeleton,
  CurrencyInput,
  EmptyState,
  SegmentedTabs,
  StatusChip,
} from "@/components/ui/primitives";

type ApprovalFilter = "pending" | "executed" | "rejected";

interface QuotationItem {
  name: string;
  percentage?: number;
  amount_idr: number;
}

interface ApprovalInboxCardProps {
  pendingApprovals: ApprovalRequest[];
  executedApprovals: ApprovalRequest[];
  rejectedApprovals: ApprovalRequest[];
  projects?: ProjectWithDetails[];
  isLoading: boolean;
  onApprove: (
    req: ApprovalRequest,
    editedPayload: Record<string, unknown>,
    decisionNote?: string
  ) => Promise<ApprovalExecutionResult>;
  onReject: (id: string, decisionNote?: string) => Promise<void>;
  onNavigateNotifications: () => void;
}

export function ApprovalInboxCard({
  pendingApprovals,
  executedApprovals,
  rejectedApprovals,
  projects = [],
  isLoading,
  onApprove,
  onReject,
  onNavigateNotifications,
}: ApprovalInboxCardProps) {
  const [tab, setTab] = useState<ApprovalFilter>("pending");
  const [lastExecuted, setLastExecuted] = useState<{
    req: ApprovalRequest;
    payload: Record<string, unknown>;
    result: ApprovalExecutionResult;
  } | null>(null);

  const list =
    tab === "pending"
      ? pendingApprovals
      : tab === "executed"
      ? executedApprovals
      : rejectedApprovals;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            {
              value: "pending",
              label: "Menunggu",
              count: pendingApprovals.length,
            },
            {
              value: "executed",
              label: "Terkirim",
              count: executedApprovals.length,
            },
            {
              value: "rejected",
              label: "Ditolak",
              count: rejectedApprovals.length,
            },
          ]}
        />
      </div>

      {/* Just-executed success highlight */}
      {tab === "pending" && lastExecuted && (
        <div className="rounded-xl border border-[#BFE8D6] bg-white p-5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <div className="flex items-center gap-2">
                <CheckCircle2 className="h-5 w-5 text-[#047857]" />
                <h3 className="text-lg font-semibold text-[#1C1917]">
                  Aksi disetujui dan terkirim
                </h3>
              </div>
              <p className="mt-1 text-[13px] text-[#6B645E]">
                {lastExecuted.req.title}. Semua pengiriman tercatat di{" "}
                <button
                  type="button"
                  onClick={onNavigateNotifications}
                  className="font-semibold text-[#1D4ED8] hover:underline"
                >
                  Log Notifikasi
                </button>
                .
              </p>
            </div>
            <StatusChip tone="success" bordered>
              Terkirim
            </StatusChip>
          </div>

          <ExecutionResultRows
            result={lastExecuted.result}
            payload={lastExecuted.payload}
          />

          <div className="mt-4 flex justify-end">
            <Button
              size="sm"
              variant="secondary"
              onClick={() => setLastExecuted(null)}
            >
              Tutup ringkasan
            </Button>
          </div>
        </div>
      )}

      {isLoading ? (
        <CardSkeleton count={1} />
      ) : list.length === 0 ? (
        <EmptyState
          title={
            tab === "pending"
              ? "Tidak ada aksi yang menunggu persetujuan"
              : tab === "executed"
              ? "Belum ada aksi yang dieksekusi"
              : "Belum ada aksi yang ditolak"
          }
          description={
            tab === "pending"
              ? "Jalankan salah satu tugas di panel kanan. Setiap pengiriman email, WhatsApp, atau pembuatan invoice akan berhenti di sini terlebih dahulu."
              : undefined
          }
        />
      ) : (
        <div className="space-y-4">
          {list.map((req) =>
            req.status === "pending" ? (
              <PendingApprovalEditor
                key={req.id}
                req={req}
                projects={projects}
                onApprove={async (editedPayload, note) => {
                  const res = await onApprove(req, editedPayload, note);
                  setLastExecuted({ req, payload: editedPayload, result: res });
                }}
                onReject={onReject}
              />
            ) : (
              <CompletedApprovalCard key={req.id} req={req} />
            )
          )}
        </div>
      )}
    </div>
  );
}

function PendingApprovalEditor({
  req,
  projects,
  onApprove,
  onReject,
}: {
  req: ApprovalRequest;
  projects: ProjectWithDetails[];
  onApprove: (
    editedPayload: Record<string, unknown>,
    decisionNote?: string
  ) => Promise<void>;
  onReject: (id: string, decisionNote?: string) => Promise<void>;
}) {
  const [draft, setDraft] = useState<Record<string, unknown>>(
    () => ({ ...(req.payload || {}) })
  );
  const [channelTab, setChannelTab] = useState<"email" | "whatsapp">("email");
  const [editorMode, setEditorMode] = useState<"edit" | "preview">("edit");
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [isRejecting, setIsRejecting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    setDraft({ ...(req.payload || {}) });
    setErrorMsg(null);
  }, [req.id, req.payload]);

  const items: QuotationItem[] = Array.isArray(draft.items)
    ? (draft.items as QuotationItem[])
    : [];

  const originalTotal =
    typeof req.payload?.total_idr === "number"
      ? req.payload.total_idr
      : typeof req.payload?.amount_idr === "number"
      ? req.payload.amount_idr
      : 0;

  const currentTotal =
    items.length > 0
      ? items.reduce((sum, item) => sum + (Number(item.amount_idr) || 0), 0)
      : typeof draft.total_idr === "number"
      ? draft.total_idr
      : typeof draft.amount_idr === "number"
      ? draft.amount_idr
      : 0;

  const delta = currentTotal - originalTotal;

  const updateField = (key: string, value: unknown) => {
    setDraft((prev) => ({ ...prev, [key]: value }));
  };

  const updateItemAmount = (index: number, nextAmount: number) => {
    const nextItems = items.map((item, idx) =>
      idx === index ? { ...item, amount_idr: nextAmount } : item
    );
    const nextTotal = nextItems.reduce(
      (sum, item) => sum + (Number(item.amount_idr) || 0),
      0
    );
    const normalized = nextItems.map((item) => ({
      ...item,
      percentage:
        nextTotal > 0 ? Math.round((item.amount_idr / nextTotal) * 100) : 0,
    }));
    setDraft((prev) => ({
      ...prev,
      items: normalized,
      total_idr: nextTotal,
    }));
  };

  const handleApprove = async () => {
    if (isSubmitting || isRejecting) return;
    setIsSubmitting(true);
    setErrorMsg(null);
    try {
      await onApprove(draft);
      toast.success("Aksi disetujui dan terkirim!", {
        description: `${req.title} berhasil dieksekusi.`,
      });
    } catch (err) {
      if (err instanceof ApiError && err.status === 409) {
        const msg =
          "Permintaan ini sudah diproses sebelumnya (409 Conflict). Tidak ada pengiriman ganda.";
        setErrorMsg(msg);
        toast.warning("Aksi sudah diproses sebelumnya", {
          description: "Tidak ada pengiriman ganda yang dilakukan.",
        });
      } else {
        const msg =
          err instanceof Error
            ? err.message
            : "Gagal mengeksekusi aksi. Coba lagi.";
        setErrorMsg(msg);
        toast.error("Gagal mengeksekusi aksi", { description: msg });
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReject = async () => {
    if (isSubmitting || isRejecting) return;
    setIsRejecting(true);
    setErrorMsg(null);
    try {
      await onReject(req.id, "Ditolak oleh freelancer dari Approval Inbox");
      toast.info("Aksi agen ditolak", {
        description: "Tidak ada email, WhatsApp, atau PDF yang dikirim.",
      });
    } catch (err) {
      const msg =
        err instanceof Error ? err.message : "Gagal menolak permintaan.";
      setErrorMsg(msg);
      toast.error("Gagal menolak aksi", { description: msg });
    } finally {
      setIsRejecting(false);
    }
  };

  const clientName = String(draft.client_name ?? "");
  const projectTitle = String(draft.project_title ?? "");

  const handleSelectExistingProject = (projectId: string) => {
    const selected = projects.find((p) => p.id === projectId);
    if (!selected) return;
    setDraft((prev) => ({
      ...prev,
      client_name: selected.client_name,
      project_title: selected.title,
      ...(selected.client_email ? { client_email: selected.client_email } : {}),
    }));
    toast.success(`Klien diganti ke ${selected.client_name}`, {
      description: `Proyek "${selected.title}" & email tujuan ikut diperbarui.`,
    });
  };
  const clientEmail = String(draft.client_email ?? "");
  const clientPhone = String(draft.client_phone ?? "");
  const emailSubject = String(draft.email_subject ?? "");
  const emailBody = String(draft.email_body ?? "");
  const whatsappMessage = String(draft.whatsapp_message ?? "");
  const dueDate = String(draft.due_date ?? "");
  const tone = String(draft.tone ?? "");
  const invoiceNumber = String(draft.invoice_number ?? "");
  const paymentUrl = String(draft.payment_url ?? "");

  const templateCtx = {
    toolName: req.tool_name,
    clientName,
    projectTitle,
    totalIDR: currentTotal,
    dueDate,
    invoiceNumber,
    paymentUrl,
    items,
  };
  const emailTemplates = getEmailTemplates(templateCtx);
  const waTemplates = getWhatsAppTemplates(templateCtx);

  return (
    <motion.article
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="kd-approval-shadow rounded-xl border border-[#F3DFAE] bg-white p-5 sm:p-6"
    >
      {/* Header */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <h2 className="text-base font-semibold text-[#1C1917]">
            Perlu persetujuan kamu
          </h2>
          <p className="mt-0.5 text-[13px] text-[#6B645E]">
            Belum ada yang dikirim. Periksa dan ubah bila perlu, lalu setujui.
          </p>
        </div>
        <StatusChip tone="warning" bordered>
          Menunggu kamu
        </StatusChip>
      </div>

      {/* Tool Action Summary */}
      <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-[#6B645E]">
        <span className="font-semibold text-[#1C1917]">{req.title}</span>
        <span>•</span>
        <span className="font-mono-code rounded bg-[#F5F3F0] px-1.5 py-0.5 text-[11px] text-[#1C1917]">
          {req.tool_name}
        </span>
      </div>

      {/* Client & Editable Amount Strip (2 clean aligned rows — zero overlap at any width) */}
      <div className="mt-4 rounded-lg bg-[#F5F3F0] p-3.5">
        {/* Row 1: Client + Project */}
        <div className="grid items-end gap-3 sm:grid-cols-2">
          <div className="min-w-0">
            <div className="mb-1 flex min-h-[24px] items-center justify-between gap-2">
              <label className="text-xs font-medium text-[#6B645E]">Klien</label>
              {projects.length > 0 && (
                <select
                  aria-label="Pilih klien dari daftar proyek"
                  defaultValue=""
                  onChange={(e) => {
                    if (e.target.value) {
                      handleSelectExistingProject(e.target.value);
                      e.target.value = "";
                    }
                  }}
                  className="max-w-[155px] cursor-pointer truncate rounded border border-[#E5E0DA] bg-white px-2 py-0.5 text-[11px] font-medium text-[#1D4ED8] focus:border-[#1D4ED8] focus:outline-none"
                >
                  <option value="">Pilih klien...</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.client_name} — {p.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <input
              type="text"
              value={clientName}
              onChange={(e) => updateField("client_name", e.target.value)}
              placeholder="Nama klien"
              className="kd-input h-9 w-full bg-white px-2.5 text-sm font-semibold text-[#1C1917]"
            />
          </div>

          <div className="min-w-0">
            <label className="mb-1 flex min-h-[24px] items-center text-xs font-medium text-[#6B645E]">
              Nama proyek
            </label>
            <input
              type="text"
              value={projectTitle}
              onChange={(e) => updateField("project_title", e.target.value)}
              placeholder="Nama proyek (opsional)"
              className="kd-input h-9 w-full bg-white px-2.5 text-sm text-[#1C1917]"
            />
          </div>
        </div>

        {/* Row 2: Editable Amounts / Metadata + Total */}
        <div className="mt-3 grid items-end gap-3 border-t border-[#E5E0DA]/80 pt-3 sm:grid-cols-3">
          {/* Quotation Split Items */}
          {items.length > 0 &&
            items.slice(0, 2).map((item, idx) => (
              <div key={`${item.name}-${idx}`} className="min-w-0">
                <label className="mb-1 block truncate text-xs font-medium text-[#6B645E]">
                  {item.name}
                  {item.percentage !== undefined ? ` (${item.percentage}%)` : ""}
                </label>
                <CurrencyInput
                  value={Number(item.amount_idr) || 0}
                  onChange={(val) => updateItemAmount(idx, val)}
                  ariaLabel={item.name}
                  className="h-9"
                />
              </div>
            ))}

          {/* Invoice Single Amount + Due Date */}
          {items.length === 0 &&
            (draft.amount_idr !== undefined || draft.total_idr !== undefined) && (
              <>
                <div className="min-w-0">
                  <label className="mb-1 block truncate text-xs font-medium text-[#6B645E]">
                    Nominal tagihan
                  </label>
                  <CurrencyInput
                    value={currentTotal}
                    onChange={(val) => {
                      if (draft.amount_idr !== undefined) {
                        updateField("amount_idr", val);
                      } else {
                        updateField("total_idr", val);
                      }
                    }}
                    ariaLabel="Nominal tagihan"
                    className="h-9"
                  />
                </div>
                {dueDate && (
                  <div className="min-w-0">
                    <label className="mb-1 block truncate text-xs font-medium text-[#6B645E]">
                      Jatuh tempo
                    </label>
                    <input
                      type="date"
                      value={dueDate.slice(0, 10)}
                      onChange={(e) => updateField("due_date", e.target.value)}
                      className="kd-input h-9 w-full bg-white px-2.5 text-sm font-medium"
                    />
                  </div>
                )}
              </>
            )}

          {/* Overdue Follow-Up Metadata */}
          {req.tool_name === "send_overdue_followup" && (
            <>
              <div className="min-w-0">
                <div className="mb-1 text-xs font-medium text-[#6B645E]">
                  No. Invoice
                </div>
                <div className="font-mono-code flex h-9 items-center truncate rounded-lg border border-[#E5E0DA] bg-white px-2.5 text-sm font-semibold text-[#1C1917]">
                  {invoiceNumber || "—"}
                </div>
              </div>
              <div className="min-w-0">
                <label className="mb-1 block truncate text-xs font-medium text-[#6B645E]">
                  Nada pengingat
                </label>
                <select
                  value={tone || "professional"}
                  onChange={(e) => updateField("tone", e.target.value)}
                  className="kd-input h-9 w-full bg-white px-2 text-sm font-medium"
                >
                  <option value="friendly">Friendly (Lembut)</option>
                  <option value="professional">Professional (Sopan)</option>
                  <option value="firm">Firm (Tegas)</option>
                </select>
              </div>
            </>
          )}

          {/* Total Column */}
          {currentTotal > 0 && (
            <div className="min-w-0 sm:text-right">
              <div className="text-xs font-medium text-[#6B645E]">Total</div>
              <div className="font-display mt-0.5 truncate text-xl font-semibold leading-tight text-[#1C1917] tabular-nums">
                <AnimatedIDR value={currentTotal} />
              </div>
              <div
                className={cn(
                  "mt-0.5 truncate text-xs",
                  delta === 0 ? "text-[#6B645E]" : "font-medium text-[#B45309]"
                )}
              >
                {delta === 0
                  ? "Sesuai rate card"
                  : `${delta > 0 ? "+" : "-"}${formatIDR(Math.abs(delta))} dari draf awal`}
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Channel Tabs (Email + PDF | WhatsApp) + Edit/Preview Toggle */}
      <div className="mt-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <SegmentedTabs
            value={channelTab}
            onChange={setChannelTab}
            options={[
              { value: "email", label: "Email + PDF" },
              { value: "whatsapp", label: "WhatsApp" },
            ]}
          />

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => {
                const emailTpl = emailTemplates[0];
                const waTpl = waTemplates[0];
                if (emailTpl?.subject) updateField("email_subject", emailTpl.subject);
                if (emailTpl?.body) updateField("email_body", emailTpl.body);
                if (waTpl?.body) updateField("whatsapp_message", waTpl.body);
                toast.success("Template Formal diterapkan ke Email & WhatsApp");
              }}
              className="inline-flex items-center gap-1 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
            >
              <Sparkles className="h-3.5 w-3.5" />
              Rapikan Email &amp; WA
            </button>

            <div className="inline-flex items-center rounded-lg border border-[#ECE8E4] bg-[#F5F3F0] p-0.5 text-xs">
              <button
                type="button"
                onClick={() => setEditorMode("edit")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors",
                  editorMode === "edit"
                    ? "bg-white font-semibold text-[#1C1917] shadow-2xs"
                    : "text-[#6B645E] hover:text-[#1C1917]"
                )}
              >
                <Pencil className="h-3 w-3" />
                Edit
              </button>
              <button
                type="button"
                onClick={() => setEditorMode("preview")}
                className={cn(
                  "inline-flex items-center gap-1 rounded-md px-2.5 py-1 font-medium transition-colors",
                  editorMode === "preview"
                    ? "bg-white font-semibold text-[#1D4ED8] shadow-2xs"
                    : "text-[#6B645E] hover:text-[#1C1917]"
                )}
              >
                <Eye className="h-3 w-3" />
                Pratinjau
              </button>
            </div>
          </div>
        </div>

        <AnimatePresence mode="wait">
          {channelTab === "email" ? (
            <motion.div
              key={`email-${editorMode}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="mt-3 space-y-3"
            >
              {/* Quick Professional Templates */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6B645E]">
                  <Sparkles className="h-3 w-3 text-[#1D4ED8]" />
                  Template:
                </span>
                {emailTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      if (tpl.subject) updateField("email_subject", tpl.subject);
                      updateField("email_body", tpl.body);
                      toast.success(`Template "${tpl.label}" diterapkan`);
                    }}
                    className="rounded-md border border-[#ECE8E4] bg-white px-2.5 py-1 text-xs font-medium text-[#1D4ED8] transition-colors hover:border-[#BFDBFE] hover:bg-[#EFF6FF]"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              {editorMode === "edit" ? (
                <>
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                        Kepada
                      </label>
                      <input
                        type="email"
                        value={clientEmail}
                        onChange={(e) =>
                          updateField("client_email", e.target.value)
                        }
                        className="kd-input h-9 w-full px-3 text-sm"
                        placeholder="klien@perusahaan.demo"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                        Subjek
                      </label>
                      <input
                        type="text"
                        value={emailSubject}
                        onChange={(e) =>
                          updateField("email_subject", e.target.value)
                        }
                        className="kd-input h-9 w-full px-3 text-sm"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                      Isi email
                    </label>
                    <textarea
                      rows={8}
                      value={emailBody}
                      onChange={(e) => updateField("email_body", e.target.value)}
                      className="kd-input w-full p-3 text-sm leading-relaxed"
                    />
                  </div>
                </>
              ) : (
                <div className="overflow-hidden rounded-xl border border-[#ECE8E4] bg-white">
                  <div className="border-b border-[#ECE8E4] bg-[#F5F3F0]/70 px-4 py-3 text-xs">
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-[#1C1917]">
                        KawalDeal Studio
                      </span>
                      <span className="text-[#6B645E]">Pratinjau Email</span>
                    </div>
                    <div className="mt-1 text-[#6B645E]">
                      Kepada:{" "}
                      <span className="font-medium text-[#1C1917]">
                        {clientEmail || "—"}
                      </span>
                    </div>
                    <div className="mt-0.5 font-semibold text-[#1C1917]">
                      {emailSubject || "(Tanpa subjek)"}
                    </div>
                  </div>
                  <div className="space-y-3 p-4 text-[13px] leading-relaxed text-[#1C1917]">
                    <div className="whitespace-pre-wrap">
                      {emailBody || "Isi email masih kosong."}
                    </div>
                    {currentTotal > 0 && (
                      <div className="rounded-lg border border-[#ECE8E4] bg-[#F5F3F0] p-3 text-xs">
                        <div className="font-semibold text-[#1C1917]">
                          Ringkasan Finansial
                        </div>
                        <div className="mt-1 flex items-center justify-between">
                          <span className="text-[#6B645E]">Total</span>
                          <span className="font-display text-sm font-semibold text-[#1D4ED8] tabular-nums">
                            {formatIDR(currentTotal)}
                          </span>
                        </div>
                      </div>
                    )}
                  </div>
                </div>
              )}

              {req.tool_name !== "send_overdue_followup" && (
                <div className="inline-flex items-center gap-2 rounded-md bg-[#F5F3F0] px-2.5 py-1.5 text-[12.5px] text-[#1C1917]">
                  <FileText className="h-3.5 w-3.5 text-[#1D4ED8]" />
                  <span className="font-mono-code font-medium">
                    {req.tool_name === "send_quotation_to_client"
                      ? "Quotation-PDF (auto-generated)"
                      : "Invoice-PDF + Midtrans Payment Link"}
                  </span>
                </div>
              )}
            </motion.div>
          ) : (
            <motion.div
              key={`whatsapp-${editorMode}`}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.15 }}
              className="mt-3 space-y-3"
            >
              {/* Quick WA Templates */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="inline-flex items-center gap-1 text-xs font-medium text-[#6B645E]">
                  <Sparkles className="h-3 w-3 text-[#047857]" />
                  Template WA:
                </span>
                {waTemplates.map((tpl) => (
                  <button
                    key={tpl.id}
                    type="button"
                    onClick={() => {
                      updateField("whatsapp_message", tpl.body);
                      toast.success(`Template WA "${tpl.label}" diterapkan`);
                    }}
                    className="rounded-md border border-[#ECE8E4] bg-white px-2.5 py-1 text-xs font-medium text-[#047857] transition-colors hover:border-[#BFE8D6] hover:bg-[#ECFDF5]"
                  >
                    {tpl.label}
                  </button>
                ))}
              </div>

              {editorMode === "edit" ? (
                <>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                      Nomor WhatsApp
                    </label>
                    <input
                      type="text"
                      value={clientPhone}
                      onChange={(e) =>
                        updateField("client_phone", e.target.value)
                      }
                      className="kd-input h-9 w-full px-3 text-sm"
                      placeholder="6281200000003"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                      Isi pesan WhatsApp
                    </label>
                    <textarea
                      rows={8}
                      value={whatsappMessage}
                      onChange={(e) =>
                        updateField("whatsapp_message", e.target.value)
                      }
                      className="kd-input w-full p-3 text-sm leading-relaxed"
                      placeholder="Pesan ringkas untuk dikirim via WhatsApp..."
                    />
                  </div>
                </>
              ) : (
                <div className="rounded-xl border border-[#ECE8E4] bg-[#F5F3F0] p-4">
                  <div className="mb-2 flex items-center justify-between text-xs text-[#6B645E]">
                    <span>Tujuan: {clientPhone || "—"}</span>
                    <span>Pratinjau WhatsApp</span>
                  </div>
                  <div className="ml-auto max-w-[92%] rounded-xl rounded-tr-xs border border-[#BFE8D6] bg-[#ECFDF5] px-3.5 py-2.5 text-[13px] leading-relaxed text-[#1C1917] shadow-2xs">
                    <WhatsAppFormattedText
                      text={whatsappMessage || "Pesan WhatsApp masih kosong."}
                    />
                    <div className="mt-1.5 flex items-center justify-end gap-1 text-[11px] text-[#047857]">
                      <span>Sekarang</span>
                      <CheckCheck className="h-3.5 w-3.5" />
                    </div>
                  </div>
                </div>
              )}
            </motion.div>
          )}
        </AnimatePresence>
      </div>

      {/* Collapsible Raw Payload Preview */}
      <details className="mt-4 border-t border-[#ECE8E4] pt-3">
        <summary className="cursor-pointer text-xs font-medium text-[#6B645E] hover:text-[#1C1917]">
          Lihat payload JSON yang akan dieksekusi
        </summary>
        <pre className="font-mono-code mt-2 max-h-44 overflow-auto rounded-lg bg-[#F5F3F0] p-3 text-xs text-[#1C1917]">
          {JSON.stringify(draft, null, 2)}
        </pre>
      </details>

      {/* Error Banner */}
      {errorMsg && (
        <div
          role="alert"
          className="mt-4 flex items-start gap-2 rounded-lg border border-[#F6CFCF] bg-[#FEF2F2] px-3 py-2.5 text-[13px] text-[#B91C1C]"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Footer Actions */}
      <div className="mt-4 flex flex-wrap items-center gap-2.5 border-t border-[#ECE8E4] pt-4">
        <Button
          variant="primary"
          disabled={isSubmitting || isRejecting}
          onClick={handleApprove}
        >
          <CheckCircle2 className="h-4 w-4" />
          {isSubmitting ? "Mengeksekusi..." : "Setujui & kirim"}
        </Button>
        <Button
          variant="danger-outline"
          disabled={isSubmitting || isRejecting}
          onClick={handleReject}
        >
          <XCircle className="h-4 w-4" />
          {isRejecting ? "Menolak..." : "Tolak"}
        </Button>
      </div>
    </motion.article>
  );
}

function CompletedApprovalCard({ req }: { req: ApprovalRequest }) {
  const isExecuted = req.status === "executed";

  return (
    <article
      className={cn(
        "rounded-xl border bg-white p-5",
        isExecuted ? "border-[#BFE8D6]" : "border-[#F6CFCF]"
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-2">
        <div>
          <h3 className="text-sm font-semibold text-[#1C1917]">{req.title}</h3>
          <p className="mt-0.5 text-xs text-[#6B645E]">
            {req.decided_at
              ? formatDateTimeWIB(req.decided_at)
              : formatDateTimeWIB(req.created_at)}
          </p>
        </div>
        <StatusChip tone={isExecuted ? "success" : "danger"} bordered>
          {isExecuted ? "Terkirim" : "Ditolak"}
        </StatusChip>
      </div>

      {isExecuted && req.result && (
        <ExecutionResultRows result={req.result} payload={req.payload} />
      )}

      {!isExecuted && (
        <p className="mt-3 text-[13px] text-[#6B645E]">
          {req.decision_note ||
            "Tidak ada email, WhatsApp, atau PDF yang dikirim."}
        </p>
      )}
    </article>
  );
}

function ExecutionResultRows({
  result,
  payload,
}: {
  result: ApprovalExecutionResult;
  payload: Record<string, unknown>;
}) {
  const email = String(payload?.client_email ?? "");
  const phone = String(payload?.client_phone ?? "");

  return (
    <div className="mt-4 divide-y divide-[#ECE8E4] rounded-lg border border-[#ECE8E4] bg-[#F5F3F0]/50 px-3.5 text-[13px]">
      {result.pdf_url && (
        <div className="flex items-center justify-between gap-3 py-2.5">
          <span className="flex items-center gap-2 text-[#1C1917]">
            <FileText className="h-4 w-4 text-[#6B645E]" />
            Dokumen PDF
          </span>
          <a
            href={result.pdf_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
          >
            Unduh PDF
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {result.payment_url && (
        <div className="flex items-center justify-between gap-3 py-2.5">
          <span className="flex items-center gap-2 text-[#1C1917]">
            <ExternalLink className="h-4 w-4 text-[#6B645E]" />
            Payment Link Midtrans
          </span>
          <a
            href={result.payment_url}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-1 font-semibold text-[#1D4ED8] hover:underline"
          >
            Buka Link Bayar
            <ExternalLink className="h-3.5 w-3.5" />
          </a>
        </div>
      )}

      {email && (
        <div className="flex items-center justify-between gap-3 py-2.5">
          <span className="flex items-center gap-2 text-[#1C1917]">
            <Mail className="h-4 w-4 text-[#6B645E]" />
            Email ke {email}
          </span>
          <span className="font-semibold text-[#047857]">Terkirim</span>
        </div>
      )}

      {phone && (
        <div className="flex items-center justify-between gap-3 py-2.5">
          <span className="flex items-center gap-2 text-[#1C1917]">
            <MessageSquare className="h-4 w-4 text-[#6B645E]" />
            WhatsApp ke {phone}
          </span>
          <span className="font-semibold text-[#047857]">
            {result.whatsapp_status === "failed" ? "Gagal" : "Terkirim"}
          </span>
        </div>
      )}
    </div>
  );
}

function WhatsAppFormattedText({ text }: { text: string }) {
  const segments = text.split(/(\*[^*\n]+\*)/g);
  return (
    <div className="whitespace-pre-wrap">
      {segments.map((seg, i) => {
        if (seg.startsWith("*") && seg.endsWith("*") && seg.length > 2) {
          return (
            <strong key={i} className="font-semibold text-[#1C1917]">
              {seg.slice(1, -1)}
            </strong>
          );
        }
        return <span key={i}>{seg}</span>;
      })}
    </div>
  );
}
