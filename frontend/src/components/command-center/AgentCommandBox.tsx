import { ChevronRight, Play, RotateCcw, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { Button } from "@/components/ui/primitives";

export interface AgentPreset {
  id: string;
  label: string;
  description: string;
  trigger: "brief_intake" | "issue_invoice" | "check_overdue";
  prompt: string;
}

export const AGENT_PRESETS: AgentPreset[] = [
  {
    id: "brief",
    label: "Brief klien jadi quotation",
    description: "Daftarkan klien & proyek baru, lalu buat draf quotation",
    trigger: "brief_intake",
    prompt:
      "Klien baru: Andi Wijaya (andi@kopisenja.demo, WA 6281200000003) butuh pembuatan Landing Page + Integrasi Payment Gateway Midtrans untuk toko Kopi Senja, tenggat 2 minggu. Cek rate card saya, pecah jadi 2 milestone (DP 40%, Pelunasan 60%), lalu siapkan quotation untuk dikirim ke email dan WhatsApp klien.",
  },
  {
    id: "invoice",
    label: "Terbitkan invoice + link Midtrans",
    description: "Buat tagihan resmi lengkap dengan Payment Link Midtrans",
    trigger: "issue_invoice",
    prompt:
      "Terbitkan invoice DP 40% sebesar Rp2.000.000 untuk Andi Wijaya (andi@kopisenja.demo, WA 6281200000003) proyek Landing Page Kopi Senja, jatuh tempo 2027-01-15, lengkapi dengan Payment Link Midtrans.",
  },
  {
    id: "overdue",
    label: "Cek invoice jatuh tempo",
    description: "Scan tagihan terlambat & siapkan pengingat Email/WA",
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
  const activePreset =
    AGENT_PRESETS.find((p) => p.trigger === triggerType) ?? AGENT_PRESETS[0];

  return (
    <section
      data-tour="agent-command"
      className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white p-5"
    >
      <h2 className="text-base font-semibold text-[#1C1917]">
        Mulai tugas baru
      </h2>
      <p className="mt-0.5 text-xs text-[#6B645E]">
        Pilih jenis tugas, lalu ubah nama klien & detailnya di kotak bawah.
      </p>

      <div className="mt-3 space-y-2">
        {AGENT_PRESETS.map((preset) => {
          const active = triggerType === preset.trigger;
          return (
            <button
              key={preset.id}
              type="button"
              onClick={() => onSelectPreset(preset)}
              className={cn(
                "group flex w-full items-center justify-between gap-2 rounded-lg border px-3.5 py-2.5 text-left transition-all duration-150 active:scale-[0.99] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
                active
                  ? "border-[#BFDBFE] bg-[#EFF6FF] text-[#1E40AF]"
                  : "border-[#ECE8E4] bg-white text-[#1C1917] hover:border-[#DAD5CF] hover:bg-[#F5F3F0]"
              )}
            >
              <div className="min-w-0">
                <div
                  className={cn(
                    "text-[13px]",
                    active ? "font-semibold" : "font-medium"
                  )}
                >
                  {preset.label}
                </div>
                <div
                  className={cn(
                    "mt-0.5 text-[11px]",
                    active ? "text-[#1D4ED8]/80" : "text-[#6B645E]"
                  )}
                >
                  {preset.description}
                </div>
              </div>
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

      <div className="mt-3.5 flex items-center justify-between gap-2">
        <label
          htmlFor="agent-prompt-input"
          className="text-xs font-medium text-[#1C1917]"
        >
          Detail klien & instruksi{" "}
          <span className="font-normal text-[#6B645E]">(bisa langsung diubah)</span>
        </label>
        {prompt.trim().length > 0 ? (
          <button
            type="button"
            onClick={() => onPromptChange("")}
            className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#6B645E] transition-colors hover:bg-[#F5F3F0] hover:text-[#1C1917]"
          >
            <X className="h-3 w-3" />
            Kosongkan
          </button>
        ) : (
          <button
            type="button"
            onClick={() => onPromptChange(activePreset.prompt)}
            className="inline-flex cursor-pointer items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-medium text-[#1D4ED8] transition-colors hover:bg-[#EFF6FF]"
          >
            <RotateCcw className="h-3 w-3" />
            Isi contoh
          </button>
        )}
      </div>

      <textarea
        id="agent-prompt-input"
        rows={4}
        value={prompt}
        onChange={(e) => onPromptChange(e.target.value)}
        aria-label="Detail klien dan instruksi untuk agen"
        placeholder="Contoh: Klien baru Budi (budi@toko.id, WA 62812...) butuh desain web Rp4.000.000, DP 50% & Pelunasan 50%..."
        className="kd-input mt-1.5 w-full resize-none p-3 text-sm leading-relaxed"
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
