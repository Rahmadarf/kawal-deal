import { useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import { Plus, Search, Trash2 } from "lucide-react";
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

  // Derive client directory from projects & invoices
  const clients = useMemo(() => {
    const map = new Map<
      string,
      {
        id: string;
        name: string;
        email: string;
        phone: string;
        projectCount: number;
        openAmount: number;
        hasOverdue: boolean;
      }
    >();

    for (const p of projects) {
      const existing = map.get(p.client_id) || {
        id: p.client_id,
        name: p.client_name,
        email: p.client_email,
        phone: "",
        projectCount: 0,
        openAmount: 0,
        hasOverdue: false,
      };
      existing.projectCount += 1;
      map.set(p.client_id, existing);
    }

    for (const inv of invoices) {
      const existing = map.get(inv.client_id) || {
        id: inv.client_id,
        name: inv.client_name || "Klien",
        email: inv.client_email || "—",
        phone: inv.client_phone || "",
        projectCount: 0,
        openAmount: 0,
        hasOverdue: false,
      };
      if (inv.client_phone) existing.phone = inv.client_phone;
      if (inv.status !== "paid") {
        existing.openAmount += inv.amount_idr;
      }
      if (inv.status === "overdue") {
        existing.hasOverdue = true;
      }
      map.set(inv.client_id, existing);
    }

    return Array.from(map.values());
  }, [projects, invoices]);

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

          <div className="mt-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
            <div>
              <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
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

            <div>
              <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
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

            <div>
              <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                Tarif (otomatis format ribuan)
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

            <div>
              <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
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
          <div className="overflow-x-auto rounded-xl border border-[#ECE8E4] bg-white">
            <table className="w-full min-w-[680px] border-collapse text-left text-sm">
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
        )
      ) : filteredClients.length === 0 ? (
        <EmptyState
          title="Belum ada data klien"
          description="Klien akan muncul otomatis setelah ada proyek atau invoice yang terdaftar."
        />
      ) : (
        <div className="overflow-x-auto rounded-xl border border-[#ECE8E4] bg-white">
          <table className="w-full min-w-[700px] border-collapse text-left text-sm">
            <thead>
              <tr className="border-b border-[#ECE8E4] bg-[#F5F3F0] text-xs font-semibold text-[#6B645E]">
                <th className="px-4 py-2.5">Nama</th>
                <th className="px-4 py-2.5">Email</th>
                <th className="px-4 py-2.5">WhatsApp</th>
                <th className="px-4 py-2.5">Proyek</th>
                <th className="px-4 py-2.5 text-right">Tagihan terbuka</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8E4]">
              {filteredClients.map((c) => (
                <tr key={c.id} className="hover:bg-[#F5F3F0]/50">
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2.5">
                      <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[#EFF6FF] text-xs font-semibold text-[#1D4ED8]">
                        {getInitials(c.name)}
                      </span>
                      <span className="font-medium text-[#1C1917]">
                        {c.name}
                      </span>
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
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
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
