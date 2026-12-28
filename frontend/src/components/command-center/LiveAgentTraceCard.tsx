import { AnimatePresence, motion } from "framer-motion";
import { Check, Loader2, Sparkles } from "lucide-react";
import type { AgentStep } from "@/lib/api";
import { cn } from "@/lib/utils";
import { StatusChip } from "@/components/ui/primitives";

interface LiveAgentTraceCardProps {
  steps: AgentStep[];
  isStreaming: boolean;
  streamError: string | null;
}

const STEP_LABELS: Record<AgentStep["step_type"], string> = {
  thought: "Menganalisis instruksi",
  tool_call: "Memanggil tool",
  tool_result: "Menerima data",
  approval_gate: "Menunggu persetujuan kamu",
  final: "Selesai",
};

export function LiveAgentTraceCard({
  steps,
  isStreaming,
  streamError,
}: LiveAgentTraceCardProps) {
  const technicalPayloads = steps.filter(
    (s) => s.payload !== undefined && s.payload !== null
  );

  return (
    <section
      data-tour="agent-trace"
      className={cn(
        "kd-card-hover relative overflow-hidden rounded-xl border bg-white p-5 transition-colors",
        isStreaming
          ? "border-[#93C5FD] shadow-[0_0_0_3px_#EFF6FF]"
          : "border-[#ECE8E4]"
      )}
    >
      {/* Top animated progress bar while AI is working */}
      {isStreaming && (
        <div
          aria-hidden="true"
          className="absolute inset-x-0 top-0 h-[3px] overflow-hidden bg-[#DBEAFE]"
        >
          <div className="kd-shimmer-bar h-full w-2/5 rounded-full bg-[#1D4ED8]" />
        </div>
      )}

      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[#1C1917]">
          Aktivitas agen
        </h2>
        <StatusChip tone="primary" bordered={isStreaming}>
          {isStreaming && <Loader2 className="h-3 w-3 animate-spin" />}
          {isStreaming ? "Agen bekerja..." : "Langsung"}
        </StatusChip>
      </div>

      {/* AI Thinking Shimmer Status Banner */}
      <AnimatePresence>
        {isStreaming && (
          <motion.div
            initial={{ opacity: 0, height: 0 }}
            animate={{ opacity: 1, height: "auto" }}
            exit={{ opacity: 0, height: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="kd-shimmer-surface mt-3 flex items-center gap-2.5 rounded-lg border border-[#BFDBFE] px-3.5 py-2.5 text-[13px] font-semibold">
              <Sparkles className="h-4 w-4 shrink-0 animate-pulse text-[#1D4ED8]" />
              <span className="kd-shimmer-text">
                Agen sedang berpikir &amp; mengeksekusi tool secara real-time...
              </span>
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      {streamError && (
        <div className="mt-3 rounded-lg border border-[#F6CFCF] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]">
          {streamError}
        </div>
      )}

      {steps.length === 0 ? (
        <div className="mt-4 rounded-lg border border-dashed border-[#DAD5CF] px-4 py-6 text-center text-[13px] text-[#6B645E]">
          Belum ada eksekusi aktif. Pilih preset di bawah lalu klik{" "}
          <strong className="font-semibold text-[#1C1917]">
            Jalankan agen
          </strong>{" "}
          untuk memantau proses reasoning &amp; tool calling secara real-time.
        </div>
      ) : (
        <ol className="mt-4 space-y-0">
          <AnimatePresence initial={false}>
            {steps.map((step, idx) => {
              const isLast = idx === steps.length - 1;
              const isGate = step.step_type === "approval_gate";
              const isFinal = step.step_type === "final";

              return (
                <motion.li
                  key={step.id || `${step.step_number}-${idx}`}
                  initial={{ opacity: 0, y: 8 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, ease: [0.22, 1, 0.36, 1] }}
                  className="relative flex gap-3 pb-4 last:pb-0"
                >
                  {/* Connector line */}
                  {!isLast && (
                    <span
                      aria-hidden="true"
                      className="absolute left-[9px] top-5 bottom-0 w-px bg-[#DAD5CF]"
                    />
                  )}

                  {/* Status circle */}
                  <span
                    className={cn(
                      "relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full",
                      isGate
                        ? "border-2 border-[#B45309] bg-[#FFFBEB]"
                        : isFinal || !isLast || !isStreaming
                        ? "border border-[#BFE8D6] bg-[#ECFDF5] text-[#047857]"
                        : "border border-[#BFDBFE] bg-[#EFF6FF] text-[#1D4ED8]"
                    )}
                  >
                    {isGate ? (
                      <span className="h-2 w-2 animate-pulse rounded-full bg-[#B45309]" />
                    ) : isLast && isStreaming ? (
                      <Loader2 className="h-3 w-3 animate-spin" />
                    ) : (
                      <Check className="h-3 w-3 stroke-[2.5]" />
                    )}
                  </span>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="text-[13px] font-semibold text-[#1C1917]">
                        {STEP_LABELS[step.step_type] || step.step_type}
                        {step.tool_name && (
                          <span className="font-mono-code ml-1.5 text-[11.5px] font-medium text-[#1D4ED8]">
                            {step.tool_name}
                          </span>
                        )}
                      </span>
                      <span className="text-xs text-[#6B645E] tabular-nums">
                        #{step.step_number}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[13px] leading-snug text-[#6B645E]">
                      {step.content}
                    </p>
                  </div>
                </motion.li>
              );
            })}
          </AnimatePresence>

          {/* Live next-step shimmer skeleton while streaming */}
          {isStreaming && (
            <li className="relative flex gap-3 pt-1">
              <span className="relative z-10 mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full border border-[#93C5FD] bg-[#EFF6FF] text-[#1D4ED8]">
                <Loader2 className="h-3 w-3 animate-spin" />
              </span>
              <div className="flex-1 space-y-1.5 pt-1">
                <div className="kd-shimmer-surface h-3 w-36 rounded-md" />
                <div className="kd-shimmer-surface h-2.5 w-56 rounded-md" />
              </div>
            </li>
          )}
        </ol>
      )}

      {technicalPayloads.length > 0 && (
        <details className="mt-4 border-t border-[#ECE8E4] pt-3">
          <summary className="cursor-pointer text-xs font-medium text-[#6B645E] transition-colors hover:text-[#1C1917]">
            Lihat detail teknis (tool call dan JSON)
          </summary>
          <pre className="font-mono-code mt-2 max-h-48 overflow-auto rounded-lg bg-[#F5F3F0] p-3 text-xs text-[#1C1917]">
            {JSON.stringify(
              technicalPayloads.map((s) => ({
                step: s.step_number,
                type: s.step_type,
                tool: s.tool_name,
                payload: s.payload,
              })),
              null,
              2
            )}
          </pre>
        </details>
      )}
    </section>
  );
}
