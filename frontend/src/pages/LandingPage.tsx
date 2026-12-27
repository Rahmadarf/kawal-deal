import { motion } from "framer-motion";
import {
  ArrowRight,
  BellRing,
  CheckCircle2,
  FileText,
  ReceiptText,
  ShieldCheck,
  Sparkles,
  Zap,
} from "lucide-react";
import { Button, StatusChip } from "@/components/ui/primitives";

interface LandingPageProps {
  onOpenAuth: (initialMode?: "login" | "register") => void;
  onEnterDemo: () => void;
}

const FEATURES = [
  {
    icon: FileText,
    title: "Brief Klien → Quotation PDF",
    desc: "Tempel brief mentah klien. Agen membaca rate card kamu, memecah termin DP & pelunasan, lalu menghasilkan PDF Quotation siap kirim.",
  },
  {
    icon: ReceiptText,
    title: "Auto-Invoice + Link Midtrans",
    desc: "Terbitkan invoice resmi lengkap dengan Payment Link Midtrans Sandbox dan PDF otomatis. Status lunas terbarui langsung via webhook.",
  },
  {
    icon: BellRing,
    title: "Overdue Monitor & WhatsApp Gateway",
    desc: "Deteksi tagihan jatuh tempo, susun pesan pengingat adaptif, dan kirim notifikasi Email + WhatsApp resmi dengan jejak audit lengkap.",
  },
];

const WORKFLOW_STEPS = [
  {
    num: "01",
    title: "Tempel brief atau pilih preset",
    desc: "Cukup tulis instruksi singkat dalam Bahasa Indonesia seperti berbicara ke asisten administrasi.",
  },
  {
    num: "02",
    title: "Agen cek data & susun draf",
    desc: "Pantau proses berpikir & pemanggilan database secara transparan lewat Live Agent Trace.",
  },
  {
    num: "03",
    title: "Berhenti di Approval Gate",
    desc: "Tidak ada uang atau pesan yang keluar tanpa izinmu. Edit nominal, email, atau WA sebelum setujui.",
  },
  {
    num: "04",
    title: "Eksekusi nyata & tercatat",
    desc: "PDF terunggah, link Midtrans aktif, Email & WA terkirim, dan arus kas dashboard langsung terbarui.",
  },
];

export function LandingPage({ onOpenAuth, onEnterDemo }: LandingPageProps) {
  return (
    <div className="min-h-screen bg-white text-[#1C1917]">
      {/* Minimal Editorial Navbar (lais.web.id discipline) */}
      <header className="sticky top-0 z-30 border-b border-[#ECE8E4] bg-white/95 backdrop-blur-xs">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-4 sm:px-6">
          <a href="#top" className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="KawalDeal" className="h-8 w-8" />
            <span className="font-display text-lg font-bold tracking-tight text-[#1C1917]">
              KawalDeal
            </span>
          </a>

          <nav
            aria-label="Navigasi beranda"
            className="hidden items-center gap-7 text-[13px] font-medium text-[#6B645E] md:flex"
          >
            <a href="#fitur" className="transition-colors hover:text-[#1C1917]">
              Fitur
            </a>
            <a
              href="#cara-kerja"
              className="transition-colors hover:text-[#1C1917]"
            >
              Cara Kerja
            </a>
            <a
              href="#keamanan"
              className="transition-colors hover:text-[#1C1917]"
            >
              Human-in-the-Loop
            </a>
          </nav>

          <div className="flex items-center gap-2">
            <Button
              size="sm"
              variant="ghost"
              onClick={() => onOpenAuth("login")}
            >
              Masuk
            </Button>
            <Button size="sm" variant="primary" onClick={onEnterDemo}>
              Coba Demo
              <ArrowRight className="h-3.5 w-3.5" />
            </Button>
          </div>
        </div>
      </header>

      <main id="top">
        {/* Hero Section — Centered Clean Editorial */}
        <section className="mx-auto max-w-[1120px] px-4 pb-16 pt-14 sm:px-6 sm:pt-20">
          <motion.div
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.35, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto max-w-[740px] text-center"
          >
            <StatusChip tone="primary" bordered>
              <Sparkles className="h-3 w-3" />
              Back-office AI untuk Freelancer &amp; Micro-Agency Indonesia
            </StatusChip>

            <h1 className="font-display mt-5 text-4xl font-bold leading-[1.12] tracking-[-0.02em] text-[#1C1917] sm:text-[52px]">
              Urus penawaran, invoice, dan penagihan dalam{" "}
              <span className="text-[#1D4ED8]">di bawah 2 menit.</span>
            </h1>

            <p className="mx-auto mt-5 max-w-[600px] text-base leading-relaxed text-[#6B645E] sm:text-lg">
              Biarkan AI Agent membaca rate card, menyusun PDF quotation,
              membuat payment link Midtrans, dan menyiapkan pesan WhatsApp—tetap
              dengan <strong>persetujuan akhir di tanganmu</strong>.
            </p>

            <div className="mt-8 flex flex-wrap items-center justify-center gap-3">
              <Button variant="primary" onClick={onEnterDemo} className="min-h-[46px] px-6 text-[15px]">
                Buka Dashboard Demo
                <ArrowRight className="h-4 w-4" />
              </Button>
              <Button
                variant="secondary"
                onClick={() => onOpenAuth("login")}
                className="min-h-[46px] px-6 text-[15px]"
              >
                Masuk / Daftar Akun
              </Button>
            </div>

            <div className="mt-5 flex flex-wrap items-center justify-center gap-x-5 gap-y-2 text-xs text-[#6B645E]">
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" />
                Demo Mode 1-klik tanpa registrasi
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" />
                Midtrans Sandbox + PDF + Email + WA
              </span>
              <span className="inline-flex items-center gap-1.5">
                <CheckCircle2 className="h-3.5 w-3.5 text-[#047857]" />
                100% kendali di Approval Gate
              </span>
            </div>
          </motion.div>

          {/* Clean Product Showcase Card (Approval Gate Preview) */}
          <motion.div
            initial={{ opacity: 0, y: 18 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.45, delay: 0.08, ease: [0.22, 1, 0.36, 1] }}
            className="mx-auto mt-12 max-w-[920px] overflow-hidden rounded-2xl border border-[#ECE8E4] bg-[#F5F3F0]/60 p-4 sm:p-6"
          >
            <div className="grid gap-4 md:grid-cols-12">
              {/* Left mock Approval Card */}
              <div className="rounded-xl border border-[#F3DFAE] bg-white p-5 shadow-[0_6px_24px_rgba(180,83,9,0.06)] md:col-span-7">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <div className="font-display text-sm font-semibold text-[#1C1917]">
                      Perlu persetujuan kamu
                    </div>
                    <div className="text-xs text-[#6B645E]">
                      Belum ada yang dikirim. Periksa nominal lalu setujui.
                    </div>
                  </div>
                  <StatusChip tone="warning" bordered>
                    Approval Gate
                  </StatusChip>
                </div>

                <div className="mt-4 grid grid-cols-3 gap-2 rounded-lg bg-[#F5F3F0] p-3 text-xs">
                  <div>
                    <div className="text-[#6B645E]">Klien</div>
                    <div className="mt-0.5 font-semibold text-[#1C1917]">
                      Andi Wijaya
                    </div>
                  </div>
                  <div>
                    <div className="text-[#6B645E]">DP (40%)</div>
                    <div className="mt-0.5 font-semibold text-[#1C1917] tabular-nums">
                      Rp2.000.000
                    </div>
                  </div>
                  <div className="text-right">
                    <div className="text-[#6B645E]">Total</div>
                    <div className="font-display mt-0.5 text-sm font-bold text-[#1D4ED8] tabular-nums">
                      Rp5.000.000
                    </div>
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-[#ECE8E4] pt-3">
                  <span className="font-mono-code rounded bg-[#F5F3F0] px-2 py-1 text-[11px] text-[#1C1917]">
                    QUO-2026-004.pdf + Midtrans
                  </span>
                  <span className="rounded-lg bg-[#1D4ED8] px-3 py-1.5 text-xs font-semibold text-white">
                    Setujui &amp; kirim
                  </span>
                </div>
              </div>

              {/* Right mock Live Trace */}
              <div className="rounded-xl border border-[#ECE8E4] bg-white p-5 md:col-span-5">
                <div className="flex items-center justify-between">
                  <span className="font-display text-sm font-semibold text-[#1C1917]">
                    Live Agent Trace
                  </span>
                  <StatusChip tone="primary">SSE Real-Time</StatusChip>
                </div>
                <ol className="mt-4 space-y-3 text-xs">
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 h-2 w-2 rounded-full bg-[#047857]" />
                    <div>
                      <div className="font-semibold text-[#1C1917]">
                        Mencocokkan rate card
                      </div>
                      <div className="text-[#6B645E]">
                        Landing Page + Midtrans ditemukan di DB
                      </div>
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 h-2 w-2 rounded-full bg-[#047857]" />
                    <div>
                      <div className="font-semibold text-[#1C1917]">
                        Menyusun termin &amp; draf pesan
                      </div>
                      <div className="text-[#6B645E]">
                        DP 40% &amp; pelunasan 60% siap ditinjau
                      </div>
                    </div>
                  </li>
                  <li className="flex items-start gap-2.5">
                    <span className="mt-0.5 h-2 w-2 animate-pulse rounded-full bg-[#B45309]" />
                    <div>
                      <div className="font-semibold text-[#B45309]">
                        Berhenti di Approval Gate
                      </div>
                      <div className="text-[#6B645E]">
                        Menunggu konfirmasi eksplisit manusia
                      </div>
                    </div>
                  </li>
                </ol>
              </div>
            </div>
          </motion.div>
        </section>

        {/* 3-Column Features Section */}
        <section
          id="fitur"
          className="border-t border-[#ECE8E4] bg-[#F5F3F0]/45 py-16"
        >
          <div className="mx-auto max-w-[1120px] px-4 sm:px-6">
            <div className="max-w-[540px]">
              <h2 className="font-display text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                Dirancang khusus untuk alur kerja freelancer digital.
              </h2>
              <p className="mt-2 text-[15px] text-[#6B645E]">
                Bukan sekadar chatbot teks—setiap sesi agen terhubung langsung
                ke database proyek, PDF generator, dan payment gateway.
              </p>
            </div>

            <div className="mt-8 grid gap-4 md:grid-cols-3">
              {FEATURES.map((f) => {
                const Icon = f.icon;
                return (
                  <div
                    key={f.title}
                    className="kd-card-hover rounded-xl border border-[#ECE8E4] bg-white p-6"
                  >
                    <div className="inline-flex h-10 w-10 items-center justify-center rounded-lg bg-[#EFF6FF] text-[#1D4ED8]">
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="font-display mt-4 text-base font-semibold text-[#1C1917]">
                      {f.title}
                    </h3>
                    <p className="mt-1.5 text-[13.5px] leading-relaxed text-[#6B645E]">
                      {f.desc}
                    </p>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* 4-Step Workflow Section */}
        <section id="cara-kerja" className="mx-auto max-w-[1120px] px-4 py-16 sm:px-6">
          <div className="max-w-[560px]">
            <h2 className="font-display text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
              Dari brief mentah sampai status lunas, dalam 4 langkah jelas.
            </h2>
          </div>

          <div className="mt-8 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {WORKFLOW_STEPS.map((step) => (
              <div
                key={step.num}
                className="rounded-xl border border-[#ECE8E4] bg-white p-5"
              >
                <div className="font-mono-code text-xs font-semibold text-[#1D4ED8]">
                  STEP {step.num}
                </div>
                <h3 className="font-display mt-2 text-base font-semibold text-[#1C1917]">
                  {step.title}
                </h3>
                <p className="mt-1.5 text-[13px] leading-relaxed text-[#6B645E]">
                  {step.desc}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Human-in-the-Loop Guarantee Banner */}
        <section id="keamanan" className="mx-auto max-w-[1120px] px-4 pb-20 sm:px-6">
          <div className="flex flex-col items-start justify-between gap-6 rounded-2xl border border-[#BFDBFE] bg-[#EFF6FF]/60 p-7 sm:flex-row sm:items-center sm:p-10">
            <div className="max-w-[600px]">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8]">
                <ShieldCheck className="h-4 w-4" />
                HUMAN-IN-THE-LOOP HARD GATE
              </div>
              <h2 className="font-display mt-2 text-2xl font-bold tracking-tight text-[#1C1917]">
                AI yang bekerja keras, keputusan akhir tetap milikmu.
              </h2>
              <p className="mt-2 text-sm leading-relaxed text-[#6B645E]">
                Siap mencoba langsung dengan data sintetis? Klik tombol di
                samping untuk masuk ke Command Center tanpa perlu mengisi kartu
                kredit atau formulir panjang.
              </p>
            </div>
            <Button
              variant="primary"
              onClick={onEnterDemo}
              className="min-h-[46px] shrink-0 px-6 text-[15px]"
            >
              <Zap className="h-4 w-4" />
              Mulai Demo Sekarang
            </Button>
          </div>
        </section>
      </main>

      {/* Minimal Footer */}
      <footer className="border-t border-[#ECE8E4] bg-white py-6">
        <div className="mx-auto flex max-w-[1120px] flex-wrap items-center justify-between gap-2 px-4 text-xs text-[#6B645E] sm:px-6">
          <span>
            © 2026 <strong className="text-[#1C1917]">KawalDeal</strong> —
            Tech League 2026 GDG on Campus IPB University
          </span>
          <span>Data demo bersifat sintetis/fiktif • Midtrans Sandbox</span>
        </div>
      </footer>
    </div>
  );
}
