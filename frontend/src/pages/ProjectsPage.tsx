import { useMemo, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { motion } from "framer-motion";
import { Plus, Search } from "lucide-react";
import { api, type ProjectWithDetails } from "@/lib/api";
import {
  formatDateID,
  formatIDR,
  getDaysDeltaFromToday,
} from "@/lib/utils";
import {
  Button,
  CardSkeleton,
  EmptyState,
  ErrorState,
  SegmentedTabs,
  StatusChip,
  type ChipTone,
} from "@/components/ui/primitives";

type ProjectFilter = "all" | "draft" | "active" | "completed";

interface ProjectsPageProps {
  onStartNewBrief: () => void;
}

export function ProjectsPage({ onStartNewBrief }: ProjectsPageProps) {
  const [filter, setFilter] = useState<ProjectFilter>("all");
  const [searchQuery, setSearchQuery] = useState("");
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
        <Button variant="primary" onClick={onStartNewBrief}>
          <Plus className="h-4 w-4" />
          Proyek baru dari brief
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
            <Button variant="primary" size="sm" onClick={onStartNewBrief}>
              Proyek baru dari brief
            </Button>
          }
        />
      ) : (
        <div className="grid gap-4 xl:grid-cols-2">
          {filtered.map((project) => (
            <ProjectCard key={project.id} project={project} />
          ))}
        </div>
      )}
    </div>
  );
}

function ProjectCard({ project }: { project: ProjectWithDetails }) {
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
        <StatusChip tone={statusMeta.tone}>{statusMeta.label}</StatusChip>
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
          <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[#F5F3F0]">
            <motion.div
              initial={{ width: 0 }}
              animate={{ width: `${progressPct}%` }}
              transition={{ duration: 0.5, ease: [0.22, 1, 0.36, 1] }}
              className="h-full rounded-full bg-[#047857]"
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
