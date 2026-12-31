import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  ArrowRight,
  Check,
  ChevronDown,
  ChevronUp,
  Rocket,
  X,
} from "lucide-react";
import { cn } from "@/lib/utils";

const DISMISSED_STORAGE_PREFIX = "kawaldeal_quickstart_dismissed_v1:";
const QUICKSTART_RESET_EVENT = "kawaldeal:quickstart-reset";

function getDismissedKey(email?: string): string {
  const normalized = (email || "guest").trim().toLowerCase();
  return `${DISMISSED_STORAGE_PREFIX}${normalized}`;
}

export function isQuickStartDismissed(email?: string): boolean {
  try {
    return localStorage.getItem(getDismissedKey(email)) === "1";
  } catch {
    return false;
  }
}

export function resetQuickStartDismissed(email?: string): void {
  try {
    localStorage.removeItem(getDismissedKey(email));
  } catch {
    // ignore storage errors
  }
  window.dispatchEvent(new Event(QUICKSTART_RESET_EVENT));
}

function writeDismissed(email: string | undefined, dismissed: boolean): void {
  try {
    if (dismissed) {
      localStorage.setItem(getDismissedKey(email), "1");
    } else {
      localStorage.removeItem(getDismissedKey(email));
    }
  } catch {
    // ignore storage errors
  }
}

export interface QuickStartStep {
  id: string;
  title: string;
  description: string;
  completed: boolean;
  actionLabel: string;
  onAction: () => void;
}

interface QuickStartChecklistCardProps {
  userEmail?: string;
  steps: QuickStartStep[];
}

export function QuickStartChecklistCard({
  userEmail,
  steps,
}: QuickStartChecklistCardProps) {
  const [dismissed, setDismissed] = useState(() =>
    isQuickStartDismissed(userEmail)
  );
  const [collapsed, setCollapsed] = useState(false);

  useEffect(() => {
    setDismissed(isQuickStartDismissed(userEmail));
  }, [userEmail]);

  useEffect(() => {
    const handleReset = () => {
      setDismissed(isQuickStartDismissed(userEmail));
      setCollapsed(false);
    };
    window.addEventListener(QUICKSTART_RESET_EVENT, handleReset);
    return () =>
      window.removeEventListener(QUICKSTART_RESET_EVENT, handleReset);
  }, [userEmail]);

  const completedCount = steps.filter((s) => s.completed).length;
  const totalCount = steps.length;
  const allCompleted = totalCount > 0 && completedCount === totalCount;
  const progressPct =
    totalCount > 0 ? Math.round((completedCount / totalCount) * 100) : 0;

  // Auto-hide when all 5 steps are completed or user explicitly dismissed
  if (dismissed || allCompleted) {
    return null;
  }

  const nextStepIndex = steps.findIndex((s) => !s.completed);

  const handleDismiss = () => {
    writeDismissed(userEmail, true);
    setDismissed(true);
  };

  return (
    <motion.section
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      aria-label="Panduan Mulai Cepat"
      className="rounded-xl border border-[#ECE8E4] bg-white p-4 sm:p-5"
    >
      {/* Header Row */}
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex min-w-0 items-start gap-3">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]">
            <Rocket className="h-4 w-4" />
          </div>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h2 className="text-sm font-semibold text-[#1C1917] sm:text-base">
                Mulai Cepat
              </h2>
              <span className="rounded bg-[#EFF6FF] px-2 py-0.5 text-[11px] font-semibold text-[#1D4ED8] tabular-nums">
                {completedCount} dari {totalCount} selesai
              </span>
            </div>
            <p className="mt-0.5 text-xs text-[#6B645E]">
              Selesaikan 5 misi pertama agar seluruh alur penawaran, penagihan,
              dan kontrol Telegram berjalan penuh.
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-1.5">
          <button
            type="button"
            onClick={() => setCollapsed((prev) => !prev)}
            aria-expanded={!collapsed}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#ECE8E4] bg-white px-2.5 py-1 text-xs font-medium text-[#6B645E] transition-colors hover:bg-[#F5F3F0] hover:text-[#1C1917]"
          >
            {collapsed ? (
              <>
                Tampilkan
                <ChevronDown className="h-3.5 w-3.5" />
              </>
            ) : (
              <>
                Ringkas
                <ChevronUp className="h-3.5 w-3.5" />
              </>
            )}
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="inline-flex cursor-pointer items-center gap-1 rounded-md border border-[#ECE8E4] bg-white px-2.5 py-1 text-xs font-medium text-[#6B645E] transition-colors hover:border-[#F6CFCF] hover:bg-[#FEF2F2] hover:text-[#B91C1C]"
          >
            <X className="h-3.5 w-3.5" />
            Sembunyikan
          </button>
        </div>
      </div>

      {/* Progress Bar (Zero-pill rounded-xs) */}
      <div className="mt-3.5 flex items-center gap-3">
        <div className="h-2 flex-1 overflow-hidden rounded-xs bg-[#F5F3F0]">
          <motion.div
            initial={{ width: 0 }}
            animate={{ width: `${progressPct}%` }}
            transition={{ duration: 0.45, ease: [0.22, 1, 0.36, 1] }}
            className="h-full rounded-xs bg-[#1D4ED8]"
          />
        </div>
        <span className="font-mono-code shrink-0 text-xs font-semibold text-[#1C1917] tabular-nums">
          {progressPct}%
        </span>
      </div>

      {/* 5 Checklist Items */}
      <AnimatePresence initial={false}>
        {!collapsed && (
          <motion.ol
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
            className="mt-4 divide-y divide-[#ECE8E4] overflow-hidden rounded-lg border border-[#ECE8E4]"
          >
            {steps.map((step, index) => {
              const isCurrent = index === nextStepIndex;
              return (
                <li
                  key={step.id}
                  className={cn(
                    "flex flex-col gap-2.5 px-3.5 py-3 transition-colors sm:flex-row sm:items-center sm:justify-between",
                    step.completed
                      ? "bg-[#FAF8F5]/70"
                      : isCurrent
                      ? "bg-[#EFF6FF]/40"
                      : "bg-white hover:bg-[#FAF8F5]/60"
                  )}
                >
                  <div className="flex min-w-0 items-start gap-3">
                    <span
                      className={cn(
                        "mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded border text-[11px] font-bold tabular-nums",
                        step.completed
                          ? "border-[#047857] bg-[#047857] text-white"
                          : isCurrent
                          ? "border-[#1D4ED8] bg-[#EFF6FF] text-[#1D4ED8]"
                          : "border-[#DAD5CF] bg-white text-[#6B645E]"
                      )}
                    >
                      {step.completed ? (
                        <Check className="h-3.5 w-3.5" strokeWidth={2.75} />
                      ) : (
                        index + 1
                      )}
                    </span>
                    <div className="min-w-0">
                      <div
                        className={cn(
                          "text-[13px] font-semibold",
                          step.completed
                            ? "text-[#6B645E] line-through"
                            : "text-[#1C1917]"
                        )}
                      >
                        {step.title}
                      </div>
                      <p className="mt-0.5 text-xs text-[#6B645E]">
                        {step.description}
                      </p>
                    </div>
                  </div>

                  <div className="flex shrink-0 items-center pl-8 sm:pl-0">
                    {step.completed ? (
                      <span className="inline-flex items-center gap-1 rounded bg-[#ECFDF5] px-2 py-1 text-[11px] font-semibold text-[#047857]">
                        <Check className="h-3 w-3" />
                        Selesai
                      </span>
                    ) : (
                      <button
                        type="button"
                        onClick={step.onAction}
                        className={cn(
                          "inline-flex cursor-pointer items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors",
                          isCurrent
                            ? "bg-[#1D4ED8] text-white hover:bg-[#1E40AF]"
                            : "border border-[#ECE8E4] bg-white text-[#1C1917] hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                        )}
                      >
                        {step.actionLabel}
                        <ArrowRight className="h-3.5 w-3.5" />
                      </button>
                    )}
                  </div>
                </li>
              );
            })}
          </motion.ol>
        )}
      </AnimatePresence>
    </motion.section>
  );
}
