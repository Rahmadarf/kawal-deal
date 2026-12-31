import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Mail, MessageSquare, Search } from "lucide-react";
import { api, type NotificationLog } from "@/lib/api";
import { cn, formatDateTimeWIB } from "@/lib/utils";
import {
  EmptyState,
  ErrorState,
  SegmentedTabs,
  StatusChip,
  TableSkeleton,
} from "@/components/ui/primitives";

type ChannelFilter = "all" | "email" | "whatsapp";
type StatusFilter = "all" | "sent" | "failed";

export function NotificationsPage() {
  const [channelFilter, setChannelFilter] = useState<ChannelFilter>("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const {
    data: logs = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["notifications"],
    queryFn: () => api.listNotifications(),
  });

  const failedCount = useMemo(
    () => logs.filter((l) => l.status === "failed").length,
    [logs]
  );

  const emailCount = useMemo(
    () => logs.filter((l) => l.channel === "email").length,
    [logs]
  );

  const waCount = useMemo(
    () => logs.filter((l) => l.channel === "whatsapp").length,
    [logs]
  );

  const q = searchQuery.trim().toLowerCase();

  const filtered = useMemo(() => {
    return logs.filter((log) => {
      if (channelFilter !== "all" && log.channel !== channelFilter) return false;
      if (statusFilter !== "all" && log.status !== statusFilter) return false;
      if (!q) return true;
      return (
        log.recipient.toLowerCase().includes(q) ||
        (log.client_name || "").toLowerCase().includes(q) ||
        (log.subject || "").toLowerCase().includes(q) ||
        log.message_body.toLowerCase().includes(q)
      );
    });
  }, [logs, channelFilter, statusFilter, q]);

  const selectedLog: NotificationLog | null = useMemo(() => {
    if (filtered.length === 0) return null;
    return filtered.find((l) => l.id === selectedId) || filtered[0];
  }, [filtered, selectedId]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917]">
          Log Notifikasi
        </h1>
        {failedCount > 0 && (
          <StatusChip tone="danger">
            {failedCount} gagal terkirim
          </StatusChip>
        )}
      </div>

      {/* Dual Filter Bar & Local Search */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex min-w-0 flex-wrap items-center gap-x-3 gap-y-2">
          <SegmentedTabs
            className="max-w-full shrink-0"
            value={channelFilter}
            onChange={setChannelFilter}
            options={[
              { value: "all", label: "Semua", count: logs.length },
              { value: "email", label: "Email", count: emailCount },
              { value: "whatsapp", label: "WhatsApp", count: waCount },
            ]}
          />
          <SegmentedTabs
            className="max-w-full shrink-0"
            value={statusFilter}
            onChange={setStatusFilter}
            options={[
              { value: "all", label: "Semua status" },
              { value: "sent", label: "Terkirim" },
              { value: "failed", label: "Gagal" },
            ]}
          />
        </div>

        <label className="relative w-full sm:w-[260px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B645E]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari penerima atau isi pesan"
            aria-label="Cari notifikasi"
            className="kd-input h-[38px] w-full pl-9 pr-3 text-[13px] placeholder:text-[#6B645E]"
          />
        </label>
      </div>

      {isLoading ? (
        <TableSkeleton rows={4} cols={4} />
      ) : isError ? (
        <ErrorState
          title="Gagal memuat riwayat notifikasi"
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title="Tidak ada notifikasi yang cocok"
          description="Setiap Email (Resend) dan WhatsApp (Fonnte) yang dikirim setelah Approval Gate akan tercatat otomatis di sini."
        />
      ) : (
        <div className="grid items-start gap-4 lg:grid-cols-12">
          {/* Left Table (no horizontal scroll — responsive columns fit cleanly) */}
          <div className="overflow-hidden rounded-xl border border-[#ECE8E4] bg-white lg:col-span-7">
            <table className="w-full table-fixed border-collapse text-left text-[13px]">
              <thead>
                <tr className="border-b border-[#ECE8E4] bg-[#F5F3F0] text-xs font-semibold text-[#6B645E]">
                  <th className="w-[24%] px-3 py-2.5">Waktu &amp; Kanal</th>
                  <th className="w-[28%] px-3 py-2.5">Penerima</th>
                  <th className="w-[32%] px-3 py-2.5">Pesan</th>
                  <th className="w-[16%] px-3 py-2.5 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE8E4]">
                {filtered.map((item) => {
                  const isSelected = selectedLog?.id === item.id;
                  const isEmail = item.channel === "email";

                  return (
                    <tr
                      key={item.id}
                      onClick={() => setSelectedId(item.id)}
                      className={cn(
                        "cursor-pointer transition-colors",
                        isSelected ? "bg-[#EFF6FF]" : "hover:bg-[#F5F3F0]/60"
                      )}
                    >
                      <td className="px-3 py-3 align-top">
                        <div className="inline-flex items-center gap-1 font-semibold text-[#1C1917]">
                          {isEmail ? (
                            <Mail className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                          ) : (
                            <MessageSquare className="h-3.5 w-3.5 shrink-0 text-[#047857]" />
                          )}
                          <span>{isEmail ? "Email" : "WA"}</span>
                        </div>
                        <div className="mt-0.5 truncate text-[11px] text-[#6B645E] tabular-nums">
                          {formatDateTimeWIB(item.created_at)}
                        </div>
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div className="truncate font-medium text-[#1C1917]" title={item.recipient}>
                          {item.recipient}
                        </div>
                        {item.client_name && (
                          <div className="truncate text-xs text-[#6B645E]">
                            {item.client_name}
                          </div>
                        )}
                      </td>
                      <td className="px-3 py-3 align-top">
                        <div
                          className="line-clamp-2 text-xs leading-snug text-[#1C1917]"
                          title={item.subject || item.message_body}
                        >
                          {item.subject || item.message_body}
                        </div>
                      </td>
                      <td className="px-3 py-3 text-right align-top">
                        <StatusChip
                          tone={item.status === "sent" ? "success" : "danger"}
                        >
                          {item.status === "sent" ? "Terkirim" : "Gagal"}
                        </StatusChip>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          {/* Right Detail Aside */}
          {selectedLog && (
            <motion.aside
              key={selectedLog.id}
              initial={{ opacity: 0, y: 4 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="rounded-xl border border-[#ECE8E4] bg-white p-5 lg:col-span-5"
            >
              <div className="flex items-start justify-between gap-2">
                <h2 className="text-base font-semibold text-[#1C1917]">
                  {selectedLog.subject ||
                    (selectedLog.channel === "whatsapp"
                      ? "Pesan WhatsApp"
                      : "Email Notifikasi")}
                </h2>
                <StatusChip
                  tone={selectedLog.status === "sent" ? "success" : "danger"}
                >
                  {selectedLog.status === "sent" ? "Terkirim" : "Gagal"}
                </StatusChip>
              </div>

              {selectedLog.status === "failed" && (
                <div className="mt-3 rounded-lg border border-[#F6CFCF] bg-[#FEF2F2] px-3 py-2.5 text-[13px] text-[#B91C1C]">
                  Gagal dikirim:{" "}
                  {selectedLog.error_message ||
                    "Terjadi kendala pada penyedia pengiriman."}
                </div>
              )}

              <dl className="mt-4 grid grid-cols-2 gap-3 text-[13px]">
                <div>
                  <dt className="text-xs font-medium text-[#6B645E]">Kanal</dt>
                  <dd className="mt-0.5 font-medium text-[#1C1917]">
                    {selectedLog.channel === "email"
                      ? "Email (Resend)"
                      : "WhatsApp (Fonnte)"}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#6B645E]">Waktu</dt>
                  <dd className="mt-0.5 font-medium text-[#1C1917] tabular-nums">
                    {formatDateTimeWIB(selectedLog.created_at)}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#6B645E]">
                    Penerima
                  </dt>
                  <dd className="mt-0.5 break-all font-medium text-[#1C1917]">
                    {selectedLog.recipient}
                  </dd>
                </div>
                <div>
                  <dt className="text-xs font-medium text-[#6B645E]">
                    ID penyedia
                  </dt>
                  <dd className="font-mono-code mt-0.5 break-all text-xs text-[#1C1917]">
                    {selectedLog.provider_ref || "—"}
                  </dd>
                </div>
              </dl>

              <div className="mt-4">
                <div className="mb-1.5 text-xs font-medium text-[#6B645E]">
                  Isi pesan
                </div>
                <div className="whitespace-pre-wrap rounded-lg bg-[#F5F3F0] p-3.5 text-[13px] leading-relaxed text-[#1C1917]">
                  {selectedLog.message_body}
                </div>
              </div>
            </motion.aside>
          )}
        </div>
      )}
    </div>
  );
}
