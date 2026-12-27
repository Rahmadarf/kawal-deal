import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  Ban,
  CalendarClock,
  CheckCheck,
  MessageSquare,
  Plus,
  RotateCcw,
  ShieldCheck,
  Trash2,
} from "lucide-react";
import { api, type ScheduledBilling } from "@/lib/api";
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
  SegmentedTabs,
  StatusChip,
  type ChipTone,
} from "@/components/ui/primitives";

type ScheduleFilter = "all" | "scheduled" | "sent" | "paid" | "cancelled";

function todayISO(offsetDays = 0): string {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return d.toISOString().slice(0, 10);
}

export function ScheduledBillingsPage({
  searchQuery,
}: {
  searchQuery: string;
}) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ScheduleFilter>("all");
  const [showForm, setShowForm] = useState(true);

  // Form states
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [orderItem, setOrderItem] = useState("");
  const [quantity, setQuantity] = useState(1);
  const [unitPriceIDR, setUnitPriceIDR] = useState(0);
  const [billingDate, setBillingDate] = useState(() => todayISO(1));
  const [dueDate, setDueDate] = useState(() => todayISO(8));
  const [autoWaOnPaid, setAutoWaOnPaid] = useState(true);
  const [preApproved, setPreApproved] = useState(true);
  const [notes, setNotes] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const totalIDR = Math.max(0, quantity) * Math.max(0, unitPriceIDR);

  const { data: scheduleResult, isLoading } = useQuery({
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

  const createMutation = useMutation({
    mutationFn: api.createScheduledBilling,
    onSuccess: (res) => {
      queryClient.invalidateQueries({ queryKey: ["scheduled-billings"] });
      toast.success("Jadwal tagihan disimpan & disetujui", {
        description: `${res.item.client_name} — ${formatIDR(res.item.total_idr)} dijadwalkan ${formatDateID(res.item.billing_date)}.`,
      });
      setClientName("");
      setClientEmail("");
      setClientPhone("");
      setOrderItem("");
      setQuantity(1);
      setUnitPriceIDR(0);
      setNotes("");
      setFormError(null);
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

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!clientName.trim()) {
      setFormError("Nama klien wajib diisi.");
      return;
    }
    if (!clientPhone.trim() && !clientEmail.trim()) {
      setFormError("Isi minimal Nomor WhatsApp atau Email klien.");
      return;
    }
    if (!orderItem.trim()) {
      setFormError("Nama pesanan / layanan wajib diisi.");
      return;
    }
    if (quantity <= 0 || unitPriceIDR <= 0) {
      setFormError("Jumlah dan harga satuan harus lebih dari 0.");
      return;
    }
    if (!billingDate || !dueDate) {
      setFormError("Tanggal kirim tagihan dan jatuh tempo wajib diisi.");
      return;
    }
    if (dueDate < billingDate) {
      setFormError("Tanggal jatuh tempo tidak boleh sebelum tanggal kirim.");
      return;
    }
    if (!preApproved) {
      setFormError(
        "Centang persetujuan Human-in-the-Loop agar jadwal boleh dikirim otomatis."
      );
      return;
    }

    createMutation.mutate({
      client_name: clientName.trim(),
      client_email: clientEmail.trim(),
      client_phone: clientPhone.trim(),
      order_item: orderItem.trim(),
      quantity,
      unit_price_idr: unitPriceIDR,
      total_idr: totalIDR,
      billing_date: billingDate,
      due_date: dueDate,
      auto_wa_on_paid: autoWaOnPaid,
      pre_approved: preApproved,
      notes: notes.trim(),
    });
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

  return (
    <div className="space-y-4">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917]">
            Jadwal Tagihan
          </h1>
          <StatusChip
            tone={isLocalPreview ? "warning" : "success"}
            bordered
          >
            {isLocalPreview
              ? "Mode Pratinjau Lokal (menunggu endpoint backend)"
              : "Tersambung Backend"}
          </StatusChip>
        </div>

        <Button
          variant="primary"
          onClick={() => setShowForm((prev) => !prev)}
        >
          <Plus className="h-4 w-4" />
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

      {/* Collapsible Create Schedule Form */}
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
                  Jadwal tagihan otomatis baru
                </h2>
                <p className="mt-0.5 text-[13px] text-[#6B645E]">
                  Isi data klien, pesanan, nominal, dan tanggal. AI akan
                  mengirim tagihan otomatis tepat pada tanggalnya dan mengirim
                  konfirmasi WA saat lunas.
                </p>
              </div>
              <div className="text-right">
                <div className="text-xs font-medium text-[#6B645E]">
                  Total tagihan
                </div>
                <div className="font-display text-xl font-semibold text-[#1D4ED8] tabular-nums">
                  <AnimatedIDR value={totalIDR} />
                </div>
              </div>
            </div>

            {/* Quick-fill shortcuts */}
            {(knownClients.length > 0 || rateCards.length > 0) && (
              <div className="mt-4 flex flex-wrap items-center gap-2 rounded-lg bg-[#F5F3F0] px-3 py-2 text-xs">
                {knownClients.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-[#6B645E]">
                      Pilih klien:
                    </span>
                    {knownClients.slice(0, 4).map((c) => (
                      <button
                        key={c.name}
                        type="button"
                        onClick={() => {
                          setClientName(c.name);
                          setClientEmail(c.email);
                          setClientPhone(c.phone);
                        }}
                        className="rounded-full border border-[#DAD5CF] bg-white px-2.5 py-0.5 font-medium text-[#1C1917] transition-colors hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                      >
                        {c.name}
                      </button>
                    ))}
                  </div>
                )}

                {rateCards.length > 0 && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="font-medium text-[#6B645E]">
                      Isi dari rate card:
                    </span>
                    {rateCards.slice(0, 3).map((rc) => (
                      <button
                        key={rc.id}
                        type="button"
                        onClick={() => {
                          setOrderItem(rc.service_name);
                          setUnitPriceIDR(rc.rate_idr);
                        }}
                        className="rounded-full border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-0.5 font-medium text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                      >
                        {rc.service_name}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {/* Row 1: Client Info */}
            <div className="mt-4 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Nama klien
                </label>
                <input
                  type="text"
                  value={clientName}
                  onChange={(e) => setClientName(e.target.value)}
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
                  value={clientEmail}
                  onChange={(e) => setClientEmail(e.target.value)}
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
                  value={clientPhone}
                  onChange={(e) => setClientPhone(e.target.value)}
                  placeholder="6281200000003"
                  className="kd-input h-9 w-full px-3 text-sm"
                />
              </div>
            </div>

            {/* Row 2: Order, Qty, Unit Price */}
            <div className="mt-3 grid gap-3 sm:grid-cols-12">
              <div className="sm:col-span-6">
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Pesanan / Layanan
                </label>
                <input
                  type="text"
                  value={orderItem}
                  onChange={(e) => setOrderItem(e.target.value)}
                  placeholder="Contoh: Maintenance Website & Integrasi Payment"
                  className="kd-input h-9 w-full px-3 text-sm"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Jumlah
                </label>
                <input
                  type="number"
                  min={1}
                  value={quantity}
                  onChange={(e) =>
                    setQuantity(Math.max(1, parseInt(e.target.value, 10) || 1))
                  }
                  className="kd-input h-9 w-full px-3 text-sm font-semibold tabular-nums"
                />
              </div>
              <div className="sm:col-span-4">
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Nominal satuan (otomatis titik)
                </label>
                <CurrencyInput
                  value={unitPriceIDR}
                  onChange={setUnitPriceIDR}
                  placeholder="1.500.000"
                  ariaLabel="Nominal satuan"
                  align="right"
                  className="h-9"
                />
              </div>
            </div>

            {/* Row 3: Dates & Notes */}
            <div className="mt-3 grid gap-3 sm:grid-cols-3">
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Tanggal kirim tagihan
                </label>
                <input
                  type="date"
                  value={billingDate}
                  onChange={(e) => setBillingDate(e.target.value)}
                  className="kd-input h-9 w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Tanggal jatuh tempo
                </label>
                <input
                  type="date"
                  value={dueDate}
                  onChange={(e) => setDueDate(e.target.value)}
                  className="kd-input h-9 w-full px-3 text-sm"
                />
              </div>
              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Catatan tambahan (opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="Mis. Termin bulan Januari"
                  className="kd-input h-9 w-full px-3 text-sm"
                />
              </div>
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
                    Saya menyetujui jadwal ini untuk diterbitkan dan dikirimkan
                    secara otomatis pada tanggal kirim yang ditentukan.
                  </span>
                </span>
              </label>
            </div>

            {/* Live Preview of Automated WA Messages */}
            <details className="mt-3 rounded-lg border border-[#ECE8E4] px-3.5 py-2.5">
              <summary className="cursor-pointer text-xs font-semibold text-[#1D4ED8]">
                Lihat pratinjau pesan WhatsApp otomatis (Tagihan &amp; Konfirmasi
                Lunas)
              </summary>
              <div className="mt-3 grid gap-3 md:grid-cols-2">
                <div className="rounded-lg border border-[#BFE8D6] bg-[#ECFDF5]/60 p-3 text-xs leading-relaxed text-[#1C1917]">
                  <div className="mb-1.5 flex items-center justify-between font-semibold text-[#047857]">
                    <span>1. Dikirim pada {formatDateID(billingDate)}</span>
                    <MessageSquare className="h-3.5 w-3.5" />
                  </div>
                  <div className="whitespace-pre-wrap">
                    {`*KAWALDEAL STUDIO — INVOICE OTOMATIS*\n\nYth. ${clientName || "[Nama Klien]"},\nBerikut rincian tagihan Anda:\n• Pesanan: ${orderItem || "[Pesanan]"} (×${quantity})\n• Total: ${formatIDR(totalIDR)}\n• Jatuh Tempo: ${formatDateID(dueDate)}\n\nTautan pembayaran Midtrans & PDF Invoice terlampir. Terima kasih.`}
                  </div>
                </div>

                <div className="rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/60 p-3 text-xs leading-relaxed text-[#1C1917]">
                  <div className="mb-1.5 flex items-center justify-between font-semibold text-[#1D4ED8]">
                    <span>2. Otomatis saat Lunas (Midtrans)</span>
                    <CheckCheck className="h-3.5 w-3.5" />
                  </div>
                  <div className="whitespace-pre-wrap">
                    {`*KAWALDEAL STUDIO — PEMBAYARAN TERKONFIRMASI*\n\nYth. ${clientName || "[Nama Klien]"},\nPembayaran Anda untuk ${orderItem || "[Pesanan]"} sebesar ${formatIDR(totalIDR)} telah kami terima dan berstatus LUNAS.\n\nTerima kasih atas kerja samanya.`}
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
                Tercatat terpisah per klien di Proyek, Invoice &amp; Log
                Notifikasi.
              </span>
              <Button
                type="submit"
                variant="primary"
                disabled={createMutation.isPending}
              >
                <CalendarClock className="h-4 w-4" />
                {createMutation.isPending
                  ? "Menyimpan..."
                  : "Simpan & Setujui Jadwal"}
              </Button>
            </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Filter Tabs */}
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

      {/* Scheduled Billings Table */}
      {isLoading ? (
        <div className="rounded-xl border border-[#ECE8E4] bg-white p-6 text-center text-[13px] text-[#6B645E]">
          Memuat daftar jadwal tagihan...
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Belum ada jadwal tagihan"
          description="Tambahkan jadwal klien di form atas. AI akan mengirim invoice sesuai tanggal tagihan dan mengonfirmasi otomatis via WA setelah dibayar."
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
        <div className="overflow-x-auto rounded-xl border border-[#ECE8E4] bg-white">
          <table className="w-full min-w-[820px] border-collapse text-left text-sm">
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
                        <button
                          type="button"
                          onClick={() => deleteMutation.mutate(item.id)}
                          title="Hapus jadwal"
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6B645E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      </div>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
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
