import { useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Briefcase,
  CalendarClock,
  ChevronDown,
  LayoutGrid,
  ReceiptText,
  Send,
  Users,
  X,
} from "lucide-react";
import type { HealthResponse } from "@/lib/api";
import { cn } from "@/lib/utils";

export type NavPage =
  | "command-center"
  | "projects"
  | "invoices"
  | "schedules"
  | "rate-cards"
  | "notifications";

interface NavItem {
  id: NavPage;
  label: string;
  shortLabel: string;
  icon: typeof LayoutGrid;
}

const NAV_ITEMS: NavItem[] = [
  {
    id: "command-center",
    label: "Command Center",
    shortLabel: "Beranda",
    icon: LayoutGrid,
  },
  {
    id: "projects",
    label: "Proyek & Termin",
    shortLabel: "Proyek",
    icon: Briefcase,
  },
  {
    id: "invoices",
    label: "Invoice & Pembayaran",
    shortLabel: "Invoice",
    icon: ReceiptText,
  },
  {
    id: "schedules",
    label: "Jadwal Tagihan",
    shortLabel: "Jadwal",
    icon: CalendarClock,
  },
  {
    id: "rate-cards",
    label: "Rate Card & Klien",
    shortLabel: "Klien",
    icon: Users,
  },
  {
    id: "notifications",
    label: "Log Notifikasi",
    shortLabel: "Log",
    icon: Send,
  },
];

const PAGE_TITLES: Record<NavPage, string> = {
  "command-center": "Command Center",
  projects: "Proyek & Termin",
  invoices: "Invoice & Pembayaran",
  schedules: "Jadwal Tagihan",
  "rate-cards": "Rate Card & Klien",
  notifications: "Log Notifikasi",
};

interface AppShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  pendingApprovalCount: number;
  health?: HealthResponse;
  healthError?: boolean;
  children: ReactNode;
}

export function AppShell({
  activePage,
  onNavigate,
  pendingApprovalCount,
  health,
  healthError,
  children,
}: AppShellProps) {
  const [healthOpen, setHealthOpen] = useState(false);

  const integrations = [
    { label: "Backend Go", ok: health?.status === "ok" },
    { label: "Supabase DB", ok: health?.database === "connected" },
    { label: "OpenAI API", ok: Boolean(health?.openai_ready) },
    { label: "Midtrans Sandbox", ok: Boolean(health?.midtrans_ready) },
    { label: "Resend Email", ok: Boolean(health?.resend_ready) },
    ...(health?.whatsapp_ready !== undefined
      ? [{ label: "WhatsApp (Fonnte)", ok: Boolean(health?.whatsapp_ready) }]
      : []),
  ];
  const activeCount = integrations.filter((i) => i.ok).length;
  const totalCount = integrations.length;
  const allOk = !healthError && activeCount === totalCount && totalCount > 0;
  return (
    <div className="min-h-screen bg-white text-[#1C1917] md:flex">
      {/* Mobile Sticky Top Header (< md) */}
      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-[#ECE8E4] bg-white/95 px-4 py-3 backdrop-blur-xs md:hidden">
        <button
          type="button"
          onClick={() => onNavigate("command-center")}
          className="flex items-center gap-2.5 text-left"
        >
          <img src="/logo.svg" alt="KawalDeal" className="h-8 w-8" />
          <span className="font-display text-base font-bold tracking-tight text-[#1C1917]">
            KawalDeal
          </span>
        </button>
        <div
          className="flex h-8 w-8 items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-semibold text-white"
          title="KawalDeal Studio (Demo Mode)"
        >
          KS
        </div>
      </header>

      {/* Desktop (256px) & Tablet (88px) Sidebar */}
      <aside className="hidden shrink-0 flex-col border-r border-[#ECE8E4] bg-white md:sticky md:top-0 md:flex md:h-screen md:w-[88px] md:items-center md:px-2 md:py-4 xl:w-[256px] xl:items-stretch xl:px-4 xl:py-5">
        {/* Brand Block */}
        <button
          type="button"
          onClick={() => onNavigate("command-center")}
          className="group flex items-center gap-2.5 rounded-lg px-1 py-0.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
        >
          <img
            src="/logo.svg"
            alt="KawalDeal"
            className="h-8 w-8 shrink-0 transition-transform duration-200 group-hover:scale-105"
          />
          <div className="hidden min-w-0 xl:block">
            <div className="font-display text-base font-bold leading-tight tracking-tight text-[#1C1917]">
              KawalDeal
            </div>
            <div className="truncate text-xs text-[#6B645E]">
              Back-office AI untuk freelancer
            </div>
          </div>
        </button>

        {/* Navigation Links with sliding active indicator */}
        <nav
          aria-label="Navigasi utama"
          className="mt-6 flex flex-1 flex-col gap-1"
        >
          {NAV_ITEMS.map((item) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const showBadge =
              item.id === "command-center" && pendingApprovalCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex w-full items-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
                  // Tablet icon rail
                  "flex-col justify-center gap-1 py-2 text-[11px] md:min-h-[56px]",
                  // Desktop full row
                  "xl:min-h-[40px] xl:flex-row xl:justify-start xl:gap-2.5 xl:px-2.5 xl:py-2 xl:text-sm",
                  active
                    ? "font-semibold text-[#1D4ED8]"
                    : "font-medium text-[#1C1917] hover:bg-[#F5F3F0]"
                )}
              >
                {/* Sliding desktop active background */}
                {active && (
                  <motion.span
                    layoutId="sidebar-active-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 35 }}
                    className="absolute inset-0 hidden rounded-lg bg-[#EFF6FF] xl:block"
                  />
                )}

                <span
                  className={cn(
                    "relative z-10 inline-flex items-center justify-center rounded-full px-4 py-1 transition-colors xl:rounded-none xl:bg-transparent xl:p-0",
                    active && "bg-[#EFF6FF]"
                  )}
                >
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0 transition-transform duration-150 group-hover:scale-105",
                      active
                        ? "text-[#1D4ED8]"
                        : "text-[#6B645E] group-hover:text-[#1C1917]"
                    )}
                  />
                  {showBadge && (
                    <motion.span
                      initial={{ scale: 0.6, opacity: 0 }}
                      animate={{ scale: 1, opacity: 1 }}
                      transition={{ type: "spring", stiffness: 500, damping: 24 }}
                      className="absolute -right-0.5 -top-0.5 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B45309] px-1 text-[10px] font-bold text-white xl:hidden"
                    >
                      {pendingApprovalCount}
                    </motion.span>
                  )}
                </span>

                <span className="relative z-10 xl:hidden">{item.shortLabel}</span>
                <span className="relative z-10 hidden flex-1 truncate text-left xl:inline">
                  {item.label}
                </span>

                {showBadge && (
                  <motion.span
                    initial={{ scale: 0.7, opacity: 0 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ type: "spring", stiffness: 500, damping: 24 }}
                    className="relative z-10 hidden rounded-full bg-[#FFFBEB] px-2 py-0.5 text-xs font-semibold text-[#B45309] ring-1 ring-[#F3DFAE] xl:inline-flex"
                  >
                    {pendingApprovalCount}
                  </motion.span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Footer */}
        <div className="mt-auto border-t border-[#ECE8E4] pt-4">
          <div className="flex items-center justify-center gap-2.5 px-1 xl:justify-start">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-[#1D4ED8] text-xs font-semibold text-white">
              KS
            </div>
            <div className="hidden min-w-0 xl:block">
              <div className="truncate text-[13px] font-semibold text-[#1C1917]">
                KawalDeal Studio
              </div>
              <div className="truncate text-xs text-[#6B645E]">
                demo@kawaldeal.id
              </div>
            </div>
          </div>
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-4 px-4 pb-24 pt-4 md:px-6 md:pb-8 md:pt-5 xl:px-8">
          {/* Top Breadcrumb + Integration Health Strip */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-[13px]">
            <nav
              aria-label="Breadcrumb"
              className="flex items-center gap-1.5 text-[#6B645E]"
            >
              <button
                type="button"
                onClick={() => onNavigate("command-center")}
                className="transition-colors hover:text-[#1C1917]"
              >
                Beranda
              </button>
              <span>/</span>
              <span className="font-semibold text-[#1C1917]">
                {PAGE_TITLES[activePage]}
              </span>
            </nav>

            <div className="relative">
              <button
                type="button"
                onClick={() => setHealthOpen((prev) => !prev)}
                aria-expanded={healthOpen}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold transition-colors",
                  allOk
                    ? "bg-[#ECFDF5] text-[#047857] ring-1 ring-[#BFE8D6] hover:bg-[#D1FAE5]"
                    : healthError
                    ? "bg-[#FEF2F2] text-[#B91C1C] ring-1 ring-[#F6CFCF]"
                    : "bg-[#FFFBEB] text-[#B45309] ring-1 ring-[#F3DFAE]"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-full",
                    allOk
                      ? "bg-[#047857]"
                      : healthError
                      ? "bg-[#B91C1C]"
                      : "bg-[#B45309]"
                  )}
                />
                <span>
                  {healthError
                    ? "Backend Offline"
                    : `Sistem Aktif (${activeCount}/${totalCount})`}
                </span>
                <ChevronDown
                  className={cn(
                    "h-3.5 w-3.5 transition-transform duration-150",
                    healthOpen && "rotate-180"
                  )}
                />
              </button>

              <AnimatePresence>
                {healthOpen && (
                  <motion.div
                    initial={{ opacity: 0, y: 6, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    exit={{ opacity: 0, y: 4, scale: 0.98 }}
                    transition={{ duration: 0.14 }}
                    className="absolute right-0 top-9 z-40 w-56 rounded-xl border border-[#ECE8E4] bg-white p-3 shadow-[0_12px_32px_rgba(28,25,23,0.1)]"
                  >
                    <div className="mb-2 flex items-center justify-between text-xs font-semibold text-[#1C1917]">
                      <span>Status Integrasi</span>
                      <button
                        type="button"
                        onClick={() => setHealthOpen(false)}
                        className="text-[#6B645E] hover:text-[#1C1917]"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <ul className="space-y-1.5 text-xs">
                      {integrations.map((item) => (
                        <li
                          key={item.label}
                          className="flex items-center justify-between"
                        >
                          <span className="text-[#6B645E]">{item.label}</span>
                          <span
                            className={cn(
                              "inline-flex items-center gap-1 font-semibold",
                              item.ok ? "text-[#047857]" : "text-[#9CA3AF]"
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-full",
                                item.ok ? "bg-[#047857]" : "bg-[#D1D5DB]"
                              )}
                            />
                            {item.ok ? "Aktif" : "Nonaktif"}
                          </span>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                )}
              </AnimatePresence>
            </div>
          </div>

          {/* Active Page Content */}
          <main className="flex flex-1 flex-col gap-4">{children}</main>
        </div>
      </div>

      {/* Mobile Fixed Bottom Tab Bar (< md) */}
      <nav
        aria-label="Navigasi bawah"
        className="fixed inset-x-0 bottom-0 z-30 grid grid-cols-6 border-t border-[#ECE8E4] bg-white/95 px-1 pb-[max(0.5rem,env(safe-area-inset-bottom))] pt-1.5 shadow-[0_-4px_16px_rgba(28,25,23,0.06)] backdrop-blur-xs md:hidden"
      >
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activePage === item.id;
          const showBadge =
            item.id === "command-center" && pendingApprovalCount > 0;

          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              aria-current={active ? "page" : undefined}
              className={cn(
                "relative flex flex-col items-center justify-center gap-0.5 rounded-lg py-1 text-[11px] font-medium",
                active ? "font-semibold text-[#1D4ED8]" : "text-[#6B645E]"
              )}
            >
              <span className="relative inline-flex items-center justify-center rounded-full px-3 py-1">
                {active && (
                  <motion.span
                    layoutId="mobile-active-pill"
                    transition={{ type: "spring", stiffness: 460, damping: 35 }}
                    className="absolute inset-0 rounded-full bg-[#EFF6FF]"
                  />
                )}
                <Icon className="relative z-10 h-[18px] w-[18px]" />
                {showBadge && (
                  <span className="absolute right-1 top-0 z-20 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#B45309] px-1 text-[10px] font-bold text-white">
                    {pendingApprovalCount}
                  </span>
                )}
              </span>
              <span>{item.shortLabel}</span>
            </button>
          );
        })}
      </nav>
    </div>
  );
}
