import { useEffect, useRef, useState, type ReactNode } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Bot,
  Briefcase,
  CalendarClock,
  ChevronDown,
  Command,
  LayoutGrid,
  LogOut,
  Plus,
  ReceiptText,
  Send,
  Users,
  X,
} from "lucide-react";
import type { HealthResponse } from "@/lib/api";
import { cn, getInitials } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

export type NavPage =
  | "command-center"
  | "projects"
  | "invoices"
  | "schedules"
  | "rate-cards"
  | "notifications"
  | "telegram";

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
  {
    id: "telegram",
    label: "Integrasi Telegram",
    shortLabel: "Telegram",
    icon: Bot,
  },
];

const PAGE_TITLES: Record<NavPage, string> = {
  "command-center": "Command Center",
  projects: "Proyek & Termin",
  invoices: "Invoice & Pembayaran",
  schedules: "Jadwal Tagihan",
  "rate-cards": "Rate Card & Klien",
  notifications: "Log Notifikasi",
  telegram: "Integrasi Telegram",
};

const MIN_EXPANDED_WIDTH = 196;
const MAX_SIDEBAR_WIDTH = 340;
const COLLAPSED_WIDTH = 76;
const COLLAPSE_THRESHOLD = 145;
const DEFAULT_WIDTH = 256;

interface AppShellProps {
  activePage: NavPage;
  onNavigate: (page: NavPage) => void;
  pendingApprovalCount: number;
  health?: HealthResponse;
  healthError?: boolean;
  userName?: string;
  userEmail?: string;
  onOpenCommandPalette?: () => void;
  onOpenGuide?: () => void;
  onOpenProfile?: () => void;
  onLogout: () => void;
  children: ReactNode;
}

export function AppShell({
  activePage,
  onNavigate,
  pendingApprovalCount,
  health,
  healthError,
  userName = "KawalDeal Studio",
  userEmail = "demo@kawaldeal.id",
  onOpenCommandPalette,
  onOpenGuide,
  onOpenProfile,
  onLogout,
  children,
}: AppShellProps) {
  const [healthOpen, setHealthOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [logoutConfirmOpen, setLogoutConfirmOpen] = useState(false);
  const [sidebarWidth, setSidebarWidth] = useState(DEFAULT_WIDTH);
  const [isCollapsed, setIsCollapsed] = useState(false);
  const [isResizing, setIsResizing] = useState(false);
  const lastExpandedWidthRef = useRef(DEFAULT_WIDTH);
  const healthPopoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!healthOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      if (
        healthPopoverRef.current &&
        !healthPopoverRef.current.contains(e.target as Node)
      ) {
        setHealthOpen(false);
      }
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") setHealthOpen(false);
    };
    document.addEventListener("mousedown", handlePointerDown);
    window.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handlePointerDown);
      window.removeEventListener("keydown", handleKeyDown);
    };
  }, [healthOpen]);

  useEffect(() => {
    if (!mobileMenuOpen && !logoutConfirmOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        setMobileMenuOpen(false);
        setLogoutConfirmOpen(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [mobileMenuOpen, logoutConfirmOpen]);

  useEffect(() => {
    if (!isResizing) return;

    const handleMouseMove = (e: MouseEvent) => {
      const nextX = e.clientX;
      if (nextX < COLLAPSE_THRESHOLD) {
        setIsCollapsed(true);
      } else {
        setIsCollapsed(false);
        const clamped = Math.min(
          MAX_SIDEBAR_WIDTH,
          Math.max(MIN_EXPANDED_WIDTH, nextX)
        );
        setSidebarWidth(clamped);
        lastExpandedWidthRef.current = clamped;
      }
    };

    const handleMouseUp = () => {
      setIsResizing(false);
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
    };

    document.body.style.cursor = "col-resize";
    document.body.style.userSelect = "none";
    window.addEventListener("mousemove", handleMouseMove);
    window.addEventListener("mouseup", handleMouseUp);

    return () => {
      document.body.style.cursor = "";
      document.body.style.userSelect = "";
      window.removeEventListener("mousemove", handleMouseMove);
      window.removeEventListener("mouseup", handleMouseUp);
    };
  }, [isResizing]);

  const handleEdgeDoubleClick = () => {
    if (isCollapsed) {
      setIsCollapsed(false);
      setSidebarWidth(lastExpandedWidthRef.current || DEFAULT_WIDTH);
    } else {
      setIsCollapsed(true);
    }
  };

  // Dynamic icon scale responds smoothly as user resizes or collapses sidebar
  const widthRatio = isCollapsed
    ? 1.12
    : 0.96 +
      ((sidebarWidth - MIN_EXPANDED_WIDTH) /
        (MAX_SIDEBAR_WIDTH - MIN_EXPANDED_WIDTH)) *
        0.14;

  const integrations = [
    { label: "Backend Go", ok: health?.status === "ok" },
    { label: "Supabase DB", ok: health?.database === "connected" },
    { label: "OpenAI API", ok: Boolean(health?.openai_ready) },
    { label: "Midtrans Sandbox", ok: Boolean(health?.midtrans_ready) },
    { label: "Resend Email", ok: Boolean(health?.resend_ready) },
    ...(health?.whatsapp_ready !== undefined
      ? [{ label: "WhatsApp (Fonnte)", ok: Boolean(health?.whatsapp_ready) }]
      : []),
    ...(health?.telegram_ready !== undefined
      ? [{ label: "Telegram Bot", ok: Boolean(health?.telegram_ready) }]
      : []),
  ];
  const activeCount = integrations.filter((i) => i.ok).length;
  const totalCount = integrations.length;
  const allOk = !healthError && activeCount === totalCount && totalCount > 0;
  const userInitials = getInitials(userName);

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
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onOpenProfile}
            className="flex h-8 w-8 cursor-pointer items-center justify-center rounded-lg bg-[#1D4ED8] text-xs font-semibold text-white transition-colors hover:bg-[#1E40AF]"
            title={`Edit Profil — ${userName}`}
            aria-label="Edit Profil dan Akun"
          >
            {userInitials}
          </button>
          <button
            type="button"
            onClick={() => setLogoutConfirmOpen(true)}
            title="Keluar"
            aria-label="Keluar"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg border border-[#ECE8E4] text-[#6B645E] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
          >
            <LogOut className="h-4 w-4" />
          </button>
        </div>
      </header>

      {/* Desktop / Tablet Resizable & Collapsible Sidebar */}
      <aside
        style={{ width: isCollapsed ? COLLAPSED_WIDTH : sidebarWidth }}
        className={cn(
          "relative hidden shrink-0 flex-col border-r border-[#ECE8E4] bg-white md:sticky md:top-0 md:flex md:h-screen",
          isCollapsed ? "items-center px-2 py-4" : "items-stretch px-4 py-5",
          !isResizing && "transition-[width] duration-200 ease-out"
        )}
      >
        {/* Brand Block */}
        <button
          type="button"
          onClick={() => onNavigate("command-center")}
          className={cn(
            "group flex items-center gap-2.5 rounded-lg px-1 py-0.5 text-left focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
            isCollapsed && "justify-center"
          )}
        >
          <motion.img
            layout
            src="/logo.svg"
            alt="KawalDeal"
            animate={{ scale: isCollapsed ? 1.06 : 1 }}
            transition={{ type: "spring", stiffness: 380, damping: 28 }}
            className="h-8 w-8 shrink-0"
          />
          <AnimatePresence initial={false}>
            {!isCollapsed && (
              <motion.div
                key="brand-text"
                initial={{ opacity: 0, x: -6 }}
                animate={{ opacity: 1, x: 0 }}
                exit={{ opacity: 0, x: -6 }}
                transition={{ duration: 0.16 }}
                className="min-w-0"
              >
                <div className="font-display truncate text-base font-bold leading-tight tracking-tight text-[#1C1917]">
                  KawalDeal
                </div>
                <div className="truncate text-xs text-[#6B645E]">
                  Back-office AI untuk freelancer
                </div>
              </motion.div>
            )}
          </AnimatePresence>
        </button>

        {/* Navigation Links with Animated Icons on Resize/Collapse */}
        <nav
          data-tour="sidebar-nav"
          aria-label="Navigasi utama"
          className="mt-6 flex flex-1 flex-col gap-1 overflow-y-auto"
        >
          {NAV_ITEMS.map((item, idx) => {
            const Icon = item.icon;
            const active = activePage === item.id;
            const showBadge =
              item.id === "command-center" && pendingApprovalCount > 0;

            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={isCollapsed ? item.label : undefined}
                aria-current={active ? "page" : undefined}
                className={cn(
                  "group relative flex w-full items-center rounded-lg transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
                  isCollapsed
                    ? "min-h-[48px] flex-col justify-center gap-1 py-1.5 text-[10px]"
                    : "min-h-[40px] flex-row justify-start gap-2.5 px-2.5 py-2 text-sm",
                  active
                    ? "font-semibold text-[#1D4ED8]"
                    : "font-medium text-[#1C1917] hover:bg-[#F5F3F0]"
                )}
              >
                {active && (
                  <motion.span
                    layoutId="sidebar-active-indicator"
                    transition={{ type: "spring", stiffness: 460, damping: 35 }}
                    className="absolute inset-0 rounded-lg bg-[#EFF6FF]"
                  />
                )}

                <motion.span
                  layout
                  animate={{
                    scale: widthRatio,
                    rotate: isResizing ? (isCollapsed ? -4 : 0) : 0,
                  }}
                  transition={{
                    type: "spring",
                    stiffness: 420,
                    damping: 26,
                    delay: isResizing ? 0 : idx * 0.015,
                  }}
                  whileHover={{ scale: widthRatio * 1.08 }}
                  className="relative z-10 inline-flex items-center justify-center"
                >
                  <Icon
                    className={cn(
                      "h-[18px] w-[18px] shrink-0 transition-colors",
                      active
                        ? "text-[#1D4ED8]"
                        : "text-[#6B645E] group-hover:text-[#1C1917]"
                    )}
                  />
                  {showBadge && isCollapsed && (
                    <span className="absolute -right-2 -top-1.5 flex h-4 min-w-4 items-center justify-center rounded bg-[#B45309] px-1 text-[10px] font-bold text-white">
                      {pendingApprovalCount}
                    </span>
                  )}
                </motion.span>

                <AnimatePresence mode="wait" initial={false}>
                  {isCollapsed ? (
                    <motion.span
                      key="short"
                      initial={{ opacity: 0, y: 2 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -2 }}
                      transition={{ duration: 0.14 }}
                      className="relative z-10 truncate"
                    >
                      {item.shortLabel}
                    </motion.span>
                  ) : (
                    <motion.span
                      key="full"
                      initial={{ opacity: 0, x: -4 }}
                      animate={{ opacity: 1, x: 0 }}
                      exit={{ opacity: 0, x: -4 }}
                      transition={{ duration: 0.14 }}
                      className="relative z-10 flex-1 truncate text-left"
                    >
                      {item.label}
                    </motion.span>
                  )}
                </AnimatePresence>

                {showBadge && !isCollapsed && (
                  <span className="relative z-10 text-xs font-bold text-[#B45309] tabular-nums">
                    {pendingApprovalCount}
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        {/* User Footer + Log Out Button */}
        <div className="mt-auto border-t border-[#ECE8E4] pt-4">
          <div
            className={cn(
              "flex items-center gap-2",
              isCollapsed ? "flex-col justify-center" : "justify-between px-1"
            )}
          >
            <button
              type="button"
              onClick={onOpenProfile}
              title="Edit Profil & Akun Bisnis"
              className={cn(
                "group flex min-w-0 cursor-pointer items-center gap-2.5 rounded-lg p-1 text-left transition-colors hover:bg-[#F5F3F0] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
                !isCollapsed && "flex-1"
              )}
            >
              <motion.div
                layout
                animate={{ scale: isCollapsed ? 1.05 : 1 }}
                transition={{ type: "spring", stiffness: 400, damping: 28 }}
                className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-[#1D4ED8] text-xs font-semibold text-white transition-colors group-hover:bg-[#1E40AF]"
              >
                {userInitials}
              </motion.div>
              <AnimatePresence initial={false}>
                {!isCollapsed && (
                  <motion.div
                    key="user-info"
                    initial={{ opacity: 0, x: -4 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -4 }}
                    transition={{ duration: 0.14 }}
                    className="min-w-0 flex-1"
                  >
                    <div className="truncate text-[13px] font-semibold text-[#1C1917] group-hover:text-[#1D4ED8]">
                      {userName}
                    </div>
                    <div className="truncate text-xs text-[#6B645E]">
                      {userEmail}
                    </div>
                  </motion.div>
                )}
              </AnimatePresence>
            </button>

            <motion.button
              layout
              type="button"
              onClick={() => setLogoutConfirmOpen(true)}
              whileHover={{ scale: 1.06 }}
              whileTap={{ scale: 0.94 }}
              title="Keluar (Log out)"
              aria-label="Keluar"
              className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-lg text-[#6B645E] transition-colors hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
            >
              <LogOut className="h-4 w-4" />
            </motion.button>
          </div>
        </div>

        {/* Draggable Right Outline Handle to Resize / Collapse Sidebar */}
        <div
          role="separator"
          aria-orientation="vertical"
          aria-label="Geser untuk mengubah ukuran atau menutup sidebar"
          title="Geser untuk ubah ukuran sidebar (klik ganda untuk tutup/buka)"
          onMouseDown={(e) => {
            e.preventDefault();
            setIsResizing(true);
          }}
          onDoubleClick={handleEdgeDoubleClick}
          className="group absolute -right-[3px] top-0 z-30 h-full w-[7px] cursor-col-resize select-none"
        >
          <div
            className={cn(
              "mx-auto h-full w-[2px] transition-colors duration-150",
              isResizing
                ? "bg-[#1D4ED8]"
                : "bg-transparent group-hover:bg-[#1D4ED8]/50"
            )}
          />
        </div>
      </aside>

      {/* Main Content Area */}
      <div className="flex min-w-0 flex-1 flex-col">
        <div className="mx-auto flex w-full max-w-[1280px] flex-1 flex-col gap-4 px-4 pb-24 pt-4 md:px-6 md:pb-8 md:pt-5 xl:px-8">
          {/* Top Breadcrumb + Clean Minimal Health Trigger (no pill) */}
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

            <div data-tour="header-status" className="flex items-center gap-2">
              {onOpenCommandPalette && (
                <button
                  type="button"
                  onClick={onOpenCommandPalette}
                  title="Buka Quick Command Palette (Ctrl+K)"
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#ECE8E4] bg-white px-2.5 py-1 text-xs font-medium text-[#6B645E] transition-colors hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                >
                  <Command className="h-3.5 w-3.5" />
                  <span className="hidden sm:inline">Cepat</span>
                  <kbd className="font-mono-code text-[10px] text-[#6B645E]">
                    Ctrl K
                  </kbd>
                </button>
              )}

              {onOpenGuide && (
                <button
                  type="button"
                  onClick={onOpenGuide}
                  className="inline-flex items-center gap-1.5 rounded-md border border-[#ECE8E4] bg-white px-2.5 py-1 text-xs font-medium text-[#6B645E] transition-colors hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                >
                  <BookOpen className="h-3.5 w-3.5" />
                  Panduan
                </button>
              )}

              <div ref={healthPopoverRef} className="relative">
              <button
                type="button"
                onClick={() => setHealthOpen((prev) => !prev)}
                aria-expanded={healthOpen}
                className={cn(
                  "inline-flex items-center gap-1.5 rounded-md px-2 py-1 text-xs font-semibold transition-colors hover:bg-[#F5F3F0]",
                  allOk
                    ? "text-[#047857]"
                    : healthError
                    ? "text-[#B91C1C]"
                    : "text-[#B45309]"
                )}
              >
                <span
                  className={cn(
                    "h-2 w-2 rounded-xs",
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
                        aria-label="Tutup status integrasi"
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
                              "inline-flex items-center gap-1.5 font-semibold",
                              item.ok ? "text-[#047857]" : "text-[#9CA3AF]"
                            )}
                          >
                            <span
                              className={cn(
                                "h-1.5 w-1.5 rounded-xs",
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
          </div>

          {/* Active Page Content */}
          <main className="flex flex-1 flex-col gap-4">{children}</main>
        </div>
      </div>

      {/* Mobile Floating Drop-Up Menu (Speed-Dial FAB, < md) */}
      <div className="md:hidden">
        {/* Subtle Backdrop when open */}
        <AnimatePresence>
          {mobileMenuOpen && (
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.18 }}
              onClick={() => setMobileMenuOpen(false)}
              className="fixed inset-0 z-30 bg-[#1C1917]/25 backdrop-blur-[1.5px]"
            />
          )}
        </AnimatePresence>

        {/* Drop-Up Staggered Menu Stack */}
        <div className="fixed bottom-[max(1.25rem,env(safe-area-inset-bottom))] right-4 z-40 flex flex-col items-end">
          <AnimatePresence>
            {mobileMenuOpen && (
              <motion.nav
                aria-label="Menu navigasi mobile"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="mb-3 flex flex-col items-end gap-2"
              >
                {NAV_ITEMS.map((item, idx) => {
                  const Icon = item.icon;
                  const active = activePage === item.id;
                  const showBadge =
                    item.id === "command-center" && pendingApprovalCount > 0;
                  const reverseIdx = NAV_ITEMS.length - 1 - idx;

                  return (
                    <motion.button
                      key={item.id}
                      type="button"
                      initial={{ opacity: 0, y: 18, scale: 0.9 }}
                      animate={{ opacity: 1, y: 0, scale: 1 }}
                      exit={{ opacity: 0, y: 12, scale: 0.92 }}
                      transition={{
                        type: "spring",
                        stiffness: 480,
                        damping: 28,
                        delay: reverseIdx * 0.03,
                      }}
                      whileTap={{ scale: 0.97 }}
                      onClick={() => {
                        onNavigate(item.id);
                        setMobileMenuOpen(false);
                      }}
                      aria-current={active ? "page" : undefined}
                      className={cn(
                        "flex items-center gap-2.5 rounded-xl border px-3.5 py-2.5 text-[13px] font-semibold shadow-[0_8px_24px_rgba(28,25,23,0.12)] transition-colors",
                        active
                          ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#ECE8E4] bg-white text-[#1C1917] hover:bg-[#F5F3F0]"
                      )}
                    >
                      <span>{item.label}</span>
                      {showBadge && (
                        <span className="rounded bg-[#B45309] px-1.5 py-0.5 text-[10px] font-bold text-white tabular-nums">
                          {pendingApprovalCount}
                        </span>
                      )}
                      <Icon
                        className={cn(
                          "h-4 w-4 shrink-0",
                          active ? "text-[#1D4ED8]" : "text-[#6B645E]"
                        )}
                      />
                    </motion.button>
                  );
                })}
              </motion.nav>
            )}
          </AnimatePresence>

          {/* Circular Floating Trigger Button (FAB) */}
          <motion.button
            data-tour="sidebar-nav-mobile"
            type="button"
            aria-label={mobileMenuOpen ? "Tutup menu" : "Buka menu navigasi"}
            aria-expanded={mobileMenuOpen}
            whileHover={{ scale: 1.04 }}
            whileTap={{ scale: 0.92 }}
            onClick={() => setMobileMenuOpen((prev) => !prev)}
            className="relative flex h-14 w-14 items-center justify-center rounded-full bg-[#1D4ED8] text-white shadow-[0_10px_28px_rgba(29,78,216,0.35)] transition-colors hover:bg-[#1E40AF] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]"
          >
            <motion.span
              animate={{ rotate: mobileMenuOpen ? 45 : 0 }}
              transition={{ type: "spring", stiffness: 440, damping: 24 }}
              className="inline-flex items-center justify-center"
            >
              <Plus className="h-6 w-6 stroke-[2.25]" />
            </motion.span>

            {pendingApprovalCount > 0 && !mobileMenuOpen && (
              <span className="absolute -right-0.5 -top-0.5 flex h-5 min-w-5 items-center justify-center rounded-full border-2 border-white bg-[#B45309] px-1 text-[10px] font-bold text-white tabular-nums">
                {pendingApprovalCount}
              </span>
            )}
          </motion.button>
        </div>
      </div>

      {/* Logout Confirmation Modal */}
      <AnimatePresence>
        {logoutConfirmOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="logout-confirm-title"
            className="fixed inset-0 z-50 flex items-center justify-center p-4"
          >
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={() => setLogoutConfirmOpen(false)}
              className="absolute inset-0 bg-[#1C1917]/35 backdrop-blur-[2px]"
            />

            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="relative z-10 w-full max-w-[380px] rounded-2xl border border-[#ECE8E4] bg-white p-5 shadow-[0_24px_64px_rgba(28,25,23,0.18)]"
            >
              <div className="flex items-start gap-3">
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#FEF2F2] text-[#B91C1C]">
                  <LogOut className="h-5 w-5" />
                </div>
                <div className="min-w-0 flex-1">
                  <h2
                    id="logout-confirm-title"
                    className="font-display text-base font-bold text-[#1C1917]"
                  >
                    Keluar dari akun?
                  </h2>
                  <p className="mt-1 text-[13px] leading-relaxed text-[#6B645E]">
                    Kamu akan keluar dari sesi{" "}
                    <strong className="font-semibold text-[#1C1917]">
                      {userName}
                    </strong>{" "}
                    ({userEmail}) dan kembali ke halaman utama.
                  </p>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-end gap-2 border-t border-[#ECE8E4] pt-4">
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setLogoutConfirmOpen(false)}
                >
                  Batal
                </Button>
                <Button
                  size="sm"
                  variant="danger-outline"
                  onClick={() => {
                    setLogoutConfirmOpen(false);
                    onLogout();
                  }}
                  className="border-[#B91C1C] bg-[#B91C1C] text-white hover:border-[#991B1B] hover:bg-[#991B1B] hover:text-white"
                >
                  <LogOut className="h-3.5 w-3.5" />
                  Ya, keluar
                </Button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
}
