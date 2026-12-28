import { useEffect, useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Bot,
  Briefcase,
  CalendarClock,
  CornerDownLeft,
  LayoutGrid,
  ReceiptText,
  Search,
  Send,
  Sparkles,
  Users,
} from "lucide-react";
import type { NavPage } from "@/components/layout/AppShell";
import { AGENT_PRESETS } from "@/components/command-center/AgentCommandBox";
import { cn } from "@/lib/utils";

interface CommandItem {
  id: string;
  group: "Aksi AI Agent" | "Navigasi Halaman" | "Bantuan";
  label: string;
  hint: string;
  keywords: string;
  icon: typeof LayoutGrid;
  action: () => void;
}

interface CommandPaletteProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  onNavigate: (page: NavPage) => void;
  onRunPreset: (trigger: string, prompt: string) => void;
  onOpenGuide: () => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function CommandPalette({
  open,
  onOpenChange,
  onNavigate,
  onRunPreset,
  onOpenGuide,
}: CommandPaletteProps) {
  const [query, setQuery] = useState("");
  const [selectedIdx, setSelectedIdx] = useState(0);
  const inputRef = useRef<HTMLInputElement | null>(null);

  // Global Ctrl+K / Cmd+K shortcut
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === "k") {
        e.preventDefault();
        onOpenChange(!open);
      } else if (open && e.key === "Escape") {
        e.preventDefault();
        onOpenChange(false);
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onOpenChange]);

  useEffect(() => {
    if (open) {
      setQuery("");
      setSelectedIdx(0);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    }
  }, [open]);

  const items = useMemo<CommandItem[]>(() => {
    const closeAnd = (fn: () => void) => () => {
      onOpenChange(false);
      fn();
    };

    const aiItems: CommandItem[] = AGENT_PRESETS.map((p) => ({
      id: `ai-${p.id}`,
      group: "Aksi AI Agent",
      label: p.label,
      hint: "Siapkan prompt di Command Center",
      keywords: `ai agent preset ${p.label} ${p.trigger}`,
      icon: Sparkles,
      action: closeAnd(() => onRunPreset(p.trigger, p.prompt)),
    }));

    const navItems: CommandItem[] = [
      {
        id: "nav-command-center",
        group: "Navigasi Halaman",
        label: "Command Center",
        hint: "KPI arus kas, AI Agent & Approval Gate",
        keywords: "beranda dashboard home kpi approval",
        icon: LayoutGrid,
        action: closeAnd(() => onNavigate("command-center")),
      },
      {
        id: "nav-projects",
        group: "Navigasi Halaman",
        label: "Proyek & Termin",
        hint: "Daftar proyek & progress pembayaran termin",
        keywords: "proyek project milestone termin",
        icon: Briefcase,
        action: closeAnd(() => onNavigate("projects")),
      },
      {
        id: "nav-invoices",
        group: "Navigasi Halaman",
        label: "Invoice & Pembayaran",
        hint: "Tagihan, link Midtrans, & PDF invoice",
        keywords: "invoice tagihan midtrans pdf bayar",
        icon: ReceiptText,
        action: closeAnd(() => onNavigate("invoices")),
      },
      {
        id: "nav-schedules",
        group: "Navigasi Halaman",
        label: "Jadwal Tagihan",
        hint: "Penagihan otomatis multi-klien",
        keywords: "jadwal schedule otomatis batch wa",
        icon: CalendarClock,
        action: closeAnd(() => onNavigate("schedules")),
      },
      {
        id: "nav-rate-cards",
        group: "Navigasi Halaman",
        label: "Rate Card & Klien",
        hint: "Daftar tarif layanan & direktori klien",
        keywords: "rate card tarif harga jasa klien",
        icon: Users,
        action: closeAnd(() => onNavigate("rate-cards")),
      },
      {
        id: "nav-notifications",
        group: "Navigasi Halaman",
        label: "Log Notifikasi",
        hint: "Riwayat pengiriman Email & WhatsApp",
        keywords: "log notifikasi email whatsapp fonnte resend",
        icon: Send,
        action: closeAnd(() => onNavigate("notifications")),
      },
      {
        id: "nav-telegram",
        group: "Navigasi Halaman",
        label: "Integrasi Telegram",
        hint: "Hubungkan bot Telegram untuk approval dari HP",
        keywords: "telegram bot pairing integrasi",
        icon: Bot,
        action: closeAnd(() => onNavigate("telegram")),
      },
    ];

    const helpItems: CommandItem[] = [
      {
        id: "help-tour",
        group: "Bantuan",
        label: "Putar Ulang Tur Panduan (6 Langkah)",
        hint: "Spotlight tour interaktif di Command Center",
        keywords: "panduan tur help tour guide",
        icon: BookOpen,
        action: closeAnd(() => onOpenGuide()),
      },
    ];

    return [...aiItems, ...navItems, ...helpItems];
  }, [onNavigate, onOpenChange, onOpenGuide, onRunPreset]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.label.toLowerCase().includes(q) ||
        item.hint.toLowerCase().includes(q) ||
        item.keywords.toLowerCase().includes(q)
    );
  }, [items, query]);

  useEffect(() => {
    setSelectedIdx(0);
  }, [query]);

  const handleInputKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      e.preventDefault();
      setSelectedIdx((i) => (filtered.length > 0 ? (i + 1) % filtered.length : 0));
    } else if (e.key === "ArrowUp") {
      e.preventDefault();
      setSelectedIdx((i) =>
        filtered.length > 0 ? (i - 1 + filtered.length) % filtered.length : 0
      );
    } else if (e.key === "Enter" && filtered[selectedIdx]) {
      e.preventDefault();
      filtered[selectedIdx].action();
    }
  };

  // Group filtered items preserving order
  const groups = useMemo(() => {
    const order: CommandItem["group"][] = [
      "Aksi AI Agent",
      "Navigasi Halaman",
      "Bantuan",
    ];
    return order
      .map((g) => ({
        name: g,
        entries: filtered.filter((item) => item.group === g),
      }))
      .filter((g) => g.entries.length > 0);
  }, [filtered]);

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Quick Command Palette"
          className="fixed inset-0 z-50 flex items-start justify-center px-4 pt-[12vh]"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.15 }}
            onClick={() => onOpenChange(false)}
            className="absolute inset-0 bg-[#1C1917]/35 backdrop-blur-[2px]"
          />

          {/* Palette Panel */}
          <motion.div
            initial={{ opacity: 0, scale: 0.97, y: -8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: -6 }}
            transition={{ duration: 0.18, ease: EASE }}
            className="relative z-10 w-full max-w-[540px] overflow-hidden rounded-2xl border border-[#ECE8E4] bg-white shadow-[0_24px_64px_rgba(28,25,23,0.2)]"
          >
            {/* Search Input */}
            <div className="flex items-center gap-2.5 border-b border-[#ECE8E4] px-4 py-3">
              <Search className="h-4 w-4 shrink-0 text-[#6B645E]" />
              <input
                ref={inputRef}
                type="text"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                onKeyDown={handleInputKeyDown}
                placeholder="Ketik halaman atau perintah AI (mis. Invoice, Quotation, Telegram)..."
                className="w-full bg-transparent text-sm text-[#1C1917] placeholder:text-[#6B645E] focus:outline-none"
              />
              <kbd className="font-mono-code hidden shrink-0 rounded border border-[#DAD5CF] bg-[#F5F3F0] px-1.5 py-0.5 text-[11px] text-[#6B645E] sm:inline">
                ESC
              </kbd>
            </div>

            {/* Results List */}
            <div className="max-h-[58vh] overflow-y-auto p-2">
              {groups.length === 0 ? (
                <div className="py-10 text-center text-xs text-[#6B645E]">
                  Tidak ada perintah atau halaman yang cocok dengan &ldquo;
                  {query}&rdquo;.
                </div>
              ) : (
                groups.map((group) => (
                  <div key={group.name} className="mb-2 last:mb-0">
                    <div className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#6B645E]">
                      {group.name}
                    </div>
                    <div className="space-y-0.5">
                      {group.entries.map((item) => {
                        const flatIdx = filtered.findIndex(
                          (f) => f.id === item.id
                        );
                        const isSelected = flatIdx === selectedIdx;
                        const Icon = item.icon;

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onMouseEnter={() => setSelectedIdx(flatIdx)}
                            onClick={item.action}
                            className={cn(
                              "flex w-full items-center justify-between gap-3 rounded-lg px-2.5 py-2 text-left transition-colors",
                              isSelected
                                ? "bg-[#EFF6FF] text-[#1D4ED8]"
                                : "text-[#1C1917] hover:bg-[#F5F3F0]"
                            )}
                          >
                            <div className="flex min-w-0 items-center gap-2.5">
                              <Icon
                                className={cn(
                                  "h-4 w-4 shrink-0",
                                  isSelected
                                    ? "text-[#1D4ED8]"
                                    : "text-[#6B645E]"
                                )}
                              />
                              <div className="min-w-0">
                                <div className="truncate text-[13px] font-semibold">
                                  {item.label}
                                </div>
                                <div className="truncate text-xs text-[#6B645E]">
                                  {item.hint}
                                </div>
                              </div>
                            </div>

                            {isSelected && (
                              <CornerDownLeft className="h-3.5 w-3.5 shrink-0 text-[#1D4ED8]" />
                            )}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Footer Hints */}
            <div className="flex items-center justify-between border-t border-[#ECE8E4] bg-[#F5F3F0]/60 px-4 py-2 text-[11px] text-[#6B645E]">
              <span>Gunakan ↑ ↓ untuk memilih, Enter untuk membuka</span>
              <span className="font-mono-code font-medium">Ctrl + K</span>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
