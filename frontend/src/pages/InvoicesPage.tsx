import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { toast } from "sonner";
import { Check, Copy, Download, ExternalLink, FileText, Plus, Search } from "lucide-react";
import type { Row as ExcelRow } from "write-excel-file/browser";
import { api, type Invoice } from "@/lib/api";
import {
  cn,
  formatDateID,
  formatIDR,
  getDaysDeltaFromToday,
} from "@/lib/utils";
import {
  AnimatedIDR,
  Button,
  EmptyState,
  ErrorState,
  SegmentedTabs,
  StatusChip,
  TableSkeleton,
  type ChipTone,
} from "@/components/ui/primitives";

type InvoiceFilter = "all" | "unpaid" | "overdue" | "paid";

const PAGE_SIZE = 10;

interface InvoicesPageProps {
  onIssueInvoice: () => void;
  onRemindOverdue: (invoice: Invoice) => void;
}

export function InvoicesPage({
  onIssueInvoice,
  onRemindOverdue,
}: InvoicesPageProps) {
  const [filter, setFilter] = useState<InvoiceFilter>("all");
  const [localSearch, setLocalSearch] = useState("");
  const [page, setPage] = useState(1);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [isExporting, setIsExporting] = useState(false);

  const {
    data: invoices = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["invoices"],
    queryFn: () => api.listInvoices(),
  });

  const combinedSearch = localSearch.trim().toLowerCase();

  const kpi = useMemo(() => {
    const paid = invoices.filter((i) => i.status === "paid");
    const unpaid = invoices.filter((i) => i.status === "unpaid");
    const overdue = invoices.filter((i) => i.status === "overdue");
    return {
      paidSum: paid.reduce((s, i) => s + i.amount_idr, 0),
      paidCount: paid.length,
      unpaidSum: unpaid.reduce((s, i) => s + i.amount_idr, 0),
      unpaidCount: unpaid.length,
      overdueSum: overdue.reduce((s, i) => s + i.amount_idr, 0),
      overdueCount: overdue.length,
    };
  }, [invoices]);

  const filtered = useMemo(() => {
    return invoices.filter((inv) => {
      if (filter !== "all" && inv.status !== filter) return false;
      if (!combinedSearch) return true;
      return (
        inv.invoice_number.toLowerCase().includes(combinedSearch) ||
        (inv.client_name || "").toLowerCase().includes(combinedSearch) ||
        (inv.client_email || "").toLowerCase().includes(combinedSearch)
      );
    });
  }, [invoices, filter, combinedSearch]);

  const totalPages = Math.max(1, Math.ceil(filtered.length / PAGE_SIZE));
  const safePage = Math.min(page, totalPages);
  const pageItems = filtered.slice(
    (safePage - 1) * PAGE_SIZE,
    safePage * PAGE_SIZE
  );

  const handleCopyPaymentLink = async (inv: Invoice) => {
    if (!inv.payment_url) return;
    try {
      await navigator.clipboard.writeText(inv.payment_url);
      setCopiedId(inv.id);
      toast.success("Link pembayaran tersalin", {
        description: `Tautan Midtrans untuk ${inv.invoice_number} siap dikirim.`,
      });
      setTimeout(() => setCopiedId((prev) => (prev === inv.id ? null : prev)), 2000);
    } catch {
      window.open(inv.payment_url, "_blank", "noopener,noreferrer");
    }
  };

  const handleExportExcel = async () => {
    if (filtered.length === 0) {
      toast.info("Tidak ada data invoice untuk diekspor");
      return;
    }

    setIsExporting(true);
    try {
      const { default: writeXlsxFile } = await import(
        "write-excel-file/browser"
      );

      const filterLabel: Record<InvoiceFilter, string> = {
        all: "Semua Status",
        unpaid: "Belum Dibayar",
        overdue: "Jatuh Tempo",
        paid: "Lunas",
      };

      const statusMeta = (status: string) => {
        if (status === "paid") {
          return { label: "Lunas", color: "#047857", bg: "#ECFDF5" };
        }
        if (status === "overdue") {
          return { label: "Jatuh Tempo", color: "#B91C1C", bg: "#FEF2F2" };
        }
        return { label: "Belum Dibayar", color: "#B45309", bg: "#FFFBEB" };
      };

      const today = new Date().toISOString().slice(0, 10);
      const exportDateLabel = new Intl.DateTimeFormat("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      }).format(new Date());

      const totalAmount = filtered.reduce((s, inv) => s + inv.amount_idr, 0);
      const paidAmount = filtered
        .filter((inv) => inv.status === "paid")
        .reduce((s, inv) => s + inv.amount_idr, 0);

      const headerStyle = {
        fontWeight: "bold" as const,
        textColor: "#FFFFFF",
        backgroundColor: "#1D4ED8",
        borderColor: "#1E40AF",
        borderStyle: "thin" as const,
        alignVertical: "center" as const,
        height: 26,
      };

      const rows: ExcelRow[] = [
        // Row 1: Report Title
        [
          {
            value: "KawalDeal — Rekap Invoice & Pembayaran",
            type: String,
            columnSpan: 8,
            fontWeight: "bold",
            fontSize: 14,
            textColor: "#1D4ED8",
            backgroundColor: "#EFF6FF",
            alignVertical: "center",
            height: 30,
          },
          null,
          null,
          null,
          null,
          null,
          null,
          null,
        ],
        // Row 2: Export Metadata
        [
          {
            value: `Diekspor pada ${exportDateLabel}  •  Filter: ${filterLabel[filter]}  •  Jumlah: ${filtered.length} invoice`,
            type: String,
            columnSpan: 8,
            fontSize: 10,
            textColor: "#6B645E",
            alignVertical: "center",
            height: 20,
          },
          null,
          null,
          null,
          null,
          null,
          null,
          null,
        ],
        // Row 3: Spacer
        [],
        // Row 4: Table Headers
        [
          { value: "No", type: String, align: "center", ...headerStyle },
          { value: "Nomor Invoice", type: String, align: "left", ...headerStyle },
          { value: "Nama Klien", type: String, align: "left", ...headerStyle },
          { value: "Email Klien", type: String, align: "left", ...headerStyle },
          { value: "Nominal (Rp)", type: String, align: "right", ...headerStyle },
          { value: "Status", type: String, align: "center", ...headerStyle },
          { value: "Jatuh Tempo", type: String, align: "center", ...headerStyle },
          { value: "Tanggal Lunas", type: String, align: "center", ...headerStyle },
        ],
        // Data Rows
        ...filtered.map((inv, idx): ExcelRow => {
          const zebraBg = idx % 2 === 1 ? "#FAF8F5" : "#FFFFFF";
          const st = statusMeta(inv.status);
          const cellBorder = {
            borderColor: "#ECE8E4",
            borderStyle: "thin" as const,
            alignVertical: "center" as const,
            height: 22,
          };

          return [
            {
              value: idx + 1,
              type: Number,
              align: "center",
              textColor: "#6B645E",
              backgroundColor: zebraBg,
              ...cellBorder,
            },
            {
              value: inv.invoice_number,
              type: String,
              fontWeight: "bold",
              textColor: "#1C1917",
              backgroundColor: zebraBg,
              ...cellBorder,
            },
            {
              value: inv.client_name || "—",
              type: String,
              textColor: "#1C1917",
              backgroundColor: zebraBg,
              ...cellBorder,
            },
            {
              value: inv.client_email || "—",
              type: String,
              textColor: "#6B645E",
              backgroundColor: zebraBg,
              ...cellBorder,
            },
            {
              value: inv.amount_idr,
              type: Number,
              format: '"Rp "#,##0',
              align: "right",
              fontWeight: "bold",
              textColor: "#1C1917",
              backgroundColor: zebraBg,
              ...cellBorder,
            },
            {
              value: st.label,
              type: String,
              align: "center",
              fontWeight: "bold",
              textColor: st.color,
              backgroundColor: st.bg,
              ...cellBorder,
            },
            {
              value: formatDateID(inv.due_date),
              type: String,
              align: "center",
              textColor: "#1C1917",
              backgroundColor: zebraBg,
              ...cellBorder,
            },
            {
              value: inv.paid_at ? formatDateID(inv.paid_at) : "—",
              type: String,
              align: "center",
              textColor: inv.paid_at ? "#047857" : "#6B645E",
              backgroundColor: zebraBg,
              ...cellBorder,
            },
          ];
        }),
        // Summary Total Row
        [
          {
            value: `TOTAL (${filtered.length} Invoice)`,
            type: String,
            columnSpan: 4,
            align: "right",
            fontWeight: "bold",
            textColor: "#1C1917",
            backgroundColor: "#F5F3F0",
            topBorderColor: "#1C1917",
            topBorderStyle: "thin",
            bottomBorderColor: "#1C1917",
            bottomBorderStyle: "thin",
            alignVertical: "center",
            height: 26,
          },
          null,
          null,
          null,
          {
            value: totalAmount,
            type: Number,
            format: '"Rp "#,##0',
            align: "right",
            fontWeight: "bold",
            textColor: "#1D4ED8",
            backgroundColor: "#F5F3F0",
            topBorderColor: "#1C1917",
            topBorderStyle: "thin",
            bottomBorderColor: "#1C1917",
            bottomBorderStyle: "thin",
            alignVertical: "center",
            height: 26,
          },
          {
            value: `Lunas: ${formatIDR(paidAmount)}`,
            type: String,
            columnSpan: 3,
            align: "center",
            fontWeight: "bold",
            textColor: "#047857",
            backgroundColor: "#F5F3F0",
            topBorderColor: "#1C1917",
            topBorderStyle: "thin",
            bottomBorderColor: "#1C1917",
            bottomBorderStyle: "thin",
            alignVertical: "center",
            height: 26,
          },
          null,
          null,
        ],
      ];

      const fileName = `kawaldeal-invoices-${today}.xlsx`;
      await writeXlsxFile(
        rows,
        {
          sheet: "Rekap Invoice",
          orientation: "landscape",
          columns: [
            { width: 6 },
            { width: 20 },
            { width: 24 },
            { width: 28 },
            { width: 20 },
            { width: 16 },
            { width: 18 },
            { width: 18 },
          ],
        },
        {
          fontFamily: "Calibri",
          fontSize: 11,
        }
      ).toFile(fileName);

      toast.success(`Rekap Excel diunduh (${filtered.length} invoice)`, {
        description: `File ${fileName} siap dibuka rapi di Microsoft Excel & Google Sheets.`,
      });
    } catch (err) {
      toast.error("Gagal mengekspor Excel", {
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan saat membuat file.",
      });
    } finally {
      setIsExporting(false);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917]">
          Invoice &amp; Pembayaran
        </h1>
        <div className="flex flex-wrap items-center gap-2">
          <Button
            variant="secondary"
            disabled={filtered.length === 0 || isExporting}
            onClick={handleExportExcel}
          >
            <Download className="h-4 w-4" />
            {isExporting ? "Menyiapkan..." : "Export Excel"}
          </Button>
          <Button variant="primary" onClick={onIssueInvoice}>
            <Plus className="h-4 w-4" />
            Terbitkan invoice
          </Button>
        </div>
      </div>

      {/* 3-Column KPI Grid */}
      <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
        <div className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white px-[18px] py-3.5">
          <div className="text-[13px] font-medium text-[#6B645E]">
            Sudah dibayar
          </div>
          <div className="font-display mt-1 text-2xl font-semibold text-[#1C1917] tabular-nums">
            <AnimatedIDR value={kpi.paidSum} />
          </div>
          <div className="mt-1 text-xs text-[#6B645E]">
            {kpi.paidCount} invoice
          </div>
        </div>

        <div className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white px-[18px] py-3.5">
          <div className="text-[13px] font-medium text-[#6B645E]">
            Menunggu bayar
          </div>
          <div className="font-display mt-1 text-2xl font-semibold text-[#1C1917] tabular-nums">
            <AnimatedIDR value={kpi.unpaidSum} />
          </div>
          <div className="mt-1 text-xs text-[#6B645E]">
            {kpi.unpaidCount} invoice aktif
          </div>
        </div>

        <div className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white px-[18px] py-3.5">
          <div className="text-[13px] font-medium text-[#6B645E]">
            Jatuh tempo
          </div>
          <div
            className={cn(
              "font-display mt-1 text-2xl font-semibold tabular-nums",
              kpi.overdueCount > 0 ? "text-[#B91C1C]" : "text-[#1C1917]"
            )}
          >
            <AnimatedIDR value={kpi.overdueSum} />
          </div>
          <div
            className={cn(
              "mt-1 text-xs",
              kpi.overdueCount > 0 ? "text-[#B91C1C]" : "text-[#6B645E]"
            )}
          >
            {kpi.overdueCount > 0
              ? `${kpi.overdueCount} invoice terlambat`
              : "Tidak ada yang terlambat"}
          </div>
        </div>
      </section>

      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={filter}
          onChange={(v) => {
            setFilter(v);
            setPage(1);
          }}
          options={[
            { value: "all", label: "Semua", count: invoices.length },
            { value: "unpaid", label: "Belum dibayar", count: kpi.unpaidCount },
            { value: "overdue", label: "Jatuh tempo", count: kpi.overdueCount },
            { value: "paid", label: "Lunas", count: kpi.paidCount },
          ]}
        />

        <label className="relative w-full sm:w-[300px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B645E]" />
          <input
            type="search"
            value={localSearch}
            onChange={(e) => {
              setLocalSearch(e.target.value);
              setPage(1);
            }}
            placeholder="Cari nomor invoice atau klien"
            aria-label="Cari nomor invoice atau klien"
            className="kd-input h-[38px] w-full pl-9 pr-3 text-[13px] placeholder:text-[#6B645E]"
          />
        </label>
      </div>

      {/* Table */}
      {isLoading ? (
        <TableSkeleton rows={4} cols={6} />
      ) : isError ? (
        <ErrorState
          title="Gagal memuat daftar invoice"
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada invoice yang cocok"
          description="Ubah filter pencarian atau terbitkan invoice baru lewat AI Agent."
        />
      ) : (
        <>
          {/* Mobile Card List (< md, zero horizontal scroll) */}
          <div className="space-y-3 md:hidden">
            {pageItems.map((inv) => {
              const statusMeta = getInvoiceStatusMeta(inv.status);
              const delta = getDaysDeltaFromToday(inv.due_date);

              return (
                <article
                  key={`m-${inv.id}`}
                  className="rounded-xl border border-[#ECE8E4] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-mono-code text-xs font-semibold text-[#1C1917]">
                      {inv.invoice_number}
                    </span>
                    <StatusChip tone={statusMeta.tone}>
                      {statusMeta.label}
                    </StatusChip>
                  </div>

                  <div className="mt-2 flex items-baseline justify-between gap-2">
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#1C1917]">
                        {inv.client_name || "Klien"}
                      </div>
                      <div className="truncate text-xs text-[#6B645E]">
                        {inv.client_email || "—"}
                      </div>
                    </div>
                    <div className="font-display shrink-0 text-base font-bold text-[#1C1917] tabular-nums">
                      {formatIDR(inv.amount_idr)}
                    </div>
                  </div>

                  <div className="mt-2.5 flex flex-wrap items-center justify-between gap-1 text-xs text-[#6B645E]">
                    <span>Jatuh tempo: {formatDateID(inv.due_date)}</span>
                    {inv.status === "paid" && inv.paid_at ? (
                      <span className="font-medium text-[#047857]">
                        Dibayar {formatDateID(inv.paid_at)}
                      </span>
                    ) : delta !== null && delta < 0 ? (
                      <span className="font-medium text-[#B91C1C]">
                        Telat {Math.abs(delta)} hari
                      </span>
                    ) : delta !== null && delta >= 0 ? (
                      <span>
                        {delta === 0 ? "Hari ini" : `${delta} hari lagi`}
                      </span>
                    ) : null}
                  </div>

                  <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-[#ECE8E4] pt-2.5 text-xs font-semibold">
                    {inv.status === "overdue" && (
                      <button
                        type="button"
                        onClick={() => onRemindOverdue(inv)}
                        className="text-[#1D4ED8] hover:underline"
                      >
                        Kirim pengingat
                      </button>
                    )}

                    {inv.status !== "paid" && inv.payment_url && (
                      <>
                        <button
                          type="button"
                          onClick={() => handleCopyPaymentLink(inv)}
                          className="inline-flex items-center gap-1 text-[#1D4ED8]"
                        >
                          {copiedId === inv.id ? (
                            <>
                              <Check className="h-3.5 w-3.5 text-[#047857]" />
                              <span className="text-[#047857]">Tersalin</span>
                            </>
                          ) : (
                            <>
                              <Copy className="h-3.5 w-3.5" />
                              Salin link
                            </>
                          )}
                        </button>
                        <a
                          href={inv.payment_url}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex items-center gap-1 text-[#1D4ED8]"
                        >
                          Bayar
                          <ExternalLink className="h-3 w-3" />
                        </a>
                      </>
                    )}

                    {inv.pdf_url && (
                      <a
                        href={inv.pdf_url}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 text-[#1C1917]"
                      >
                        <FileText className="h-3.5 w-3.5 text-[#6B645E]" />
                        Unduh PDF
                      </a>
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
                  <th className="px-4 py-2.5">No. invoice</th>
                  <th className="px-4 py-2.5">Klien</th>
                  <th className="px-4 py-2.5">Jatuh tempo</th>
                  <th className="px-4 py-2.5 text-right">Nominal</th>
                  <th className="px-4 py-2.5">Status</th>
                  <th className="px-4 py-2.5">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE8E4]">
                {pageItems.map((inv) => {
                  const statusMeta = getInvoiceStatusMeta(inv.status);
                  const delta = getDaysDeltaFromToday(inv.due_date);

                  return (
                    <tr key={inv.id} className="hover:bg-[#F5F3F0]/50">
                      <td className="font-mono-code px-4 py-3 text-[12.5px] font-medium text-[#1C1917]">
                        {inv.invoice_number}
                      </td>
                      <td className="px-4 py-3">
                        <div className="font-medium text-[#1C1917]">
                          {inv.client_name || "Klien"}
                        </div>
                        <div className="text-xs text-[#6B645E]">
                          {inv.client_email || "—"}
                        </div>
                      </td>
                      <td className="px-4 py-3">
                        <div className="text-[#1C1917]">
                          {formatDateID(inv.due_date)}
                        </div>
                        {inv.status === "paid" && inv.paid_at ? (
                          <div className="text-xs text-[#047857]">
                            Dibayar {formatDateID(inv.paid_at)}
                          </div>
                        ) : delta !== null && delta < 0 ? (
                          <div className="text-xs font-medium text-[#B91C1C]">
                            Telat {Math.abs(delta)} hari
                          </div>
                        ) : delta !== null && delta >= 0 ? (
                          <div className="text-xs text-[#6B645E]">
                            {delta === 0 ? "Hari ini" : `${delta} hari lagi`}
                          </div>
                        ) : null}
                      </td>
                      <td className="px-4 py-3 text-right font-semibold text-[#1C1917] tabular-nums">
                        {formatIDR(inv.amount_idr)}
                      </td>
                      <td className="px-4 py-3">
                        <StatusChip tone={statusMeta.tone}>
                          {statusMeta.label}
                        </StatusChip>
                      </td>
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[13px] font-medium">
                          {inv.status === "overdue" && (
                            <button
                              type="button"
                              onClick={() => onRemindOverdue(inv)}
                              className="text-[#1D4ED8] hover:underline"
                            >
                              Kirim pengingat
                            </button>
                          )}

                          {inv.status !== "paid" && inv.payment_url && (
                            <>
                              <button
                                type="button"
                                onClick={() => handleCopyPaymentLink(inv)}
                                className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                              >
                                {copiedId === inv.id ? (
                                  <>
                                    <Check className="h-3.5 w-3.5 text-[#047857]" />
                                    <span className="text-[#047857]">
                                      Link tersalin
                                    </span>
                                  </>
                                ) : (
                                  <>
                                    <Copy className="h-3.5 w-3.5" />
                                    Salin link bayar
                                  </>
                                )}
                              </button>
                              <a
                                href={inv.payment_url}
                                target="_blank"
                                rel="noreferrer"
                                className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                              >
                                Bayar
                                <ExternalLink className="h-3 w-3" />
                              </a>
                            </>
                          )}

                          {inv.pdf_url ? (
                            <a
                              href={inv.pdf_url}
                              target="_blank"
                              rel="noreferrer"
                              className="inline-flex items-center gap-1 text-[#1C1917] hover:underline"
                            >
                              <FileText className="h-3.5 w-3.5 text-[#6B645E]" />
                              Unduh PDF
                            </a>
                          ) : (
                            inv.status === "paid" && (
                              <span className="text-xs text-[#6B645E]">—</span>
                            )
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Pagination Footer */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px] text-[#6B645E]">
            <span>
              Menampilkan {(safePage - 1) * PAGE_SIZE + 1}–
              {Math.min(safePage * PAGE_SIZE, filtered.length)} dari{" "}
              {filtered.length} invoice
            </span>
            <div className="flex items-center gap-1.5">
              <Button
                size="sm"
                variant="secondary"
                disabled={safePage <= 1}
                onClick={() => setPage((p) => Math.max(1, p - 1))}
              >
                Sebelumnya
              </Button>
              <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-lg bg-[#EFF6FF] px-2.5 text-[13px] font-semibold text-[#1D4ED8] tabular-nums">
                {safePage}
              </span>
              <Button
                size="sm"
                variant="secondary"
                disabled={safePage >= totalPages}
                onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
              >
                Berikutnya
              </Button>
            </div>
          </div>
        </>
      )}
    </div>
  );
}

function getInvoiceStatusMeta(status: string): {
  label: string;
  tone: ChipTone;
} {
  switch (status) {
    case "paid":
      return { label: "Lunas", tone: "success" };
    case "overdue":
      return { label: "Jatuh tempo", tone: "danger" };
    default:
      return { label: "Belum dibayar", tone: "warning" };
  }
}
