import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  Activity,
  ArrowLeft,
  ArrowRight,
  CalendarClock,
  CheckCircle2,
  MessageSquare,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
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

interface TourStep {
  code: string;
  title: string;
  subtitle: string;
  points: string[];
  icon: typeof Sparkles;
  previewTag: string;
  previewTitle: string;
  previewMeta: string;
}

const TOUR_STEPS: TourStep[] = [
  {
    code: "01 / 05",
    title: "Command Center AI",
    subtitle:
      "Pusat kendali arus kas dan instruksi AI dalam satu layar kerja bersih.",
    points: [
      "Pilih 3 preset cepat (Brief → Quotation, Invoice + Midtrans, atau Cek Overdue) atau tulis instruksi bebas.",
      "Pantau langsung angka Total Masuk, Menunggu Bayar, Jatuh Tempo, dan aksi yang menunggu persetujuan.",
    ],
    icon: Sparkles,
    previewTag: "MULAI TUGAS BARU",
    previewTitle: "1. Brief klien jadi quotation → Jalankan agen",
    previewMeta: "AI membaca rate card dari database dalam hitungan detik.",
  },
  {
    code: "02 / 05",
    title: "Live Agent Trace (Real-Time)",
    subtitle:
      "Lihat setiap proses berpikir & pemanggilan data AI secara transparan tanpa kotak hitam.",
    points: [
      "Setiap langkah (thought, tool_call, tool_result, approval_gate) mengalir langsung via SSE.",
      "Buka detail JSON kapan saja untuk mengaudit argumen tool yang disusun agen.",
    ],
    icon: Activity,
    previewTag: "AKTIVITAS AGEN • SSE",
    previewTitle: "Mencocokkan rate card → Menyusun termin DP 40% & 60%",
    previewMeta: "Tercatat otomatis di database sebagai jejak audit.",
  },
  {
    code: "03 / 05",
    title: "Approval Gate (Human-in-the-Loop)",
    subtitle:
      "Keputusan finansial dan komunikasi ke klien selalu berhenti di tanganmu dulu.",
    points: [
      "Edit nominal (auto-format titik ribuan), tanggal jatuh tempo, dan rapikan draf Email + WhatsApp dalam 1 klik.",
      "Setelah klik Setujui & kirim, PDF langsung terunggah dan link bayar Midtrans langsung aktif.",
    ],
    icon: ShieldCheck,
    previewTag: "KENDALI MANUSIA",
    previewTitle: "Perlu persetujuan kamu — Setujui & kirim / Tolak",
    previewMeta: "Dilengkapi proteksi anti double-click (idempoten 409).",
  },
  {
    code: "04 / 05",
    title: "Proyek, Invoice & Jadwal Tagihan",
    subtitle:
      "Semua data klien tersusun rapi dan bisa diotomatiskan untuk banyak klien sekaligus.",
    points: [
      "Lacak progress pembayaran per termin di Proyek & Termin, serta salin link bayar / unduh PDF di Invoice.",
      "Gunakan Jadwal Tagihan untuk menjadwalkan penagihan beberapa klien sekaligus dalam satu kali simpan.",
    ],
    icon: CalendarClock,
    previewTag: "MASTER DATA & OTOMASI",
    previewTitle: "Proyek & Termin • Invoice Midtrans • Jadwal Multi-Klien",
    previewMeta: "Status pembayaran lunas ter-update otomatis via webhook.",
  },
  {
    code: "05 / 05",
    title: "Kontrol via Telegram & Auto-WA",
    subtitle:
      "Tetap terhubung meski sedang di luar meja kerja, dan klien selalu terinformasi cepat.",
    points: [
      "Bot Telegram memungkinkan kamu menerima ringkasan & menyetujui Approval Gate langsung dari HP.",
      "WhatsApp Gateway (Fonnte) mengirim notifikasi tagihan resmi dan konfirmasi otomatis saat pembayaran lunas.",
    ],
    icon: MessageSquare,
    previewTag: "MULTI-KANAL",
    previewTitle: "Telegram Bot Freelancer + WhatsApp Gateway Klien",
    previewMeta: "Seluruh riwayat pengiriman tercatat di menu Log Notifikasi.",
  },
];

const EASE = [0.22, 1, 0.36, 1] as const;

interface FeatureTourModalProps {
  open: boolean;
  onClose: () => void;
}

export function FeatureTourModal({ open, onClose }: FeatureTourModalProps) {
  const [index, setIndex] = useState(0);
  const [direction, setDirection] = useState(1);

  useEffect(() => {
    if (open) {
      setIndex(0);
      setDirection(1);
    }
  }, [open]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") {
        markFeatureTourSeen();
        onClose();
      } else if (e.key === "ArrowRight") {
        setDirection(1);
        setIndex((i) => Math.min(TOUR_STEPS.length - 1, i + 1));
      } else if (e.key === "ArrowLeft") {
        setDirection(-1);
        setIndex((i) => Math.max(0, i - 1));
      }
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  const handleComplete = () => {
    markFeatureTourSeen();
    onClose();
  };

  const step = TOUR_STEPS[index];
  const Icon = step.icon;
  const isFirst = index === 0;
  const isLast = index === TOUR_STEPS.length - 1;
  const progressPct = ((index + 1) / TOUR_STEPS.length) * 100;

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="feature-tour-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={handleComplete}
            className="absolute inset-0 bg-[#1C1917]/35 backdrop-blur-[2px]"
          />

          {/* Modal Card (lais.web.id clean editorial aesthetic) */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 12 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="relative z-10 max-h-[90vh] w-full max-w-[540px] overflow-y-auto rounded-2xl border border-[#ECE8E4] bg-white shadow-[0_24px_64px_rgba(28,25,23,0.18)]"
          >
            {/* Top Progress Strip */}
            <div className="h-1 w-full bg-[#F5F3F0]">
              <motion.div
                animate={{ width: `${progressPct}%` }}
                transition={{ duration: 0.3, ease: EASE }}
                className="h-full bg-[#1D4ED8]"
              />
            </div>

            <div className="p-5 sm:p-6">
              {/* Header */}
              <div className="flex items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <img src="/logo.svg" alt="KawalDeal" className="h-6 w-6" />
                  <span className="font-mono-code text-xs font-semibold tracking-wider text-[#1D4ED8]">
                    PANDUAN SINGKAT • {step.code}
                  </span>
                </div>

                <button
                  type="button"
                  onClick={handleComplete}
                  aria-label="Tutup panduan"
                  className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B645E] transition-colors hover:bg-[#F5F3F0] hover:text-[#1C1917]"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>

              {/* Animated Step Body */}
              <div className="mt-5 min-h-[250px]">
                <AnimatePresence mode="wait" custom={direction}>
                  <motion.div
                    key={step.code}
                    custom={direction}
                    initial={{ opacity: 0, x: direction * 20 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: direction * -20 }}
                    transition={{ duration: 0.22, ease: EASE }}
                  >
                    <div className="flex items-start gap-3.5">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                        <Icon className="h-5 w-5" />
                      </div>
                      <div>
                        <h2
                          id="feature-tour-title"
                          className="font-display text-xl font-bold tracking-tight text-[#1C1917]"
                        >
                          {step.title}
                        </h2>
                        <p className="mt-1 text-[13.5px] leading-relaxed text-[#6B645E]">
                          {step.subtitle}
                        </p>
                      </div>
                    </div>

                    {/* Visual Editorial Highlight Card */}
                    <div className="mt-4 rounded-xl border border-[#ECE8E4] bg-[#F5F3F0]/70 p-4">
                      <div className="font-mono-code text-[11px] font-semibold uppercase tracking-wider text-[#1D4ED8]">
                        {step.previewTag}
                      </div>
                      <div className="font-display mt-1 text-sm font-semibold text-[#1C1917]">
                        {step.previewTitle}
                      </div>
                      <div className="mt-1 text-xs text-[#6B645E]">
                        {step.previewMeta}
                      </div>
                    </div>

                    {/* Concise Bullet Points */}
                    <ul className="mt-4 space-y-2.5 text-[13.5px] leading-relaxed text-[#1C1917]">
                      {step.points.map((pt) => (
                        <li key={pt} className="flex items-start gap-2.5">
                          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                          <span>{pt}</span>
                        </li>
                      ))}
                    </ul>
                  </motion.div>
                </AnimatePresence>
              </div>

              {/* Step Indicator Bars */}
              <div className="mt-5 flex items-center gap-1.5">
                {TOUR_STEPS.map((s, idx) => (
                  <button
                    key={s.code}
                    type="button"
                    aria-label={`Langkah ${idx + 1}`}
                    onClick={() => {
                      setDirection(idx > index ? 1 : -1);
                      setIndex(idx);
                    }}
                    className={`h-1.5 flex-1 rounded-xs transition-colors ${
                      idx === index
                        ? "bg-[#1D4ED8]"
                        : idx < index
                        ? "bg-[#93C5FD]"
                        : "bg-[#ECE8E4] hover:bg-[#DAD5CF]"
                    }`}
                  />
                ))}
              </div>

              {/* Footer Controls */}
              <div className="mt-5 flex flex-wrap items-center justify-between gap-2 border-t border-[#ECE8E4] pt-4">
                <button
                  type="button"
                  onClick={handleComplete}
                  className="text-[13px] font-medium text-[#6B645E] transition-colors hover:text-[#1C1917]"
                >
                  Lewati
                </button>

                <div className="flex items-center gap-2">
                  {!isFirst && (
                    <Button
                      size="sm"
                      variant="secondary"
                      onClick={() => {
                        setDirection(-1);
                        setIndex((i) => Math.max(0, i - 1));
                      }}
                    >
                      <ArrowLeft className="h-3.5 w-3.5" />
                      Kembali
                    </Button>
                  )}

                  {!isLast ? (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={() => {
                        setDirection(1);
                        setIndex((i) =>
                          Math.min(TOUR_STEPS.length - 1, i + 1)
                        );
                      }}
                    >
                      Lanjut
                      <ArrowRight className="h-3.5 w-3.5" />
                    </Button>
                  ) : (
                    <Button
                      size="sm"
                      variant="primary"
                      onClick={handleComplete}
                    >
                      Selesai
                    </Button>
                  )}
                </div>
              </div>
            </div>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
