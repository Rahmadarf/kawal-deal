import { useCallback, useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { X } from "lucide-react";
import { Button } from "@/components/ui/primitives";

const TOUR_STORAGE_KEY = "kawaldeal_feature_tour_seen_v1";

export function hasSeenFeatureTour(): boolean {
  try {
    return localStorage.getItem(TOUR_STORAGE_KEY) === "true";
  } catch {
    return false;
  }
}

export function markFeatureTourSeen(): void {
  try {
    localStorage.setItem(TOUR_STORAGE_KEY, "true");
  } catch {
    // ignore storage errors
  }
}

type Placement = "bottom" | "top" | "right" | "left";

interface SpotlightStep {
  target: string;
  fallbackTarget?: string;
  title: string;
  description: string;
  preferredPlacement: Placement;
}

const SPOTLIGHT_STEPS: SpotlightStep[] = [
  {
    target: "cashflow-kpi",
    title: "Ringkasan Arus Kas",
    description:
      "Pantau langsung Total Masuk, Menunggu Bayar, Jatuh Tempo, dan jumlah aksi AI yang butuh persetujuanmu.",
    preferredPlacement: "bottom",
  },
  {
    target: "agent-command",
    title: "Mulai Tugas Baru",
    description:
      "Pilih 3 preset cepat (Quotation, Invoice Midtrans, Overdue) atau ketik brief klien, lalu klik Jalankan agen.",
    preferredPlacement: "left",
  },
  {
    target: "agent-trace",
    title: "Aktivitas Agen (Live Trace)",
    description:
      "Lihat langkah berpikir dan pemanggilan data AI secara real-time via SSE, lengkap dengan detail JSON.",
    preferredPlacement: "left",
  },
  {
    target: "approval-inbox",
    title: "Approval Gate Inbox",
    description:
      "Semua pengiriman Email, WhatsApp, dan link Midtrans berhenti di sini. Edit nominal & draf lalu setujui.",
    preferredPlacement: "right",
  },
  {
    target: "sidebar-nav",
    fallbackTarget: "sidebar-nav-mobile",
    title: "Menu Navigasi & Master Data",
    description:
      "Kelola Proyek & Termin, Invoice Midtrans, Jadwal Tagihan multi-klien, Rate Card, serta Log Notifikasi.",
    preferredPlacement: "right",
  },
  {
    target: "header-status",
    title: "Panduan & Status Sistem",
    description:
      "Cek koneksi Backend, Supabase, OpenAI, Midtrans, Resend & WA di sini—dan putar ulang tur lewat tombol Panduan.",
    preferredPlacement: "bottom",
  },
];

interface RectBox {
  top: number;
  left: number;
  width: number;
  height: number;
}

const POPOVER_WIDTH = 328;
const POPOVER_EST_HEIGHT = 176;
const CUTOUT_PAD = 6;
const GAP = 14;
const VIEWPORT_MARGIN = 12;
const EASE = [0.22, 1, 0.36, 1] as const;

function findVisibleTarget(step: SpotlightStep): HTMLElement | null {
  const candidates = [step.target, step.fallbackTarget].filter(
    Boolean
  ) as string[];
  for (const attr of candidates) {
    const el = document.querySelector<HTMLElement>(`[data-tour="${attr}"]`);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.width > 0 && r.height > 0) return el;
    }
  }
  return null;
}

function computePopoverPosition(
  rect: RectBox,
  preferred: Placement
): {
  top: number;
  left: number;
  placement: Placement;
  arrowOffset: number;
} {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const pw = Math.min(POPOVER_WIDTH, vw - VIEWPORT_MARGIN * 2);

  const spaceRight = vw - (rect.left + rect.width);
  const spaceLeft = rect.left;
  const spaceBottom = vh - (rect.top + rect.height);
  const spaceTop = rect.top;

  let placement: Placement = preferred;

  // Smart fallback if preferred side lacks space (e.g. mobile/narrow screens)
  if (placement === "right" && spaceRight < pw + GAP + VIEWPORT_MARGIN) {
    placement = spaceBottom >= POPOVER_EST_HEIGHT + GAP ? "bottom" : "top";
  } else if (placement === "left" && spaceLeft < pw + GAP + VIEWPORT_MARGIN) {
    placement = spaceBottom >= POPOVER_EST_HEIGHT + GAP ? "bottom" : "top";
  } else if (
    placement === "bottom" &&
    spaceBottom < POPOVER_EST_HEIGHT + GAP + VIEWPORT_MARGIN &&
    spaceTop > spaceBottom
  ) {
    placement = "top";
  } else if (
    placement === "top" &&
    spaceTop < POPOVER_EST_HEIGHT + GAP + VIEWPORT_MARGIN &&
    spaceBottom > spaceTop
  ) {
    placement = "bottom";
  }

  let top = 0;
  let left = 0;
  let arrowOffset = 24;

  if (placement === "bottom") {
    top = rect.top + rect.height + CUTOUT_PAD + GAP;
    left = rect.left + rect.width / 2 - pw / 2;
    left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(vw - pw - VIEWPORT_MARGIN, left)
    );
    top = Math.min(vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN, top);
    arrowOffset = Math.max(
      18,
      Math.min(pw - 24, rect.left + rect.width / 2 - left)
    );
  } else if (placement === "top") {
    top = rect.top - CUTOUT_PAD - GAP - POPOVER_EST_HEIGHT;
    left = rect.left + rect.width / 2 - pw / 2;
    left = Math.max(
      VIEWPORT_MARGIN,
      Math.min(vw - pw - VIEWPORT_MARGIN, left)
    );
    top = Math.max(VIEWPORT_MARGIN, top);
    arrowOffset = Math.max(
      18,
      Math.min(pw - 24, rect.left + rect.width / 2 - left)
    );
  } else if (placement === "right") {
    left = rect.left + rect.width + CUTOUT_PAD + GAP;
    top = rect.top + Math.min(rect.height / 2, 120) - POPOVER_EST_HEIGHT / 2;
    top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN, top)
    );
    arrowOffset = Math.max(
      20,
      Math.min(
        POPOVER_EST_HEIGHT - 24,
        rect.top + Math.min(rect.height / 2, 120) - top
      )
    );
  } else {
    // left
    left = rect.left - CUTOUT_PAD - GAP - pw;
    top = rect.top + Math.min(rect.height / 2, 120) - POPOVER_EST_HEIGHT / 2;
    top = Math.max(
      VIEWPORT_MARGIN,
      Math.min(vh - POPOVER_EST_HEIGHT - VIEWPORT_MARGIN, top)
    );
    arrowOffset = Math.max(
      20,
      Math.min(
        POPOVER_EST_HEIGHT - 24,
        rect.top + Math.min(rect.height / 2, 120) - top
      )
    );
  }

  return { top, left, placement, arrowOffset };
}

interface FeatureTourModalProps {
  open: boolean;
  onClose: () => void;
}

export function FeatureTourModal({ open, onClose }: FeatureTourModalProps) {
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState<RectBox | null>(null);

  const step = SPOTLIGHT_STEPS[index];
  const isFirst = index === 0;
  const isLast = index === SPOTLIGHT_STEPS.length - 1;

  const measureTarget = useCallback(() => {
    if (!open) return;
    const el = findVisibleTarget(SPOTLIGHT_STEPS[index]);
    if (!el) {
      setRect(null);
      return;
    }
    const r = el.getBoundingClientRect();
    setRect({
      top: r.top,
      left: r.left,
      width: r.width,
      height: r.height,
    });
  }, [open, index]);

  // Reset to step 0 when opened
  useEffect(() => {
    if (open) {
      setIndex(0);
    }
  }, [open]);

  // Auto-scroll target into view & measure
  useEffect(() => {
    if (!open) return;
    const el = findVisibleTarget(SPOTLIGHT_STEPS[index]);
    if (el) {
      el.scrollIntoView({ behavior: "smooth", block: "center", inline: "nearest" });
    }
    measureTarget();
    const t1 = window.setTimeout(measureTarget, 160);
    const t2 = window.setTimeout(measureTarget, 420);

    window.addEventListener("resize", measureTarget);
    window.addEventListener("scroll", measureTarget, true);
    return () => {
      window.clearTimeout(t1);
      window.clearTimeout(t2);
      window.removeEventListener("resize", measureTarget);
      window.removeEventListener("scroll", measureTarget, true);
    };
  }, [open, index, measureTarget]);

  const handleClose = useCallback(() => {
    markFeatureTourSeen();
    onClose();
  }, [onClose]);

  // Keyboard navigation
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") handleClose();
      else if (e.key === "ArrowRight") {
        setIndex((i) => Math.min(SPOTLIGHT_STEPS.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, handleClose]);

  if (!open) return null;

  const cutout = rect
    ? {
        x: Math.max(4, rect.left - CUTOUT_PAD),
        y: Math.max(4, rect.top - CUTOUT_PAD),
        w: rect.width + CUTOUT_PAD * 2,
        h: rect.height + CUTOUT_PAD * 2,
      }
    : null;

  const popoverPos = rect
    ? computePopoverPosition(rect, step.preferredPlacement)
    : {
        top: Math.max(80, window.innerHeight / 2 - POPOVER_EST_HEIGHT / 2),
        left: Math.max(
          VIEWPORT_MARGIN,
          window.innerWidth / 2 - POPOVER_WIDTH / 2
        ),
        placement: "bottom" as Placement,
        arrowOffset: POPOVER_WIDTH / 2,
      };

  return (
    <AnimatePresence>
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="spotlight-tour-title"
        className="fixed inset-0 z-50"
      >
        {/* Dimmed Overlay with SVG Cutout Highlight */}
        <motion.svg
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: 0.2 }}
          onClick={handleClose}
          className="fixed inset-0 h-full w-full"
        >
          <defs>
            <mask id="kawaldeal-spotlight-mask">
              <rect x="0" y="0" width="100%" height="100%" fill="white" />
              {cutout && (
                <motion.rect
                  animate={{
                    x: cutout.x,
                    y: cutout.y,
                    width: cutout.w,
                    height: cutout.h,
                  }}
                  transition={{ duration: 0.28, ease: EASE }}
                  rx={12}
                  ry={12}
                  fill="black"
                />
              )}
            </mask>
          </defs>
          <rect
            x="0"
            y="0"
            width="100%"
            height="100%"
            fill="rgba(28, 25, 23, 0.54)"
            mask="url(#kawaldeal-spotlight-mask)"
          />
        </motion.svg>

        {/* Crisp Cobalt Highlight Frame around active element */}
        {cutout && (
          <motion.div
            aria-hidden="true"
            animate={{
              top: cutout.y,
              left: cutout.x,
              width: cutout.w,
              height: cutout.h,
            }}
            transition={{ duration: 0.28, ease: EASE }}
            className="pointer-events-none fixed rounded-xl ring-2 ring-[#1D4ED8] shadow-[0_0_0_4px_rgba(29,78,216,0.18)]"
          />
        )}

        {/* Anchored Popover Card with Directional Arrow (lais.web.id style) */}
        <motion.div
          key={step.target}
          initial={{ opacity: 0, scale: 0.96 }}
          animate={{
            opacity: 1,
            scale: 1,
            top: popoverPos.top,
            left: popoverPos.left,
          }}
          exit={{ opacity: 0, scale: 0.96 }}
          transition={{ duration: 0.24, ease: EASE }}
          style={{
            width: Math.min(POPOVER_WIDTH, window.innerWidth - VIEWPORT_MARGIN * 2),
          }}
          className="fixed z-10 rounded-xl border border-[#ECE8E4] bg-white p-4 shadow-[0_20px_50px_rgba(28,25,23,0.22)]"
        >
          {/* Directional Arrow pointing directly at target element */}
          {cutout && popoverPos.placement === "bottom" && (
            <span
              aria-hidden="true"
              style={{ left: popoverPos.arrowOffset - 6 }}
              className="absolute -top-[6px] h-3 w-3 rotate-45 border-l border-t border-[#ECE8E4] bg-white"
            />
          )}
          {cutout && popoverPos.placement === "top" && (
            <span
              aria-hidden="true"
              style={{ left: popoverPos.arrowOffset - 6 }}
              className="absolute -bottom-[6px] h-3 w-3 rotate-45 border-b border-r border-[#ECE8E4] bg-white"
            />
          )}
          {cutout && popoverPos.placement === "right" && (
            <span
              aria-hidden="true"
              style={{ top: popoverPos.arrowOffset - 6 }}
              className="absolute -left-[6px] h-3 w-3 rotate-45 border-b border-l border-[#ECE8E4] bg-white"
            />
          )}
          {cutout && popoverPos.placement === "left" && (
            <span
              aria-hidden="true"
              style={{ top: popoverPos.arrowOffset - 6 }}
              className="absolute -right-[6px] h-3 w-3 rotate-45 border-r border-t border-[#ECE8E4] bg-white"
            />
          )}

          {/* Top Row: "1 dari 6" + Close */}
          <div className="flex items-center justify-between gap-2">
            <span className="font-mono-code text-xs font-semibold text-[#6B645E]">
              {index + 1} dari {SPOTLIGHT_STEPS.length}
            </span>
            <button
              type="button"
              onClick={handleClose}
              aria-label="Tutup tur"
              className="inline-flex h-6 w-6 items-center justify-center rounded-md text-[#6B645E] transition-colors hover:bg-[#F5F3F0] hover:text-[#1C1917]"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>

          {/* Concise Title + 2-Line Description */}
          <h2
            id="spotlight-tour-title"
            className="font-display mt-1.5 text-[15px] font-bold leading-snug text-[#1C1917]"
          >
            {step.title}
          </h2>
          <p className="mt-1 text-[13px] leading-relaxed text-[#6B645E]">
            {step.description}
          </p>

          {/* Footer: Left Lewati | Right Kembali + Lanjut/Selesai */}
          <div className="mt-4 flex items-center justify-between gap-2 border-t border-[#ECE8E4] pt-3">
            <button
              type="button"
              onClick={handleClose}
              className="text-xs font-medium text-[#6B645E] transition-colors hover:text-[#1C1917]"
            >
              Lewati
            </button>

            <div className="flex items-center gap-1.5">
              {!isFirst && (
                <Button
                  size="sm"
                  variant="secondary"
                  onClick={() => setIndex((i) => Math.max(0, i - 1))}
                >
                  Kembali
                </Button>
              )}

              {!isLast ? (
                <Button
                  size="sm"
                  variant="primary"
                  onClick={() =>
                    setIndex((i) => Math.min(SPOTLIGHT_STEPS.length - 1, i + 1))
                  }
                >
                  Lanjut
                </Button>
              ) : (
                <Button size="sm" variant="primary" onClick={handleClose}>
                  Selesai
                </Button>
              )}
            </div>
          </div>
        </motion.div>
      </div>
    </AnimatePresence>
  );
}
