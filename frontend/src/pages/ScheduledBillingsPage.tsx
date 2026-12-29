import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  Ban,
  CalendarClock,
  CheckCheck,
  CopyPlus,
  MessageSquare,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Trash2,
  X,
} from "lucide-react";
import {
  api,
  type CreateScheduledBillingInput,
  type ScheduledBilling,
} from "@/lib/api";
import {
  cn,
  formatDateID,
  formatIDR,
  formatPhoneID,
  getDaysDeltaFromToday,
} from "@/lib/utils";
import {
  AnimatedIDR,
  Button,
  CurrencyInput,
  EmptyState,
  ErrorState,
  SegmentedTabs,
  StatusChip,
  TableSkeleton,
  type ChipTone,
} from "@/components/ui/primitives";

type ScheduleFilter = "all" | "scheduled" | "sent" | "paid" | "cancelled";

interface ScheduleDraftRow {
  rowId: string;
  clientName: string;
  clientEmail: string;
  clientPhone: string;
  orderItem: string;
  quantity: number;
  unitPriceIDR: number;
  billingDate: string;
  dueDate: string;
  notes: string;
}

function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

function createEmptyDraft(): ScheduleDraftRow {
  return {
    rowId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    clientName: "",
    clientEmail: "",
    clientPhone: "",
    orderItem: "",
    quantity: 1,
    unitPriceIDR: 0,
    billingDate: todayISO(1),
    dueDate: todayISO(8),
    notes: "",
  };
}

export function ScheduledBillingsPage() {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ScheduleFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const hasAutoOpenedRef = useRef(false);

  // Multi-row batch draft state
  const [drafts, setDrafts] = useState<ScheduleDraftRow[]>(() => [
    createEmptyDraft(),
  ]);
  const [autoWaOnPaid, setAutoWaOnPaid] = useState(true);
  const [preApproved, setPreApproved] = useState(true);
  const [formError, setFormError] = useState<string | null>(null);

  const batchTotalIDR = useMemo(
    () =>
      drafts.reduce(
        (sum, r) => sum + Math.max(0, r.quantity) * Math.max(0, r.unitPriceIDR),
        0
      ),
    [drafts]
  );

  const {
    data: scheduleResult,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["scheduled-billings"],
    queryFn: api.listScheduledBillings,
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["invoices"],
    queryFn: () => api.listInvoices(),
  });

  const { data: rateCards = [] } = useQuery({
    queryKey: ["rate-cards"],
    queryFn: api.listRateCards,
  });

  const schedules = scheduleResult?.items ?? [];
  const isLocalPreview = scheduleResult?.mode === "local_preview";

  useEffect(() => {
    if (!isLoading && !hasAutoOpenedRef.current) {
      hasAutoOpenedRef.current = true;
      if (schedules.length === 0) {
        setShowForm(true);
      }
    }
  }, [isLoading, schedules.length]);

  // Quick-fill existing clients from invoices
  const knownClients = useMemo(() => {
    const map = new Map<
      string,
      { name: string; email: string; phone: string }
    >();
    for (const inv of invoices) {
      if (inv.client_name) {
        map.set(inv.client_id, {
          name: inv.client_name,
          email: inv.client_email || "",
          phone: inv.client_phone || "",
        });
      }
    }
    return Array.from(map.values());
  }, [invoices]);

  const updateRow = (
    rowId: string,
    patch: Partial<Omit<ScheduleDraftRow, "rowId">>
  ) => {
    setDrafts((prev) =>
      prev.map((row) => (row.rowId === rowId ? { ...row, ...patch } : row))
    );
  };

  const addEmptyRow = () => {
    if (drafts.length >= 10) {
      toast.warning("Maksimal 10 jadwal klien dalam sekali simpan.");
      return;
    }
    setDrafts((prev) => [...prev, createEmptyDraft()]);
  };

  const duplicateRow = (source: ScheduleDraftRow) => {
    if (drafts.length >= 10) {
      toast.warning("Maksimal 10 jadwal klien dalam sekali simpan.");
      return;
    }
    setDrafts((prev) => [
      ...prev,
      {
        ...source,
        rowId: `draft-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        clientName: "",
        clientEmail: "",
        clientPhone: "",
      },
    ]);
  };

  const removeRow = (rowId: string) => {
    setDrafts((prev) =>
      prev.length <= 1 ? prev : prev.filter((r) => r.rowId !== rowId)
    );
  };

  const batchCreateMutation = useMutation({
    mutationFn: async (inputs: CreateScheduledBillingInput[]) => {
      const saved: ScheduledBilling[] = [];
      for (const input of inputs) {
        const res = await api.createScheduledBilling(input);
        saved.push(res.item);
      }
      return saved;
    },
    onSuccess: (saved) => {
      queryClient.invalidateQueries({ queryKey: ["scheduled-billings"] });
      toast.success(
        saved.length === 1
          ? "Jadwal tagihan disimpan & disetujui"
          : `${saved.length} jadwal tagihan disimpan & disetujui sekaligus`,
        {
          description: `Total ${formatIDR(
            saved.reduce((s, i) => s + i.total_idr, 0)
          )} tercatat terpisah per klien.`,
        }
      );
      setDrafts([createEmptyDraft()]);
      setFormError(null);
      setShowForm(false);
    },
    onError: (err) => {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan jadwal tagihan.";
      setFormError(msg);
      toast.error("Gagal menyimpan jadwal", { description: msg });
    },
  });

  const statusMutation = useMutation({
    mutationFn: ({
      id,
      status,
    }: {
      id: string;
      status: "scheduled" | "cancelled";
    }) => api.updateScheduledBillingStatus(id, status),
    onSuccess: (_, vars) => {
      queryClient.invalidateQueries({ queryKey: ["scheduled-billings"] });
      toast.info(
        vars.status === "cancelled"
          ? "Jadwal tagihan dibatalkan"
          : "Jadwal tagihan diaktifkan kembali"
      );
    },
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteScheduledBilling,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["scheduled-billings"] });
      toast.info("Jadwal tagihan dihapus");
    },
  });

  const handleDeleteClick = (id: string) => {
    if (confirmDeleteId === id) {
      setConfirmDeleteId(null);
      deleteMutation.mutate(id);
      return;
    }
    setConfirmDeleteId(id);
    window.setTimeout(() => {
      setConfirmDeleteId((prev) => (prev === id ? null : prev));
    }, 3000);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!preApproved) {
      setFormError(
        "Centang persetujuan Human-in-the-Loop agar seluruh jadwal boleh dikirim otomatis."
      );
      return;
    }

    const payloads: CreateScheduledBillingInput[] = [];
    for (let i = 0; i < drafts.length; i++) {
      const row = drafts[i];
      const label = `Klien #${i + 1}`;
      if (!row.clientName.trim()) {
        setFormError(`${label}: Nama klien wajib diisi.`);
        return;
      }
      if (!row.clientPhone.trim() && !row.clientEmail.trim()) {
        setFormError(`${label}: Isi minimal Nomor WhatsApp atau Email klien.`);
        return;
      }
      if (!row.orderItem.trim()) {
        setFormError(`${label}: Nama pesanan / layanan wajib diisi.`);
        return;
      }
      if (row.quantity <= 0 || row.unitPriceIDR <= 0) {
        setFormError(`${label}: Jumlah dan nominal satuan harus lebih dari 0.`);
        return;
      }
      if (!row.billingDate || !row.dueDate) {
        setFormError(
          `${label}: Tanggal kirim tagihan dan jatuh tempo wajib diisi.`
        );
        return;
      }
      if (row.dueDate < row.billingDate) {
        setFormError(
          `${label}: Tanggal jatuh tempo tidak boleh sebelum tanggal kirim.`
        );
        return;
      }

      payloads.push({
        client_name: row.clientName.trim(),
        client_email: row.clientEmail.trim(),
        client_phone: row.clientPhone.trim(),
        order_item: row.orderItem.trim(),
        quantity: row.quantity,
        unit_price_idr: row.unitPriceIDR,
        total_idr: row.quantity * row.unitPriceIDR,
        billing_date: row.billingDate,
        due_date: row.dueDate,
        auto_wa_on_paid: autoWaOnPaid,
        pre_approved: preApproved,
        notes: row.notes.trim(),
      });
    }

    setFormError(null);
    batchCreateMutation.mutate(payloads);
  };

  const kpi = useMemo(() => {
    const active = schedules.filter((s) => s.status === "scheduled");
    const activeSum = active.reduce((sum, s) => sum + s.total_idr, 0);
    const upcoming7 = active.filter((s) => {
      const d = getDaysDeltaFromToday(s.billing_date);
      return d !== null && d >= 0 && d <= 7;
    }).length;
    const autoWaCount = active.filter((s) => s.auto_wa_on_paid).length;
    return {
      activeCount: active.length,
      activeSum,
      upcoming7,
      autoWaCount,
    };
  }, [schedules]);

  const q = searchQuery.trim().toLowerCase();
  const filtered = useMemo(() => {
    return schedules.filter((item) => {
      if (filter !== "all" && item.status !== filter) return false;
      if (!q) return true;
      return (
        item.client_name.toLowerCase().includes(q) ||
        item.client_email.toLowerCase().includes(q) ||
        item.client_phone.toLowerCase().includes(q) ||
        item.order_item.toLowerCase().includes(q)
      );
    });
  }, [schedules, filter, q]);

  const previewRow = drafts[0];
  const previewTotal =
    Math.max(0, previewRow.quantity) * Math.max(0, previewRow.unitPriceIDR);

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917]">
            Jadwal Tagihan
          </h1>
          <StatusChip tone={isLocalPreview ? "warning" : "success"} bordered>
            {isLocalPreview
              ? "Mode Pratinjau Lokal (menunggu endpoint backend)"
              : "Tersambung Backend"}
          </StatusChip>
        </div>

        <Button
          variant={showForm ? "secondary" : "primary"}
          onClick={() => setShowForm((prev) => !prev)}
        >
          {showForm ? <X className="h-4 w-4" /> : <Plus className="h-4 w-4" />}
          {showForm ? "Tutup form" : "Tambah jadwal tagihan"}
        </Button>
      </div>

      {/* 3-Column KPI Grid */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white px-[18px] py-3.5">
          <div className="text-[13px] font-medium text-[#6B645E]">
            Total terjadwal aktif
          </div>
          <div className="font-display mt-1 text-2xl font-semibold text-[#1C1917] tabular-nums">
            <AnimatedIDR value={kpi.activeSum} />
          </div>
          <div className="mt-1 text-xs text-[#6B645E]">
            {kpi.activeCount} jadwal klien siap dikirim
          </div>
        </div>

        <div className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white px-[18px] py-3.5">
          <div className="text-[13px] font-medium text-[#6B645E]">
            Kirim 7 hari ke depan
          </div>
          <div className="font-display mt-1 text-2xl font-semibold text-[#1D4ED8] tabular-nums">
            {kpi.upcoming7} jadwal
          </div>
          <div className="mt-1 text-xs text-[#6B645E]">
            Otomatis terkirim sesuai tanggal tagihan
          </div>
        </div>

        <div className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white px-[18px] py-3.5">
          <div className="text-[13px] font-medium text-[#6B645E]">
            Auto-WA konfirmasi lunas
          </div>
          <div className="font-display mt-1 text-2xl font-semibold text-[#047857] tabular-nums">
            {kpi.autoWaCount} aktif
          </div>
          <div className="mt-1 text-xs text-[#6B645E]">
            Terkirim otomatis saat Midtrans lunas
          </div>
        </div>
      </section>

      {/* Collapsible Multi-Client Batch Form */}
      <AnimatePresence>
        {showForm && (
          <motion.form
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleSubmit}
            className="kd-form-shadow rounded-xl border border-[#BFDBFE] bg-white p-5 sm:p-6"
          >
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 className="text-base font-semibold text-[#1C1917]">
                  Jadwal tagihan otomatis ({drafts.length} klien)
                </h2>
                <p className="mt-0.5 text-[13px] text-[#6B645E]">
                  Kamu bisa menambahkan beberapa form klien sekaligus lalu
                  simpan dalam sekali klik. Masing-masing tetap tercatat
                  terpisah per klien.
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-medium text-[#6B645E]">
                  Total seluruh jadwal
                </div>
                <div className="font-display text-xl font-semibold text-[#1D4ED8] tabular-nums">
                  <AnimatedIDR value={batchTotalIDR} />
                </div>
              </div>
            </div>

            {/* Dynamic Draft Rows */}
            <div className="mt-4 space-y-4">
              <AnimatePresence initial={false}>
                {drafts.map((row, idx) => {
                  const rowSubtotal =
                    Math.max(0, row.quantity) * Math.max(0, row.unitPriceIDR);

                  return (
                    <motion.div
                      key={row.rowId}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.18 }}
                      className="rounded-xl border border-[#ECE8E4] bg-[#F5F3F0]/45 p-4"
                    >
                      {/* Row Header */}
                      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex items-center gap-2">
                          <span className="font-mono-code text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
                            Klien #{idx + 1}
                          </span>
                          <span className="text-[#DAD5CF]">•</span>
                          <span className="font-display text-sm font-semibold text-[#1C1917] tabular-nums">
                            {formatIDR(rowSubtotal)}
                          </span>
                        </div>

                        <div className="flex items-center gap-1.5">
                          {row.orderItem.trim().length > 0 && (
                            <button
                              type="button"
                              onClick={() => duplicateRow(row)}
                              title="Duplikasi pesanan & tanggal untuk klien lain"
                              className="inline-flex items-center gap-1 rounded-md border border-[#DAD5CF] bg-white px-2 py-1 text-xs font-medium text-[#1C1917] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                            >
                              <CopyPlus className="h-3.5 w-3.5" />
                              Duplikasi pesanan
                            </button>
                          )}

                          {drafts.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeRow(row.rowId)}
                              title={`Hapus Klien #${idx + 1}`}
                              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#DAD5CF] bg-white text-[#6B645E] transition-colors hover:border-[#F6CFCF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                            >
                              <Trash2 className="h-3.5 w-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {/* Quick-fill shortcuts per row */}
                      {(knownClients.length > 0 || rateCards.length > 0) && (
                        <div className="mb-3 flex flex-wrap items-center gap-2 rounded-lg bg-white px-3 py-2 text-xs ring-1 ring-[#ECE8E4]">
                          {knownClients.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-[#6B645E]">
                                Klien:
                              </span>
                              {knownClients.slice(0, 4).map((c) => (
                                <button
                                  key={`${row.rowId}-${c.name}`}
                                  type="button"
                                  onClick={() =>
                                    updateRow(row.rowId, {
                                      clientName: c.name,
                                      clientEmail: c.email,
                                      clientPhone: c.phone,
                                    })
                                  }
                                  className="rounded-md border border-[#DAD5CF] bg-[#F5F3F0] px-2 py-0.5 font-medium text-[#1C1917] transition-colors hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                                >
                                  {c.name}
                                </button>
                              ))}
                            </div>
                          )}

                          {rateCards.length > 0 && (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium text-[#6B645E]">
                                Rate card:
                              </span>
                              {rateCards.slice(0, 3).map((rc) => (
                                <button
                                  key={`${row.rowId}-${rc.id}`}
                                  type="button"
                                  onClick={() =>
                                    updateRow(row.rowId, {
                                      orderItem: rc.service_name,
                                      unitPriceIDR: rc.rate_idr,
                                    })
                                  }
                                  className="rounded-md border border-[#BFDBFE] bg-[#EFF6FF] px-2 py-0.5 font-medium text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                                >
                                  {rc.service_name}
                                </button>
                              ))}
                            </div>
                          )}
                        </div>
                      )}

                      {/* Client Fields */}
                      <div className="grid items-end gap-3 sm:grid-cols-3">
                        <div className="min-w-0">
                          <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                            Nama klien
                          </label>
                          <input
                            type="text"
                            value={row.clientName}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                clientName: e.target.value,
                              })
                            }
                            placeholder="Andi Wijaya"
                            className="kd-input h-9 w-full px-3 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                            Email klien
                          </label>
                          <input
                            type="email"
                            value={row.clientEmail}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                clientEmail: e.target.value,
                              })
                            }
                            placeholder="andi@kopisenja.demo"
                            className="kd-input h-9 w-full px-3 text-sm"
                          />
                        </div>
                        <div>
                          <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                            Nomor WhatsApp
                          </label>
                          <input
                            type="text"
                            value={row.clientPhone}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                clientPhone: e.target.value,
                              })
                            }
                            placeholder="6281200000003"
                            className="kd-input h-9 w-full px-3 text-sm"
                          />
                        </div>
                      </div>

                      {/* Order + Qty + Unit Price */}
                      <div className="mt-3 grid items-end gap-3 md:grid-cols-12">
                        <div className="min-w-0 md:col-span-6">
                          <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                            Pesanan / Layanan
                          </label>
                          <input
                            type="text"
                            value={row.orderItem}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                orderItem: e.target.value,
                              })
                            }
                            placeholder="Contoh: Maintenance Website & Integrasi Payment"
                            className="kd-input h-9 w-full px-3 text-sm"
                          />
                        </div>
                        <div className="min-w-0 md:col-span-2">
                          <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                            Jumlah
                          </label>
                          <input
                            type="number"
                            min={1}
                            value={row.quantity}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                quantity: Math.max(
                                  1,
                                  parseInt(e.target.value, 10) || 1
                                ),
                              })
                            }
                            className="kd-input h-9 w-full px-3 text-sm font-semibold tabular-nums"
                          />
                        </div>
                        <div className="min-w-0 md:col-span-4">
                          <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                            Nominal satuan
                          </label>
                          <CurrencyInput
                            value={row.unitPriceIDR}
                            onChange={(val) =>
                              updateRow(row.rowId, { unitPriceIDR: val })
                            }
                            placeholder="1.500.000"
                            ariaLabel={`Nominal satuan Klien ${idx + 1}`}
                            align="right"
                            className="h-9"
                          />
                        </div>
                      </div>

                      {/* Dates & Notes */}
                      <div className="mt-3 grid items-end gap-3 sm:grid-cols-3">
                        <div className="min-w-0">
                          <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                            Tanggal kirim tagihan
                          </label>
                          <input
                            type="date"
                            value={row.billingDate}
                            onChange={(e) =>
                              updateRow(row.rowId, {
                                billingDate: e.target.value,
                              })
                            }
                            className="kd-input h-9 w-full px-3 text-sm"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                            Tanggal jatuh tempo
                          </label>
                          <input
                            type="date"
                            value={row.dueDate}
                            onChange={(e) =>
                              updateRow(row.rowId, { dueDate: e.target.value })
                            }
                            className="kd-input h-9 w-full px-3 text-sm"
                          />
                        </div>
                        <div className="min-w-0">
                          <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                            Catatan (opsional)
                          </label>
                          <input
                            type="text"
                            value={row.notes}
                            onChange={(e) =>
                              updateRow(row.rowId, { notes: e.target.value })
                            }
                            placeholder="Mis. Termin bulan Januari"
                            className="kd-input h-9 w-full px-3 text-sm"
                          />
                        </div>
                      </div>
                    </motion.div>
                  );
                })}
              </AnimatePresence>
            </div>

            {/* Add Another Client Form Button */}
            <div className="mt-3">
              <button
                type="button"
                onClick={addEmptyRow}
                className="flex w-full items-center justify-center gap-2 rounded-xl border border-dashed border-[#BFDBFE] bg-[#EFF6FF]/50 py-2.5 text-[13px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF]"
              >
                <Plus className="h-4 w-4" />
                Tambah form klien lagi ({drafts.length}/10)
              </button>
            </div>

            {/* Automation Toggles */}
            <div className="mt-4 space-y-2 rounded-lg border border-[#ECE8E4] bg-[#F5F3F0]/60 p-3.5 text-[13px]">
              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={autoWaOnPaid}
                  onChange={(e) => setAutoWaOnPaid(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#DAD5CF] accent-[#047857]"
                />
                <span>
                  <strong className="font-semibold text-[#1C1917]">
                    Auto-WA konfirmasi pembayaran lunas:
                  </strong>{" "}
                  <span className="text-[#6B645E]">
                    Jika klien sudah membayar via Midtrans, AI otomatis mengirim
                    pesan WA konfirmasi bahwa pembayaran telah diterima.
                  </span>
                </span>
              </label>

              <label className="flex cursor-pointer items-start gap-2.5">
                <input
                  type="checkbox"
                  checked={preApproved}
                  onChange={(e) => setPreApproved(e.target.checked)}
                  className="mt-0.5 h-4 w-4 rounded border-[#DAD5CF] accent-[#1D4ED8]"
                />
                <span>
                  <strong className="font-semibold text-[#1C1917]">
                    Persetujuan Human-in-the-Loop (Pre-Approval):
                  </strong>{" "}
                  <span className="text-[#6B645E]">
                    Saya menyetujui seluruh {drafts.length} jadwal di atas untuk
                    diterbitkan dan dikirimkan otomatis sesuai tanggal masing-masing.
                  </span>
                </span>
              </label>
            </div>

            {/* Live Preview of Automated WA Messages */}
            <details className="mt-3 rounded-lg border border-[#ECE8E4] px-3.5 py-2.5">
              <summary className="cursor-pointer text-xs font-semibold text-[#1D4ED8]">
                Lihat pratinjau pesan WhatsApp otomatis (contoh Klien #1)
              </summary>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-[#BFE8D6] bg-[#ECFDF5]/60 p-3 text-xs leading-relaxed text-[#1C1917]">
                  <div className="mb-1.5 flex items-center justify-between font-semibold text-[#047857]">
                    <span>
                      1. Dikirim pada {formatDateID(previewRow.billingDate)}
                    </span>
                    <MessageSquare className="h-3.5 w-3.5" />
                  </div>
                  <div className="whitespace-pre-wrap">
                    {`*KAWALDEAL STUDIO — INVOICE OTOMATIS*\n\nYth. ${previewRow.clientName || "[Nama Klien]"},\nBerikut rincian tagihan Anda:\n• Pesanan: ${previewRow.orderItem || "[Pesanan]"} (×${previewRow.quantity})\n• Total: ${formatIDR(previewTotal)}\n• Jatuh Tempo: ${formatDateID(previewRow.dueDate)}\n\nTautan pembayaran Midtrans & PDF Invoice terlampir. Terima kasih.`}
                  </div>
                </div>

                <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3 text-xs leading-relaxed text-[#1C1917]">
                  <div className="mb-1.5 flex items-center justify-between font-semibold text-[#1D4ED8]">
                    <span>2. Otomatis saat Lunas (Midtrans)</span>
                    <CheckCheck className="h-3.5 w-3.5" />
                  </div>
                  <div className="whitespace-pre-wrap">
                    {`*KAWALDEAL STUDIO — PEMBAYARAN TERKONFIRMASI*\n\nYth. ${previewRow.clientName || "[Nama Klien]"},\nPembayaran Anda untuk ${previewRow.orderItem || "[Pesanan]"} sebesar ${formatIDR(previewTotal)} telah kami terima dan berstatus LUNAS.\n\nTerima kasih atas kerja samanya.`}
                  </div>
                </div>
              </div>
            </details>

            {formError && (
              <p className="mt-3 text-xs font-medium text-[#B91C1C]">
                {formError}
              </p>
            )}

            <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-[#ECE8E4] pt-4">
              <span className="inline-flex items-center gap-1.5 text-xs text-[#6B645E]">
                <ShieldCheck className="h-4 w-4 text-[#1D4ED8]" />
                Setiap klien tercatat terpisah di Proyek, Invoice &amp; Log
                Notifikasi.
              </span>
              <Button
                type="submit"
                variant="primary"
                disabled={batchCreateMutation.isPending}
              >
                <CalendarClock className="h-4 w-4" />
                {batchCreateMutation.isPending
                  ? "Menyimpan..."
                  : drafts.length === 1
                  ? "Simpan & Setujui Jadwal"
                  : `Simpan & Setujui Semua (${drafts.length} Jadwal)`}
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Filter Tabs & Local Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Semua", count: schedules.length },
            {
              value: "scheduled",
              label: "Terjadwal",
              count: schedules.filter((s) => s.status === "scheduled").length,
            },
            {
              value: "sent",
              label: "Terkirim",
              count: schedules.filter((s) => s.status === "sent").length,
            },
            {
              value: "paid",
              label: "Lunas",
              count: schedules.filter((s) => s.status === "paid").length,
            },
            {
              value: "cancelled",
              label: "Dibatalkan",
              count: schedules.filter((s) => s.status === "cancelled").length,
            },
          ]}
        />

        <label className="relative w-full sm:w-[280px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B645E]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari klien atau pesanan"
            aria-label="Cari klien atau pesanan"
            className="kd-input h-[38px] w-full pl-9 pr-3 text-[13px] placeholder:text-[#6B645E]"
          />
        </label>
      </div>

      {/* Scheduled Billings Table */}
      {isLoading ? (
        <TableSkeleton rows={3} cols={6} />
      ) : isError ? (
        <ErrorState
          title="Gagal memuat jadwal tagihan"
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada jadwal tagihan"
          description="Tambahkan 1 atau beberapa jadwal klien sekaligus di form atas. AI akan mengirim invoice sesuai tanggal tagihan dan mengonfirmasi otomatis via WA setelah dibayar."
          action={
            !showForm ? (
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowForm(true)}
              >
                Tambah jadwal tagihan
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          {/* Mobile Schedule Card List (< md, zero horizontal scroll) */}
          <div className="space-y-3 md:hidden">
            {filtered.map((item) => {
              const statusMeta = getScheduleStatusMeta(item.status);
              const sendDelta = getDaysDeltaFromToday(item.billing_date);

              return (
                <article
                  key={`m-${item.id}`}
                  className="rounded-xl border border-[#ECE8E4] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#1C1917]">
                        {item.client_name}
                      </div>
                      <div className="truncate text-xs text-[#6B645E]">
                        {formatPhoneID(item.client_phone)}
                      </div>
                    </div>
                    <StatusChip tone={statusMeta.tone}>
                      {statusMeta.label}
                    </StatusChip>
                  </div>

                  <div className="mt-2.5 flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-[13px] font-medium text-[#1C1917]">
                        {item.order_item}
                      </div>
                      <div className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-[#6B645E]">
                        <span>
                          {item.quantity} × {formatIDR(item.unit_price_idr)}
                        </span>
                        {item.auto_wa_on_paid && (
                          <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[11px] font-medium text-[#047857]">
                            Auto-WA Lunas
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="font-display shrink-0 text-base font-bold text-[#1C1917] tabular-nums">
                      {formatIDR(item.total_idr)}
                    </div>
                  </div>

                  <div className="mt-2.5 grid grid-cols-2 gap-2 rounded-lg bg-[#F5F3F0]/70 p-2.5 text-xs">
                    <div>
                      <div className="text-[#6B645E]">Tanggal kirim</div>
                      <div className="mt-0.5 font-semibold text-[#1C1917]">
                        {formatDateID(item.billing_date)}
                      </div>
                      {item.status === "scheduled" && sendDelta !== null && (
                        <div className="text-[11px] text-[#1D4ED8]">
                          {sendDelta <= 0
                            ? "Siap dikirim hari ini"
                            : `${sendDelta} hari lagi`}
                        </div>
                      )}
                    </div>
                    <div>
                      <div className="text-[#6B645E]">Jatuh tempo</div>
                      <div className="mt-0.5 font-semibold text-[#1C1917]">
                        {formatDateID(item.due_date)}
                      </div>
                    </div>
                  </div>

                  <div className="mt-3 flex items-center justify-end gap-2 border-t border-[#ECE8E4] pt-2.5 text-xs font-semibold">
                    {item.status === "scheduled" && (
                      <button
                        type="button"
                        onClick={() =>
                          statusMutation.mutate({
                            id: item.id,
                            status: "cancelled",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#ECE8E4] px-2.5 py-1 text-[#B45309] hover:bg-[#FFFBEB]"
                      >
                        <Ban className="h-3.5 w-3.5" />
                        Batalkan
                      </button>
                    )}
                    {item.status === "cancelled" && (
                      <button
                        type="button"
                        onClick={() =>
                          statusMutation.mutate({
                            id: item.id,
                            status: "scheduled",
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-md border border-[#ECE8E4] px-2.5 py-1 text-[#1D4ED8] hover:bg-[#EFF6FF]"
                      >
                        <RotateCcw className="h-3.5 w-3.5" />
                        Aktifkan
                      </button>
                    )}
                    {confirmDeleteId === item.id ? (
                      <button
                        type="button"
                        onClick={() => handleDeleteClick(item.id)}
                        className="inline-flex items-center rounded-md border border-[#F6CFCF] bg-[#FEF2F2] px-2.5 py-1 text-[#B91C1C]"
                      >
                        Hapus?
                      </button>
                    ) : (
                      <button
                        type="button"
                        onClick={() => handleDeleteClick(item.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#ECE8E4] px-2.5 py-1 text-[#6B645E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Table (md+) */}
          <div className="hidden overflow-hidden rounded-xl border border-[#ECE8E4] bg-white md:block">
            <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#ECE8E4] bg-[#F5F3F0] text-xs font-semibold text-[#6B645E]">
                <th className="px-4 py-2.5">Klien</th>
                <th className="px-4 py-2.5">Pesanan</th>
                <th className="px-4 py-2.5 text-right">Total</th>
                <th className="px-4 py-2.5">Tanggal kirim</th>
                <th className="px-4 py-2.5">Jatuh tempo</th>
                <th className="px-4 py-2.5">Status</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8E4]">
              {filtered.map((item) => {
                const statusMeta = getScheduleStatusMeta(item.status);
                const sendDelta = getDaysDeltaFromToday(item.billing_date);

                return (
                  <tr key={item.id} className="hover:bg-[#F5F3F0]/50">
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1C1917]">
                        {item.client_name}
                      </div>
                      <div className="text-xs text-[#6B645E]">
                        {formatPhoneID(item.client_phone)}
                        {item.client_email ? ` • ${item.client_email}` : ""}
                      </div>
                    </td>
                    <td className="px-4 py-3">
                      <div className="font-medium text-[#1C1917]">
                        {item.order_item}
                      </div>
                      <div className="flex flex-wrap items-center gap-1.5 text-xs text-[#6B645E]">
                        <span>
                          {item.quantity} × {formatIDR(item.unit_price_idr)}
                        </span>
                        {item.auto_wa_on_paid && (
                          <span className="rounded bg-[#ECFDF5] px-1.5 py-0.5 text-[11px] font-medium text-[#047857]">
                            Auto-WA Lunas
                          </span>
                        )}
                      </div>
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1C1917] tabular-nums">
                      {formatIDR(item.total_idr)}
                    </td>
                    <td className="px-4 py-3">
                      <div className="text-[#1C1917]">
                        {formatDateID(item.billing_date)}
                      </div>
                      {item.status === "scheduled" && sendDelta !== null && (
                        <div
                          className={cn(
                            "text-xs",
                            sendDelta <= 0
                              ? "font-medium text-[#1D4ED8]"
                              : "text-[#6B645E]"
                          )}
                        >
                          {sendDelta <= 0
                            ? "Siap dikirim hari ini"
                            : `${sendDelta} hari lagi`}
                        </div>
                      )}
                    </td>
                    <td className="px-4 py-3 text-[#1C1917]">
                      {formatDateID(item.due_date)}
                    </td>
                    <td className="px-4 py-3">
                      <StatusChip tone={statusMeta.tone}>
                        {statusMeta.label}
                      </StatusChip>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="inline-flex items-center gap-1">
                        {item.status === "scheduled" && (
                          <button
                            type="button"
                            onClick={() =>
                              statusMutation.mutate({
                                id: item.id,
                                status: "cancelled",
                              })
                            }
                            title="Batalkan jadwal"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6B645E] hover:bg-[#FFFBEB] hover:text-[#B45309]"
                          >
                            <Ban className="h-4 w-4" />
                          </button>
                        )}
                        {item.status === "cancelled" && (
                          <button
                            type="button"
                            onClick={() =>
                              statusMutation.mutate({
                                id: item.id,
                                status: "scheduled",
                              })
                            }
                            title="Aktifkan kembali"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6B645E] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                          >
                            <RotateCcw className="h-4 w-4" />
                          </button>
                        )}
                        {confirmDeleteId === item.id ? (
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(item.id)}
                            className="inline-flex h-7 items-center rounded-md border border-[#F6CFCF] bg-[#FEF2F2] px-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                          >
                            Hapus?
                          </button>
                        ) : (
                          <button
                            type="button"
                            onClick={() => handleDeleteClick(item.id)}
                            title="Hapus jadwal"
                            className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6B645E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </>
      )}
    </div>
  );
}

function getScheduleStatusMeta(status: ScheduledBilling["status"]): {
  label: string;
  tone: ChipTone;
} {
  switch (status) {
    case "paid":
      return { label: "Lunas", tone: "success" };
    case "sent":
      return { label: "Terkirim", tone: "primary" };
    case "cancelled":
      return { label: "Dibatalkan", tone: "neutral" };
    default:
      return { label: "Terjadwal", tone: "warning" };
  }
}
