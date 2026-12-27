import { Check, Loader2 } from "lucide-react";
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
    <section className="rounded-xl border border-[#ECE8E4] bg-white p-5">
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-base font-semibold text-[#1C1917]">
          Aktivitas agen
        </h2>
        <StatusChip tone={isStreaming ? "primary" : "primary"}>
          {isStreaming && <Loader2 className="h-3 w-3 animate-spin" />}
          {isStreaming ? "Berjalan" : "Langsung"}
        </StatusChip>
      </div>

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
          {steps.map((step, idx) => {
            const isLast = idx === steps.length - 1;
            const isGate = step.step_type === "approval_gate";
            const isFinal = step.step_type === "final";

            return (
              <li key={step.id || `${step.step_number}-${idx}`} className="relative flex gap-3 pb-4 last:pb-0">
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
                    <span className="h-2 w-2 rounded-full bg-[#B45309]" />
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
              </li>
            );
          })}
        </ol>
      )}

      {technicalPayloads.length > 0 && (
        <details className="mt-4 border-t border-[#ECE8E4] pt-3">
          <summary className="cursor-pointer text-xs font-medium text-[#6B645E] hover:text-[#1C1917]">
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
