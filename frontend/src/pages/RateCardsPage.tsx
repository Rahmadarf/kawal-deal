import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { AlertTriangle, Plus, Search, Trash2 } from "lucide-react";
import { api } from "@/lib/api";
import {
  cn,
  formatIDR,
  formatPhoneID,
  getInitials,
} from "@/lib/utils";
import {
  Button,
  CurrencyInput,
  EmptyState,
  ErrorState,
  SegmentedTabs,
  TableSkeleton,
} from "@/components/ui/primitives";

type TabKey = "rate-cards" | "clients";

const UNIT_OPTIONS = [
  { value: "project", label: "per proyek" },
  { value: "modul", label: "per modul" },
  { value: "bulan", label: "per bulan" },
  { value: "jam", label: "per jam" },
];

export function RateCardsPage() {
  const queryClient = useQueryClient();
  const [tab, setTab] = useState<TabKey>("rate-cards");
  const [searchQuery, setSearchQuery] = useState("");
  const [showAddForm, setShowAddForm] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [clientToDelete, setClientToDelete] = useState<{
    id: string;
    name: string;
    email: string;
    projectCount: number;
    openAmount: number;
  } | null>(null);

  const [serviceName, setServiceName] = useState("");
  const [unit, setUnit] = useState("project");
  const [rateIDR, setRateIDR] = useState<number>(0);
  const [description, setDescription] = useState("");
  const [formError, setFormError] = useState<string | null>(null);

  const {
    data: rateCards = [],
    isLoading: loadingRates,
    isError: errorRates,
    isFetching: fetchingRates,
    refetch: refetchRates,
  } = useQuery({
    queryKey: ["rate-cards"],
    queryFn: api.listRateCards,
  });

  const {
    data: rawClients = [],
    isLoading: loadingClients,
    isError: errorClients,
    isFetching: fetchingClients,
    refetch: refetchClients,
  } = useQuery({
    queryKey: ["clients"],
    queryFn: api.listClients,
  });

  const { data: projects = [] } = useQuery({
    queryKey: ["projects"],
    queryFn: api.listProjects,
  });

  const { data: invoices = [] } = useQuery({
    queryKey: ["invoices"],
    queryFn: () => api.listInvoices(),
  });

  const createMutation = useMutation({
    mutationFn: api.createRateCard,
    onSuccess: (created) => {
      queryClient.invalidateQueries({ queryKey: ["rate-cards"] });
      toast.success("Layanan ditambahkan", {
        description: `${created.service_name} (${formatIDR(created.rate_idr)}) tersimpan di rate card.`,
      });
      setServiceName("");
      setUnit("project");
      setRateIDR(0);
      setDescription("");
      setFormError(null);
      setShowAddForm(false);
    },
    onError: (err) => {
      const msg =
        err instanceof Error ? err.message : "Gagal menyimpan layanan.";
      setFormError(msg);
      toast.error("Gagal menyimpan layanan", { description: msg });
    },
  });

  const deleteMutation = useMutation({
    mutationFn: api.deleteRateCard,
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ["rate-cards"] });
      toast.info("Layanan dihapus dari rate card");
    },
    onError: (err) => {
      toast.error("Gagal menghapus layanan", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const deleteClientMutation = useMutation({
    mutationFn: (id: string) => api.deleteClient(id),
    onSuccess: () => {
      const deletedName = clientToDelete?.name || "Klien";
      setClientToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["clients"] });
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      toast.success("Klien berhasil dihapus", {
        description: `${deletedName} beserta proyek & invoice terkait telah dihapus.`,
      });
    },
    onError: (err) => {
      toast.error("Gagal menghapus klien", {
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan saat menghapus.",
      });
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

  const handleCreate = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmedName = serviceName.trim();
    if (!trimmedName) {
      setFormError("Nama layanan wajib diisi.");
      return;
    }
    if (rateIDR <= 0) {
      setFormError("Masukkan tarif lebih dari Rp0 (contoh: 1500000).");
      return;
    }
    createMutation.mutate({
      service_name: trimmedName,
      unit,
      rate_idr: rateIDR,
      description: description.trim(),
    });
  };

  // Use GET /api/clients as source of truth and enrich with project & invoice stats
  const clients = useMemo(() => {
    const projectCounts = new Map<string, number>();
    for (const p of projects) {
      projectCounts.set(p.client_id, (projectCounts.get(p.client_id) || 0) + 1);
    }

    const invoiceStats = new Map<
      string,
      { openAmount: number; hasOverdue: boolean; phone: string }
    >();
    for (const inv of invoices) {
      const prev = invoiceStats.get(inv.client_id) || {
        openAmount: 0,
        hasOverdue: false,
        phone: "",
      };
      if (inv.client_phone) prev.phone = inv.client_phone;
      if (inv.status !== "paid") prev.openAmount += inv.amount_idr;
      if (inv.status === "overdue") prev.hasOverdue = true;
      invoiceStats.set(inv.client_id, prev);
    }

    return rawClients.map((c) => {
      const invStat = invoiceStats.get(c.id);
      return {
        id: c.id,
        name: c.name,
        company: c.company || "",
        email: c.email || "—",
        phone: c.phone || invStat?.phone || "",
        projectCount: projectCounts.get(c.id) || 0,
        openAmount: invStat?.openAmount || 0,
        hasOverdue: invStat?.hasOverdue || false,
      };
    });
  }, [rawClients, projects, invoices]);

  const q = searchQuery.trim().toLowerCase();
  const filteredRates = useMemo(() => {
    if (!q) return rateCards;
    return rateCards.filter(
      (rc) =>
        rc.service_name.toLowerCase().includes(q) ||
        rc.description.toLowerCase().includes(q) ||
        rc.unit.toLowerCase().includes(q)
    );
  }, [rateCards, q]);

  const filteredClients = useMemo(() => {
    if (!q) return clients;
    return clients.filter(
      (c) =>
        c.name.toLowerCase().includes(q) ||
        c.email.toLowerCase().includes(q) ||
        c.phone.toLowerCase().includes(q)
    );
  }, [clients, q]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917]">
          Rate Card &amp; Klien
        </h1>
        {tab === "rate-cards" && (
          <Button
            variant="primary"
            onClick={() => setShowAddForm((prev) => !prev)}
          >
            <Plus className="h-4 w-4" />
            Tambah layanan
          </Button>
        )}
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={tab}
          onChange={setTab}
          options={[
            { value: "rate-cards", label: "Rate card", count: rateCards.length },
            { value: "clients", label: "Klien", count: clients.length },
          ]}
        />

        <label className="relative w-full sm:w-[280px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B645E]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              tab === "rate-cards" ? "Cari layanan atau deskripsi" : "Cari nama atau email klien"
            }
            aria-label="Cari rate card atau klien"
            className="kd-input h-[38px] w-full pl-9 pr-3 text-[13px] placeholder:text-[#6B645E]"
          />
        </label>
      </div>

      {/* Inline Add Service Form */}
      <AnimatePresence>
        {tab === "rate-cards" && showAddForm && (
          <motion.form
            initial={{ opacity: 0, y: -6 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            onSubmit={handleCreate}
            className="kd-form-shadow rounded-xl border border-[#BFDBFE] bg-white p-5"
          >
          <h2 className="text-sm font-semibold text-[#1C1917]">Layanan baru</h2>

          <div className="mt-3 grid items-end gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div className="min-w-0">
              <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                Nama layanan
              </label>
              <input
                type="text"
                value={serviceName}
                onChange={(e) => setServiceName(e.target.value)}
                placeholder="Contoh: Maintenance bulanan"
                className="kd-input h-9 w-full px-3 text-sm"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                Satuan
              </label>
              <select
                value={unit}
                onChange={(e) => setUnit(e.target.value)}
                className="kd-input h-9 w-full px-2.5 text-sm"
              >
                {UNIT_OPTIONS.map((opt) => (
                  <option key={opt.value} value={opt.value}>
                    {opt.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="min-w-0">
              <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                Tarif (Rp)
              </label>
              <CurrencyInput
                value={rateIDR}
                onChange={setRateIDR}
                placeholder="1.500.000"
                ariaLabel="Tarif layanan"
                align="left"
                className="h-9"
              />
            </div>

            <div className="min-w-0">
              <label className="mb-1 block truncate text-[13px] font-medium text-[#6B645E]">
                Deskripsi
              </label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="Cakupan singkat layanan"
                className="kd-input h-9 w-full px-3 text-sm"
              />
            </div>
          </div>

          {formError && (
            <p className="mt-2.5 text-xs font-medium text-[#B91C1C]">
              {formError}
            </p>
          )}

          <div className="mt-4 flex items-center gap-2">
            <Button
              type="submit"
              variant="primary"
              size="sm"
              disabled={createMutation.isPending}
            >
              {createMutation.isPending ? "Menyimpan..." : "Simpan layanan"}
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={() => {
                setShowAddForm(false);
                setFormError(null);
              }}
            >
              Batal
            </Button>
          </div>
          </motion.form>
        )}
      </AnimatePresence>

      {/* Tab 1: Rate Card Table */}
      {tab === "rate-cards" ? (
        loadingRates ? (
          <TableSkeleton rows={4} cols={5} />
        ) : errorRates ? (
          <ErrorState
            title="Gagal memuat daftar rate card"
            onRetry={() => refetchRates()}
            isRetrying={fetchingRates}
          />
        ) : filteredRates.length === 0 ? (
          <EmptyState
            title="Belum ada rate card"
            description="Tambahkan daftar layanan dan tarif acuan agar AI Agent dapat menghitung estimasi quotation secara otomatis."
            action={
              <Button
                variant="primary"
                size="sm"
                onClick={() => setShowAddForm(true)}
              >
                Tambah layanan
              </Button>
            }
          />
        ) : (
          <>
            {/* Mobile Rate Card List (< md) */}
            <div className="space-y-3 md:hidden">
              {filteredRates.map((rc) => (
                <article
                  key={`m-${rc.id}`}
                  className="rounded-xl border border-[#ECE8E4] bg-white p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="text-sm font-semibold text-[#1C1917]">
                        {rc.service_name}
                      </div>
                      <div className="text-xs text-[#6B645E]">
                        {formatUnitLabel(rc.unit)}
                      </div>
                    </div>
                    <div className="font-display shrink-0 text-base font-bold text-[#1C1917] tabular-nums">
                      {formatIDR(rc.rate_idr)}
                    </div>
                  </div>
                  {rc.description && (
                    <p className="mt-2 text-xs leading-relaxed text-[#6B645E]">
                      {rc.description}
                    </p>
                  )}
                  <div className="mt-3 flex justify-end border-t border-[#ECE8E4] pt-2.5">
                    {confirmDeleteId === rc.id ? (
                      <button
                        type="button"
                        disabled={deleteMutation.isPending}
                        onClick={() => handleDeleteClick(rc.id)}
                        className="inline-flex h-7 items-center rounded-md border border-[#F6CFCF] bg-[#FEF2F2] px-2.5 text-xs font-semibold text-[#B91C1C]"
                      >
                        Hapus?
                      </button>
                    ) : (
                      <button
                        type="button"
                        disabled={deleteMutation.isPending}
                        onClick={() => handleDeleteClick(rc.id)}
                        className="inline-flex items-center gap-1 rounded-md border border-[#ECE8E4] px-2.5 py-1 text-xs font-semibold text-[#6B645E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                        Hapus
                      </button>
                    )}
                  </div>
                </article>
              ))}
            </div>

            {/* Desktop Rate Card Table (md+) */}
            <div className="hidden overflow-hidden rounded-xl border border-[#ECE8E4] bg-white md:block">
              <table className="w-full border-collapse text-left text-sm">
              <thead>
                <tr className="border-b border-[#ECE8E4] bg-[#F5F3F0] text-xs font-semibold text-[#6B645E]">
                  <th className="w-[28%] px-4 py-2.5">Layanan</th>
                  <th className="w-[14%] px-4 py-2.5">Satuan</th>
                  <th className="w-[16%] px-4 py-2.5 text-right">Tarif</th>
                  <th className="w-[34%] px-4 py-2.5">Deskripsi</th>
                  <th className="w-[8%] px-4 py-2.5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#ECE8E4]">
                {filteredRates.map((rc) => (
                  <tr key={rc.id} className="hover:bg-[#F5F3F0]/50">
                    <td className="px-4 py-3 font-medium text-[#1C1917]">
                      {rc.service_name}
                    </td>
                    <td className="px-4 py-3 text-[#6B645E]">
                      {formatUnitLabel(rc.unit)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-[#1C1917] tabular-nums">
                      {formatIDR(rc.rate_idr)}
                    </td>
                    <td className="px-4 py-3 text-[#6B645E]">
                      {rc.description || "—"}
                    </td>
                    <td className="px-4 py-3 text-right">
                      {confirmDeleteId === rc.id ? (
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => handleDeleteClick(rc.id)}
                          className="inline-flex h-7 items-center rounded-md border border-[#F6CFCF] bg-[#FEF2F2] px-2 text-xs font-semibold text-[#B91C1C] transition-colors hover:bg-[#FEE2E2]"
                        >
                          Hapus?
                        </button>
                      ) : (
                        <button
                          type="button"
                          disabled={deleteMutation.isPending}
                          onClick={() => handleDeleteClick(rc.id)}
                          title="Hapus layanan"
                          aria-label={`Hapus ${rc.service_name}`}
                          className="inline-flex h-8 w-8 items-center justify-center rounded-md text-[#6B645E] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                        >
                          <Trash2 className="h-4 w-4" />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            </div>
          </>
        )
      ) : loadingClients ? (
        <TableSkeleton rows={4} />
      ) : errorClients ? (
        <ErrorState
          title="Gagal memuat daftar klien"
          onRetry={() => refetchClients()}
          isRetrying={fetchingClients}
        />
      ) : filteredClients.length === 0 ? (
        <EmptyState
          title="Belum ada data klien"
          description="Klien akan muncul otomatis setelah ada proyek atau invoice yang terdaftar."
        />
      ) : (
        <>
          {/* Mobile Client List (< md) */}
          <div className="space-y-3 md:hidden">
            {filteredClients.map((c) => (
              <article
                key={`m-${c.id}`}
                className="rounded-xl border border-[#ECE8E4] bg-white p-4"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex min-w-0 items-center gap-2.5">
                    <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8]">
                      {getInitials(c.name)}
                    </span>
                    <div className="min-w-0">
                      <div className="truncate text-sm font-semibold text-[#1C1917]">
                        {c.name}
                      </div>
                      <div className="truncate text-xs text-[#6B645E]">
                        {c.email}
                      </div>
                    </div>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    <span className="text-xs font-medium text-[#6B645E] tabular-nums">
                      {c.projectCount} proyek
                    </span>
                    <button
                      type="button"
                      onClick={() => setClientToDelete(c)}
                      title={`Hapus klien ${c.name}`}
                      aria-label={`Hapus klien ${c.name}`}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg text-[#6B645E] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                </div>

                <div className="mt-3 flex items-end justify-between gap-2 border-t border-[#ECE8E4] pt-2.5 text-xs">
                  <div>
                    <div className="text-[#6B645E]">WhatsApp</div>
                    <div className="mt-0.5 font-medium text-[#1C1917] tabular-nums">
                      {formatPhoneID(c.phone)}
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[#6B645E]">Tagihan terbuka</div>
                    <div
                      className={cn(
                        "font-display mt-0.5 text-sm font-bold tabular-nums",
                        c.hasOverdue ? "text-[#B91C1C]" : "text-[#1C1917]"
                      )}
                    >
                      {formatIDR(c.openAmount)}
                    </div>
                  </div>
                </div>
              </article>
            ))}
          </div>

          {/* Desktop Client Table (md+) */}
          <div className="hidden overflow-hidden rounded-xl border border-[#ECE8E4] bg-white md:block">
            <table className="w-full border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#ECE8E4] bg-[#F5F3F0] text-xs font-semibold text-[#6B645E]">
                <th className="px-4 py-2.5">Nama</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">WhatsApp</th>
                <th className="px-4 py-2.5">Proyek</th>
                <th className="px-4 py-2.5 text-right">Tagihan terbuka</th>
                <th className="px-4 py-2.5 text-right">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8E4]">
              {filteredClients.map((c) => (
                <tr key={c.id} className="hover:bg-[#F5F3F0]/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8]">
                        {getInitials(c.name)}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-[#1C1917]">
                          {c.name}
                        </div>
                        {c.company && (
                          <div className="truncate text-xs text-[#6B645E]">
                            {c.company}
                          </div>
                        )}
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-[#6B645E]">{c.email}</td>
                  <td className="px-4 py-3 text-[#6B645E] tabular-nums">
                    {formatPhoneID(c.phone)}
                  </td>
                  <td className="px-4 py-3 text-[#1C1917] tabular-nums">
                    {c.projectCount} proyek
                  </td>
                  <td className="px-4 py-3 text-right">
                    <div
                      className={cn(
                        "font-semibold tabular-nums",
                        c.hasOverdue ? "text-[#B91C1C]" : "text-[#1C1917]"
                      )}
                    >
                      {formatIDR(c.openAmount)}
                    </div>
                    {c.hasOverdue && (
                      <div className="text-xs font-medium text-[#B91C1C]">
                        Ada tagihan jatuh tempo
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3 text-right">
                    <button
                      type="button"
                      onClick={() => setClientToDelete(c)}
                      title={`Hapus klien ${c.name}`}
                      aria-label={`Hapus klien ${c.name}`}
                      className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[#6B645E] transition-colors hover:border-[#F6CFCF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          </div>
        </>
      )}

      <DeleteClientModal
        client={clientToDelete}
        isDeleting={deleteClientMutation.isPending}
        onClose={() => {
          if (!deleteClientMutation.isPending) setClientToDelete(null);
        }}
        onConfirm={() => {
          if (clientToDelete) {
            deleteClientMutation.mutate(clientToDelete.id);
          }
        }}
      />
    </div>
  );
}

function DeleteClientModal({
  client,
  isDeleting,
  onClose,
  onConfirm,
}: {
  client: {
    id: string;
    name: string;
    email: string;
    projectCount: number;
    openAmount: number;
  } | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    if (!client) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDeleting) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [client, isDeleting, onClose]);

  return (
    <AnimatePresence>
      {client && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-client-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={() => {
              if (!isDeleting) onClose();
            }}
            className="fixed inset-0 bg-[#1C1917]/40 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 w-full max-w-[440px] rounded-2xl border border-[#ECE8E4] bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F6CFCF] bg-[#FEF2F2] text-[#B91C1C]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="delete-client-title"
                  className="text-base font-semibold text-[#1C1917]"
                >
                  Hapus klien &amp; semua data terkait?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#6B645E]">
                  Menghapus{" "}
                  <strong className="font-semibold text-[#1C1917]">
                    {client.name}
                  </strong>{" "}
                  ({client.email}) akan secara otomatis{" "}
                  <strong className="font-semibold text-[#B91C1C]">
                    menghapus seluruh proyek, termin, dan invoice terkait
                  </strong>{" "}
                  secara permanen.
                </p>
                {(client.projectCount > 0 || client.openAmount > 0) && (
                  <div className="mt-3 rounded-lg border border-[#F6CFCF] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
                    Terdampak: <strong>{client.projectCount} proyek</strong>
                    {client.openAmount > 0 && (
                      <>
                        {" "}
                        • Tagihan terbuka{" "}
                        <strong>{formatIDR(client.openAmount)}</strong>
                      </>
                    )}
                  </div>
                )}
              </div>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-end gap-2 border-t border-[#ECE8E4] pt-4">
              <Button
                type="button"
                variant="secondary"
                disabled={isDeleting}
                onClick={onClose}
              >
                Batal
              </Button>
              <Button
                type="button"
                variant="danger-outline"
                disabled={isDeleting}
                onClick={onConfirm}
                className="border-[#B91C1C] bg-[#B91C1C] text-white hover:border-[#991B1B] hover:bg-[#991B1B] hover:text-white"
              >
                <Trash2 className="h-3.5 w-3.5" />
                {isDeleting ? "Menghapus..." : "Ya, Hapus Klien"}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function formatUnitLabel(unit: string): string {
  const lower = unit.toLowerCase();
  if (lower.startsWith("per ")) return lower;
  if (lower === "project") return "per proyek";
  if (lower === "hour") return "per jam";
  if (lower === "page") return "per halaman";
  return `per ${lower}`;
}
