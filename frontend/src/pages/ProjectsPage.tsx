import { useEffect, useMemo, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { AlertTriangle, Plus, Search, Sparkles, Trash2, X } from "lucide-react";
import { toast } from "sonner";
import { api, type ProjectWithDetails } from "@/lib/api";
import {
  formatDateID,
  formatIDR,
  getDaysDeltaFromToday,
} from "@/lib/utils";
import {
  Button,
  CardSkeleton,
  CurrencyInput,
  EmptyState,
  ErrorState,
  SegmentedTabs,
  StatusChip,
  type ChipTone,
} from "@/components/ui/primitives";

type ProjectFilter = "all" | "draft" | "active" | "completed";

const TERMIN_SCHEMES = [
  "2 milestone (DP 40%, Pelunasan 60%)",
  "2 milestone (DP 50%, Pelunasan 50%)",
  "1 milestone (100% Lunas di Depan)",
  "3 milestone (DP 30%, Progress 40%, Pelunasan 30%)",
];

interface ProjectsPageProps {
  onCreateClientBrief: (prompt: string, autoRun: boolean) => void;
}

export function ProjectsPage({ onCreateClientBrief }: ProjectsPageProps) {
  const queryClient = useQueryClient();
  const [filter, setFilter] = useState<ProjectFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
  const [modalOpen, setModalOpen] = useState(false);
  const [projectToDelete, setProjectToDelete] =
    useState<ProjectWithDetails | null>(null);

  const {
    data: projects = [],
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["projects"],
    queryFn: api.listProjects,
  });

  const deleteProjectMutation = useMutation({
    mutationFn: (id: string) => api.deleteProject(id),
    onSuccess: (_res, _id) => {
      const deletedTitle = projectToDelete?.title || "Proyek";
      setProjectToDelete(null);
      queryClient.invalidateQueries({ queryKey: ["projects"] });
      queryClient.invalidateQueries({ queryKey: ["dashboard-summary"] });
      queryClient.invalidateQueries({ queryKey: ["invoices"] });
      toast.success("Proyek berhasil dihapus", {
        description: `"${deletedTitle}" beserta terminnya telah dihapus.`,
      });
    },
    onError: (err) => {
      toast.error("Gagal menghapus proyek", {
        description:
          err instanceof Error ? err.message : "Terjadi kesalahan saat menghapus.",
      });
    },
  });

  const normalizedSearch = searchQuery.trim().toLowerCase();

  const searched = useMemo(() => {
    if (!normalizedSearch) return projects;
    return projects.filter(
      (p) =>
        p.title.toLowerCase().includes(normalizedSearch) ||
        p.client_name.toLowerCase().includes(normalizedSearch) ||
        p.client_email.toLowerCase().includes(normalizedSearch)
    );
  }, [projects, normalizedSearch]);

  const counts = useMemo(() => {
    return {
      all: searched.length,
      draft: searched.filter(
        (p) => p.status === "draft" || p.status === "quoted"
      ).length,
      active: searched.filter((p) => p.status === "active").length,
      completed: searched.filter((p) => p.status === "completed").length,
    };
  }, [searched]);

  const filtered = useMemo(() => {
    if (filter === "all") return searched;
    if (filter === "draft") {
      return searched.filter(
        (p) => p.status === "draft" || p.status === "quoted"
      );
    }
    return searched.filter((p) => p.status === filter);
  }, [searched, filter]);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917]">
          Proyek &amp; Termin
        </h1>
        <Button variant="primary" onClick={() => setModalOpen(true)}>
          <Plus className="h-4 w-4" />
          Klien &amp; Proyek Baru
        </Button>
      </div>

      <div className="flex flex-wrap items-center justify-between gap-3">
        <SegmentedTabs
          value={filter}
          onChange={setFilter}
          options={[
            { value: "all", label: "Semua", count: counts.all },
            { value: "draft", label: "Draft", count: counts.draft },
            { value: "active", label: "Aktif", count: counts.active },
            { value: "completed", label: "Selesai", count: counts.completed },
          ]}
        />

        <label className="relative w-full sm:w-[280px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B645E]" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Cari proyek atau klien"
            aria-label="Cari proyek atau klien"
            className="kd-input h-[38px] w-full pl-9 pr-3 text-[13px] placeholder:text-[#6B645E]"
          />
        </label>
      </div>

      {isLoading ? (
        <CardSkeleton count={2} />
      ) : isError ? (
        <ErrorState
          title="Gagal memuat daftar proyek"
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      ) : filtered.length === 0 ? (
        <EmptyState
          title={
            filter === "completed"
              ? "Belum ada proyek yang selesai"
              : "Tidak ada proyek yang cocok"
          }
          description="Gunakan AI Agent di Command Center untuk memecah brief klien menjadi proyek dan jadwal termin secara otomatis."
          action={
            <Button variant="primary" size="sm" onClick={() => setModalOpen(true)}>
              <Plus className="h-4 w-4" />
              Klien &amp; Proyek Baru
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {filtered.map((project) => (
            <ProjectCard
              key={project.id}
              project={project}
              onRequestDelete={() => setProjectToDelete(project)}
            />
          ))}
        </div>
      )}

      <DeleteProjectModal
        project={projectToDelete}
        isDeleting={deleteProjectMutation.isPending}
        onClose={() => {
          if (!deleteProjectMutation.isPending) setProjectToDelete(null);
        }}
        onConfirm={() => {
          if (projectToDelete) {
            deleteProjectMutation.mutate(projectToDelete.id);
          }
        }}
      />

      <NewClientProjectModal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        onSubmit={(prompt, autoRun) => {
          setModalOpen(false);
          onCreateClientBrief(prompt, autoRun);
          if (!autoRun) {
            toast.success("Brief klien baru siap dijalankan", {
              description:
                "Klik tombol Jalankan agen di panel kanan untuk mendaftarkan klien & membuat quotation.",
            });
          }
        }}
      />
    </div>
  );
}

function NewClientProjectModal({
  open,
  onClose,
  onSubmit,
}: {
  open: boolean;
  onClose: () => void;
  onSubmit: (prompt: string, autoRun: boolean) => void;
}) {
  const [clientName, setClientName] = useState("");
  const [clientEmail, setClientEmail] = useState("");
  const [clientPhone, setClientPhone] = useState("");
  const [projectTitle, setProjectTitle] = useState("");
  const [amountIDR, setAmountIDR] = useState<number>(0);
  const [terminScheme, setTerminScheme] = useState(TERMIN_SCHEMES[0]);
  const [notes, setNotes] = useState("");
  const [autoRun, setAutoRun] = useState(true);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  const canSubmit =
    clientName.trim().length > 0 &&
    clientEmail.trim().length > 0 &&
    projectTitle.trim().length > 0;

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;

    const contactParts = [clientEmail.trim()];
    if (clientPhone.trim()) {
      contactParts.push(`WA ${clientPhone.trim()}`);
    }
    const priceClause =
      amountIDR > 0
        ? `dengan estimasi total ${formatIDR(amountIDR)}`
        : "sesuai rate card saya";
    const notesClause = notes.trim() ? ` Catatan tambahan: ${notes.trim()}.` : "";

    const prompt = `Klien baru: ${clientName.trim()} (${contactParts.join(", ")}) butuh pengerjaan proyek ${projectTitle.trim()} ${priceClause}. Pecah menjadi ${terminScheme}, lalu siapkan quotation untuk dikirim ke email dan WhatsApp klien.${notesClause}`;

    onSubmit(prompt, autoRun);
    setClientName("");
    setClientEmail("");
    setClientPhone("");
    setProjectTitle("");
    setAmountIDR(0);
    setTerminScheme(TERMIN_SCHEMES[0]);
    setNotes("");
    setAutoRun(true);
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="new-client-project-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1C1917]/40 backdrop-blur-[2px]"
          />
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 max-h-[90vh] w-full max-w-[520px] overflow-y-auto rounded-2xl border border-[#ECE8E4] bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2
                  id="new-client-project-title"
                  className="text-lg font-semibold text-[#1C1917]"
                >
                  Tambah Klien &amp; Proyek Baru
                </h2>
                <p className="mt-0.5 text-xs text-[#6B645E]">
                  Isi data klien di bawah ini. AI Agent akan mendaftarkan proyek,
                  memecah termin, dan menyiapkan quotation otomatis.
                </p>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup modal"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#6B645E] transition-colors hover:bg-[#F5F3F0] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="mt-4 space-y-3.5">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917]">
                    Nama Klien <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={clientName}
                    onChange={(e) => setClientName(e.target.value)}
                    placeholder="cth. Rina Putri"
                    className="kd-input mt-1 h-9 w-full px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917]">
                    Email Klien <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="email"
                    required
                    value={clientEmail}
                    onChange={(e) => setClientEmail(e.target.value)}
                    placeholder="cth. rina@studio.id"
                    className="kd-input mt-1 h-9 w-full px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-[#1C1917]">
                    Nomor WhatsApp
                  </label>
                  <input
                    type="tel"
                    value={clientPhone}
                    onChange={(e) => setClientPhone(e.target.value)}
                    placeholder="cth. 6281234567890"
                    className="kd-input mt-1 h-9 w-full px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-[#1C1917]">
                    Estimasi Nominal (opsional)
                  </label>
                  <CurrencyInput
                    value={amountIDR}
                    onChange={setAmountIDR}
                    ariaLabel="Estimasi nominal proyek"
                    className="mt-1 h-9"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917]">
                  Nama Proyek / Jasa <span className="text-[#B91C1C]">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={projectTitle}
                  onChange={(e) => setProjectTitle(e.target.value)}
                  placeholder="cth. Website Company Profile & Booking"
                  className="kd-input mt-1 h-9 w-full px-3 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917]">
                  Skema Pembagian Termin
                </label>
                <select
                  value={terminScheme}
                  onChange={(e) => setTerminScheme(e.target.value)}
                  className="kd-input mt-1 h-9 w-full px-3 text-sm"
                >
                  {TERMIN_SCHEMES.map((scheme) => (
                    <option key={scheme} value={scheme}>
                      {scheme}
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917]">
                  Tenggat / Catatan Singkat (opsional)
                </label>
                <input
                  type="text"
                  value={notes}
                  onChange={(e) => setNotes(e.target.value)}
                  placeholder="cth. Tenggat 2 minggu, termasuk integrasi Midtrans"
                  className="kd-input mt-1 h-9 w-full px-3 text-sm"
                />
              </div>

              <label className="flex cursor-pointer items-start gap-2.5 rounded-lg border border-[#ECE8E4] bg-[#FAF8F5] px-3 py-2.5 text-xs text-[#1C1917]">
                <input
                  type="checkbox"
                  checked={autoRun}
                  onChange={(e) => setAutoRun(e.target.checked)}
                  className="mt-0.5 h-4 w-4 shrink-0 accent-[#1D4ED8]"
                />
                <span>
                  <strong className="font-semibold">
                    Langsung jalankan agen AI
                  </strong>
                  <span className="block text-[#6B645E]">
                    Otomatis pindah ke Command Center dan mulai proses
                    pendaftaran proyek serta draf quotation.
                  </span>
                </span>
              </label>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#ECE8E4] pt-4">
                <Button type="button" variant="secondary" onClick={onClose}>
                  Batal
                </Button>
                <Button type="submit" variant="primary" disabled={!canSubmit}>
                  <Sparkles className="h-3.5 w-3.5" />
                  {autoRun ? "Buat & Jalankan Agen" : "Siapkan di Command Center"}
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function DeleteProjectModal({
  project,
  isDeleting,
  onClose,
  onConfirm,
}: {
  project: ProjectWithDetails | null;
  isDeleting: boolean;
  onClose: () => void;
  onConfirm: () => void;
}) {
  useEffect(() => {
    if (!project) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isDeleting) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [project, isDeleting, onClose]);

  return (
    <AnimatePresence>
      {project && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="delete-project-title"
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
            className="relative z-10 w-full max-w-[420px] rounded-2xl border border-[#ECE8E4] bg-white p-5 shadow-2xl sm:p-6"
          >
            <div className="flex items-start gap-3">
              <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-[#F6CFCF] bg-[#FEF2F2] text-[#B91C1C]">
                <AlertTriangle className="h-5 w-5" />
              </div>
              <div className="min-w-0 flex-1">
                <h2
                  id="delete-project-title"
                  className="text-base font-semibold text-[#1C1917]"
                >
                  Hapus proyek ini?
                </h2>
                <p className="mt-1 text-xs leading-relaxed text-[#6B645E]">
                  Proyek{" "}
                  <strong className="font-semibold text-[#1C1917]">
                    {project.title}
                  </strong>{" "}
                  milik{" "}
                  <strong className="font-semibold text-[#1C1917]">
                    {project.client_name}
                  </strong>{" "}
                  beserta seluruh daftar terminnya ({project.milestones.length}{" "}
                  termin) akan dihapus permanen.
                </p>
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
                {isDeleting ? "Menghapus..." : "Ya, Hapus Proyek"}
              </Button>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}

function ProjectCard({
  project,
  onRequestDelete,
}: {
  project: ProjectWithDetails;
  onRequestDelete: () => void;
}) {
  const milestonePaid = project.milestones
    .filter((m) => m.status === "paid")
    .reduce((sum, m) => sum + m.amount_idr, 0);
  const paidAmount = project.paid_amount_idr ?? milestonePaid;
  const progressPct =
    project.total_amount > 0
      ? Math.min(100, Math.round((paidAmount / project.total_amount) * 100))
      : 0;

  const statusMeta = getProjectStatusMeta(project.status);

  return (
    <article className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white p-5 sm:p-6">
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0">
          <h2 className="text-base font-semibold text-[#1C1917]">
            {project.title}
          </h2>
          <p className="mt-0.5 text-[13px] text-[#6B645E]">
            {project.client_name} • {project.client_email}
          </p>
        </div>
        <div className="flex shrink-0 items-center gap-2">
          <StatusChip tone={statusMeta.tone}>{statusMeta.label}</StatusChip>
          <button
            type="button"
            onClick={onRequestDelete}
            title={`Hapus proyek ${project.title}`}
            aria-label={`Hapus proyek ${project.title}`}
            className="inline-flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg border border-transparent text-[#6B645E] transition-colors hover:border-[#F6CFCF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
          >
            <Trash2 className="h-4 w-4" />
          </button>
        </div>
      </div>

      {/* Financial Progress */}
      <div className="mt-4 flex flex-wrap items-end justify-between gap-4">
        <div>
          <div className="text-xs font-medium text-[#6B645E]">Nilai proyek</div>
          <div className="font-display mt-0.5 text-[22px] font-semibold leading-tight text-[#1C1917] tabular-nums">
            {formatIDR(project.total_amount)}
          </div>
        </div>
        <div className="min-w-[180px] flex-1 sm:max-w-[240px]">
          <div className="flex items-center justify-between text-xs">
            <span className="text-[#6B645E]">Sudah dibayar</span>
            <span className="font-semibold text-[#1C1917] tabular-nums">
              {formatIDR(paidAmount)} dari {formatIDR(project.total_amount)}
            </span>
          </div>
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-xs bg-[#F5F3F0]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="h-full rounded-xs bg-[#047857]"
            />
          </div>
        </div>
      </div>

      {/* Termin List (Mobile) + Table (Desktop) */}
      {project.milestones.length > 0 && (
        <>
          {/* Mobile Compact Termin List (< sm) */}
          <div className="mt-4 divide-y divide-[#ECE8E4] rounded-xl border border-[#ECE8E4] sm:hidden">
            {project.milestones.map((m) => {
              const mStatus = getMilestoneStatusMeta(m.status);
              const delta = getDaysDeltaFromToday(m.due_date);
              const isLate =
                m.status !== "paid" && delta !== null && delta < 0;

              return (
                <div key={`m-${m.id}`} className="p-3 text-xs">
                  <div className="flex items-start justify-between gap-2">
                    <span className="font-semibold text-[#1C1917]">
                      {m.name} ({m.percentage}%)
                    </span>
                    <span className="font-display shrink-0 font-bold text-[#1C1917] tabular-nums">
                      {formatIDR(m.amount_idr)}
                    </span>
                  </div>
                  <div className="mt-1.5 flex items-center justify-between gap-2">
                    <span className="text-[#6B645E]">
                      {formatDateID(m.due_date)}
                      {isLate && delta !== null && (
                        <span className="ml-1 font-medium text-[#B91C1C]">
                          • Telat {Math.abs(delta)} hari
                        </span>
                      )}
                    </span>
                    <StatusChip tone={mStatus.tone}>{mStatus.label}</StatusChip>
                  </div>
                </div>
              );
            })}
          </div>

          {/* Desktop Termin Table (sm+) */}
          <div className="mt-4 hidden overflow-hidden rounded-xl border border-[#ECE8E4] sm:block">
            <table className="w-full border-collapse text-left text-[13px]">
            <thead>
              <tr className="border-b border-[#ECE8E4] bg-[#F5F3F0] text-xs font-semibold text-[#6B645E]">
                <th className="px-3.5 py-2.5">Termin</th>
                <th className="px-3.5 py-2.5 text-right">Nominal</th>
                <th className="px-3.5 py-2.5">Jatuh tempo</th>
                <th className="px-3.5 py-2.5">Porsi</th>
                <th className="px-3.5 py-2.5">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#ECE8E4]">
              {project.milestones.map((m) => {
                const mStatus = getMilestoneStatusMeta(m.status);
                const delta = getDaysDeltaFromToday(m.due_date);
                const isLate =
                  m.status !== "paid" && delta !== null && delta < 0;

                return (
                  <tr key={m.id}>
                    <td className="px-3.5 py-2.5 font-medium text-[#1C1917]">
                      {m.name}
                    </td>
                    <td className="px-3.5 py-2.5 text-right font-semibold text-[#1C1917] tabular-nums">
                      {formatIDR(m.amount_idr)}
                    </td>
                    <td className="px-3.5 py-2.5">
                      <div className="text-[#1C1917]">
                        {formatDateID(m.due_date)}
                      </div>
                      {isLate && delta !== null && (
                        <div className="text-xs font-medium text-[#B91C1C]">
                          Telat {Math.abs(delta)} hari
                        </div>
                      )}
                      {!isLate &&
                        m.status !== "paid" &&
                        delta !== null &&
                        delta >= 0 && (
                          <div className="text-xs text-[#6B645E]">
                            {delta === 0 ? "Hari ini" : `${delta} hari lagi`}
                          </div>
                        )}
                    </td>
                    <td className="px-3.5 py-2.5 text-[#6B645E] tabular-nums">
                      {m.percentage}%
                    </td>
                    <td className="px-3.5 py-2.5">
                      <StatusChip tone={mStatus.tone}>
                        {mStatus.label}
                      </StatusChip>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          </div>
        </>
      )}
    </article>
  );
}

function getProjectStatusMeta(status: string): {
  label: string;
  tone: ChipTone;
} {
  switch (status) {
    case "active":
      return { label: "Aktif", tone: "primary" };
    case "completed":
      return { label: "Selesai", tone: "success" };
    case "quoted":
      return { label: "Penawaran", tone: "warning" };
    default:
      return { label: "Draft", tone: "neutral" };
  }
}

function getMilestoneStatusMeta(status: string): {
  label: string;
  tone: ChipTone;
} {
  switch (status) {
    case "paid":
      return { label: "Lunas", tone: "success" };
    case "invoiced":
      return { label: "Ditagih", tone: "warning" };
    default:
      return { label: "Belum ditagih", tone: "neutral" };
  }
}
