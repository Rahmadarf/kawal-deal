import { ChevronRight, Play } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

export interface AgentPreset {
  id: string;
  label: string;
  trigger: "brief_intake" | "issue_invoice" | "check_overdue";
  prompt: string;
}

export const AGENT_PRESETS: AgentPreset[] = [
  {
    id: "brief",
    label: "Brief klien jadi quotation",
    trigger: "brief_intake",
    prompt:
      "Klien baru: Andi Wijaya (andi@kopisenja.demo, WA 6281200000003) butuh pembuatan Landing Page + Integrasi Payment Gateway Midtrans untuk toko Kopi Senja, tenggat 2 minggu. Cek rate card saya, pecah jadi 2 milestone (DP 40%, Pelunasan 60%), lalu siapkan quotation untuk dikirim ke email dan WhatsApp klien.",
  },
  {
    id: "invoice",
    label: "Terbitkan invoice + link Midtrans",
    trigger: "issue_invoice",
    prompt:
      "Terbitkan invoice DP 40% sebesar Rp2.000.000 untuk Andi Wijaya (andi@kopisenja.demo, WA 6281200000003) proyek Landing Page Kopi Senja, jatuh tempo 2027-01-15, lengkapi dengan Payment Link Midtrans.",
  },
  {
    id: "overdue",
    label: "Cek invoice jatuh tempo",
    trigger: "check_overdue",
    prompt:
      "Periksa semua invoice yang mendekati atau melewati jatuh tempo di database, lalu siapkan pengingat penagihan email dan WhatsApp yang sesuai untuk klien yang terlambat.",
  },
];

interface AgentCommandBoxProps {
  triggerType: string;
  prompt: string;
  onSelectPreset: (preset: AgentPreset) => void;
  onPromptChange: (value: string) => void;
  onRun: () => void;
  isRunning: boolean;
  errorMessage?: string | null;
}

export function AgentCommandBox({
  triggerType,
  prompt,
  onSelectPreset,
  onPromptChange,
  onRun,
  isRunning,
  errorMessage,
}: AgentCommandBoxProps) {
  return (
    <section
      data-tour="agent-command"
      className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white p-5"
    >
      <h2 className="text-base font-semibold text-[#1C1917]">
        Mulai tugas baru
      </h2>

      <div className="mt-3 space-y-2">
        {AGENT_PRESETS.map((preset) => {
          const active = triggerType === preset.trigger;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className={cn(
                "group flex min-h-[42px] w-full items-center justify-between rounded-lg border px-3.5 text-left text-[13px] font-medium transition-all duration-150 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
                active
                  ? "border-[#BFDBFE] bg-[#EFF6FF] font-semibold text-[#1E40AF]"
                  : "border-[#ECE8E4] bg-white text-[#1C1917] hover:border-[#DAD5CF] hover:bg-[#F5F3F0]"
              )}
            >
              <span>{preset.label}</span>
              <ChevronRight
                className={cn(
                  "h-4 w-4 shrink-0 transition-transform duration-150 group-hover:translate-x-0.5",
                  active ? "text-[#1D4ED8]" : "text-[#6B645E]"
                )}
              />
            </button>
          );
        })}
      </div>

      <textarea
        rows={4}
        value={prompt}
        onChange={(e) => onPromptChange(e.target.value)}
        aria-label="Instruksi untuk agen"
        placeholder="Tempel brief klien atau ketik perintah untuk agen AI..."
        className="kd-input mt-3 w-full resize-none p-3 text-sm leading-relaxed"
      />

      {errorMessage && (
        <div
          role="alert"
          className="mt-2.5 rounded-lg border border-[#F6CFCF] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
        >
          {errorMessage}
        </div>
      )}

      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <span className="text-xs text-[#6B645E]">
          Aksi ke klien selalu berhenti di persetujuan.
        </span>
        <Button
          variant="primary"
          disabled={isRunning || !prompt.trim()}
          onClick={onRun}
        >
          <Play className="h-3.5 w-3.5 fill-current" />
          {isRunning ? "Agen bekerja..." : "Jalankan agen"}
        </Button>
      </div>
    </section>
  );
}
