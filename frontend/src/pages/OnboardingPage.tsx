import { useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowLeft,
  ArrowRight,
  BellRing,
  Briefcase,
  Check,
  Code2,
  FileText,
  Film,
  Layers,
  Megaphone,
  Palette,
  PenTool,
  ReceiptText,
  Sparkles,
} from "lucide-react";
import { api } from "@/lib/api";
import { cn, formatIDR } from "@/lib/utils";
import { Button, CurrencyInput } from "@/components/ui/primitives";

export interface OnboardingProfile {
  profession: string;
  weeklyClients: string;
  priceRange: string;
  customRateIDR?: number;
  primaryGoal: string;
  completedAt: string;
}

export const ONBOARDING_STORAGE_PREFIX = "kawaldeal_onboarding_profile_v1";

function getOnboardingKey(userEmail?: string | null): string {
  const normalized = (userEmail || "").trim().toLowerCase();
  return normalized
    ? `${ONBOARDING_STORAGE_PREFIX}:${normalized}`
    : ONBOARDING_STORAGE_PREFIX;
}

export function readOnboardingProfile(
  userEmail?: string | null
): OnboardingProfile | null {
  try {
    const raw = localStorage.getItem(getOnboardingKey(userEmail));
    return raw ? (JSON.parse(raw) as OnboardingProfile) : null;
  } catch {
    return null;
  }
}

export function saveOnboardingProfile(
  profile: OnboardingProfile,
  userEmail?: string | null
): void {
  try {
    localStorage.setItem(getOnboardingKey(userEmail), JSON.stringify(profile));
  } catch {
    // ignore storage errors
  }
}

const PROFESSION_OPTIONS = [
  {
    id: "Web / App Developer",
    label: "Web / App Developer",
    sub: "Landing page, SaaS, API, atau aplikasi mobile",
    icon: Code2,
  },
  {
    id: "UI/UX & Product Designer",
    label: "UI/UX & Product Designer",
    sub: "Desain sistem, Figma prototype, & audit UX",
    icon: Palette,
  },
  {
    id: "Social Media & Content Agency",
    label: "Social Media & Content",
    sub: "Manajemen konten, iklan, & kampanye brand",
    icon: Megaphone,
  },
  {
    id: "Video Editor & Motion",
    label: "Video & Motion Graphic",
    sub: "Reels, company profile, & animasi produk",
    icon: Film,
  },
  {
    id: "Konsultan & Copywriter",
    label: "Konsultan & Copywriter",
    sub: "Strategi bisnis, penulisan, & branding",
    icon: PenTool,
  },
];

const CLIENT_VOLUME_OPTIONS = [
  {
    id: "1–2 klien/minggu",
    label: "1–2 klien / minggu",
    sub: "Solo freelancer, proyek mendalam",
  },
  {
    id: "3–5 klien/minggu",
    label: "3–5 klien / minggu",
    sub: "Freelancer aktif dengan beberapa proyek berjalan",
  },
  {
    id: "6–10 klien/minggu",
    label: "6–10 klien / minggu",
    sub: "Micro-agency atau tim kecil",
  },
  {
    id: "> 10 klien/minggu",
    label: "> 10 klien / minggu",
    sub: "Volume tinggi, butuh otomasi tagihan rutin",
  },
];

const PRICE_RANGE_OPTIONS = [
  {
    id: "< Rp1.500.000",
    label: "Di bawah Rp1.500.000",
    sub: "Tugas cepat, desain satuan, atau maintenance ringan",
  },
  {
    id: "Rp1.500.000 – Rp3.500.000",
    label: "Rp1.500.000 – Rp3.500.000",
    sub: "Landing page, paket konten, atau modul fitur",
  },
  {
    id: "Rp3.500.000 – Rp7.500.000",
    label: "Rp3.500.000 – Rp7.500.000",
    sub: "Sistem web custom, integrasi API, atau retainer bulanan",
  },
  {
    id: "> Rp7.500.000",
    label: "Di atas Rp7.500.000",
    sub: "Proyek penuh multi-termin & skala agency",
  },
];

const GOAL_OPTIONS = [
  {
    id: "Brief → Quotation PDF",
    label: "Susun Quotation & Termin dari Brief",
    sub: "Ubah chat brief klien jadi PDF penawaran rapi dalam hitungan detik",
    icon: FileText,
  },
  {
    id: "Invoice + Link Midtrans",
    label: "Terbitkan Invoice + Payment Link Midtrans",
    sub: "Tagihan otomatis dengan status lunas real-time lewat webhook",
    icon: ReceiptText,
  },
  {
    id: "Follow-Up WA Overdue",
    label: "Pengingat Jatuh Tempo via WhatsApp",
    sub: "Pesan penagihan sopan hingga tegas tanpa canggung",
    icon: BellRing,
  },
  {
    id: "Semua siklus sekaligus",
    label: "Semua siklus administrasi sekaligus",
    sub: "Dari brief masuk sampai pembayaran terkonfirmasi lunas",
    icon: Layers,
  },
];

const TOTAL_STEPS = 4;
const EASE = [0.22, 1, 0.36, 1] as const;

interface OnboardingPageProps {
  userName: string;
  userEmail: string;
  onComplete: (profile: OnboardingProfile) => void;
  onSkip: () => void;
}

export function OnboardingPage({
  userName,
  userEmail,
  onComplete,
  onSkip,
}: OnboardingPageProps) {
  const [step, setStep] = useState(1);
  const [direction, setDirection] = useState(1);

  const [professions, setProfessions] = useState<string[]>([]);
  const [customProfession, setCustomProfession] = useState("");

  const [weeklyClients, setWeeklyClients] = useState("");
  const [customClients, setCustomClients] = useState("");

  const [priceRange, setPriceRange] = useState("");
  const [customRateIDR, setCustomRateIDR] = useState(0);
  const [saveToRateCard, setSaveToRateCard] = useState(true);

  const [primaryGoals, setPrimaryGoals] = useState<string[]>([]);
  const [customGoal, setCustomGoal] = useState("");
  const [isSaving, setIsSaving] = useState(false);

  const toggleItem = (
    list: string[],
    setList: React.Dispatch<React.SetStateAction<string[]>>,
    id: string
  ) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const allProfessions = [
    ...professions,
    ...(customProfession.trim() ? [customProfession.trim()] : []),
  ];
  const resolvedProfession = allProfessions.join(", ");

  const resolvedClients = customClients.trim()
    ? `${customClients.trim()} klien/minggu`
    : weeklyClients;
  const resolvedPrice =
    customRateIDR > 0 ? formatIDR(customRateIDR) : priceRange;

  const allGoals = [
    ...primaryGoals,
    ...(customGoal.trim() ? [customGoal.trim()] : []),
  ];
  const resolvedGoals = allGoals.join(", ");

  const canContinue =
    (step === 1 && allProfessions.length > 0) ||
    (step === 2 && resolvedClients.length > 0) ||
    (step === 3 && resolvedPrice.length > 0) ||
    (step === 4 && allGoals.length > 0);

  const goNext = () => {
    if (!canContinue) return;
    setDirection(1);
    setStep((s) => Math.min(TOTAL_STEPS, s + 1));
  };

  const goPrev = () => {
    setDirection(-1);
    setStep((s) => Math.max(1, s - 1));
  };

  const handleFinish = async () => {
    if (!canContinue || isSaving) return;
    setIsSaving(true);

    const profile: OnboardingProfile = {
      profession: resolvedProfession,
      weeklyClients: resolvedClients,
      priceRange: resolvedPrice,
      customRateIDR: customRateIDR > 0 ? customRateIDR : undefined,
      primaryGoal: resolvedGoals,
      completedAt: new Date().toISOString(),
    };

    saveOnboardingProfile(profile, userEmail);

    // Optionally persist custom rate straight into Rate Card if backend is connected
    if (saveToRateCard && customRateIDR > 0) {
      try {
        await api.createRateCard({
          service_name: `Jasa ${resolvedProfession}`,
          unit: "project",
          rate_idr: customRateIDR,
          description: "Tarif acuan awal dari pengaturan onboarding",
        });
        toast.success("Profil & tarif awal tersimpan ke Rate Card!");
      } catch {
        toast.success("Ruang kerja siap digunakan!", {
          description: `Profil ${resolvedProfession} berhasil disimpan.`,
        });
      }
    } else {
      toast.success("Ruang kerja siap digunakan!", {
        description: `Profil ${resolvedProfession} berhasil disimpan.`,
      });
    }

    setIsSaving(false);
    onComplete(profile);
  };

  const progressPct = (step / TOTAL_STEPS) * 100;

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1C1917]">
      {/* Top Progress Bar */}
      <div className="h-1 w-full bg-[#F5F3F0]">
        <motion.div
          animate={{ width: `${progressPct}%` }}
          transition={{ duration: 0.35, ease: EASE }}
          className="h-full bg-[#1D4ED8]"
        />
      </div>

      {/* Minimal Header */}
      <header className="border-b border-[#ECE8E4] bg-white">
        <div className="mx-auto flex h-16 max-w-[820px] items-center justify-between px-4 sm:px-6">
          <div className="flex items-center gap-2.5">
            <img src="/logo.svg" alt="KawalDeal" className="h-7 w-7" />
            <span className="font-display text-base font-bold text-[#1C1917]">
              KawalDeal
            </span>
            <span className="font-mono-code ml-2 text-xs text-[#6B645E]">
              {step} / {TOTAL_STEPS}
            </span>
          </div>

          <button
            type="button"
            onClick={onSkip}
            className="inline-flex items-center gap-1 text-[13px] font-medium text-[#6B645E] transition-colors hover:text-[#1D4ED8]"
          >
            Lewati ke Dashboard
            <ArrowRight className="h-3.5 w-3.5" />
          </button>
        </div>
      </header>

      {/* Centered Interactive Question Area */}
      <main className="mx-auto flex w-full max-w-[720px] flex-1 flex-col justify-center px-4 py-10 sm:px-6">
        <AnimatePresence mode="wait" custom={direction}>
          <motion.div
            key={step}
            custom={direction}
            initial={{ opacity: 0, x: direction * 24 }}
            animate={{ opacity: 1, x: 0 }}
            exit={{ opacity: 0, x: direction * -24 }}
            transition={{ duration: 0.24, ease: EASE }}
          >
            {/* STEP 1: Profession */}
            {step === 1 && (
              <div>
                <p className="font-mono-code text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                  Halo, {userName} • Langkah 1
                </p>
                <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                  Apa bidang pekerjaan atau jasa utamamu?
                </h1>
                <p className="mt-1.5 text-sm text-[#6B645E]">
                  Kamu bisa <strong>pilih lebih dari satu</strong> rekomendasi
                  di bawah, atau tambahkan bidang kerjamu sendiri.
                </p>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {PROFESSION_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const selected = professions.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          toggleItem(professions, setProfessions, opt.id)
                        }
                        className={cn(
                          "group flex items-start gap-3 rounded-xl border p-4 text-left transition-all duration-150 active:scale-[0.99]",
                          selected
                            ? "border-[#1D4ED8] bg-[#EFF6FF]/60 ring-1 ring-[#1D4ED8]"
                            : "border-[#ECE8E4] bg-white hover:border-[#BFDBFE] hover:bg-[#F5F3F0]/50"
                        )}
                      >
                        <div
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                            selected
                              ? "bg-[#1D4ED8] text-white"
                              : "bg-[#F5F3F0] text-[#6B645E] group-hover:text-[#1D4ED8]"
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#1C1917]">
                              {opt.label}
                            </span>
                            {selected && (
                              <Check className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B645E]">
                            {opt.sub}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Profession Input (additive, does not clear selected cards) */}
                <div className="mt-4">
                  <label className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-[#6B645E]">
                    <Briefcase className="h-3.5 w-3.5" />
                    Tambahkan bidang pekerjaan lainnya (opsional):
                  </label>
                  <input
                    type="text"
                    value={customProfession}
                    onChange={(e) => setCustomProfession(e.target.value)}
                    placeholder="Contoh: Fotografer Produk, 3D Artist, Arsitek Freelance..."
                    className="kd-input h-10 w-full px-3.5 text-sm"
                  />
                </div>
              </div>
            )}

            {/* STEP 2: Weekly Clients */}
            {step === 2 && (
              <div>
                <p className="font-mono-code text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                  Langkah 2 • Kapasitas Klien
                </p>
                <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                  Rata-rata berapa klien yang kamu tangani per minggu?
                </h1>
                <p className="mt-1.5 text-sm text-[#6B645E]">
                  Membantu KawalDeal menyiapkan alur penagihan tunggal atau
                  penjadwalan batch multi-klien.
                </p>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {CLIENT_VOLUME_OPTIONS.map((opt) => {
                    const selected =
                      !customClients.trim() && weeklyClients === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setWeeklyClients(opt.id);
                          setCustomClients("");
                        }}
                        className={cn(
                          "flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all duration-150 active:scale-[0.99]",
                          selected
                            ? "border-[#1D4ED8] bg-[#EFF6FF]/60 ring-1 ring-[#1D4ED8]"
                            : "border-[#ECE8E4] bg-white hover:border-[#BFDBFE] hover:bg-[#F5F3F0]/50"
                        )}
                      >
                        <div>
                          <div className="font-display text-base font-semibold text-[#1C1917]">
                            {opt.label}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B645E]">
                            {opt.sub}
                          </p>
                        </div>
                        {selected && (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4">
                  <label className="mb-1.5 block text-xs font-medium text-[#6B645E]">
                    Atau ketik angka spesifik (klien per minggu):
                  </label>
                  <input
                    type="number"
                    min={1}
                    max={500}
                    value={customClients}
                    onChange={(e) => {
                      setCustomClients(e.target.value);
                      if (e.target.value.trim()) setWeeklyClients("");
                    }}
                    placeholder="Contoh: 4"
                    className="kd-input h-10 w-full max-w-[220px] px-3.5 text-sm tabular-nums"
                  />
                </div>
              </div>
            )}

            {/* STEP 3: Pricing */}
            {step === 3 && (
              <div>
                <p className="font-mono-code text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                  Langkah 3 • Tarif Jasa
                </p>
                <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                  Berapa kisaran harga jasa utamamu?
                </h1>
                <p className="mt-1.5 text-sm text-[#6B645E]">
                  Pilih rentang harga umum atau ketik tarif pas-nya untuk
                  langsung disimpan sebagai Rate Card awal.
                </p>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {PRICE_RANGE_OPTIONS.map((opt) => {
                    const selected =
                      customRateIDR === 0 && priceRange === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setPriceRange(opt.id);
                          setCustomRateIDR(0);
                        }}
                        className={cn(
                          "flex items-start justify-between gap-3 rounded-xl border p-4 text-left transition-all duration-150 active:scale-[0.99]",
                          selected
                            ? "border-[#1D4ED8] bg-[#EFF6FF]/60 ring-1 ring-[#1D4ED8]"
                            : "border-[#ECE8E4] bg-white hover:border-[#BFDBFE] hover:bg-[#F5F3F0]/50"
                        )}
                      >
                        <div>
                          <div className="font-display text-[15px] font-semibold text-[#1C1917] tabular-nums">
                            {opt.label}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B645E]">
                            {opt.sub}
                          </p>
                        </div>
                        {selected && (
                          <Check className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                        )}
                      </button>
                    );
                  })}
                </div>

                <div className="mt-4 rounded-xl border border-[#ECE8E4] bg-[#F5F3F0]/50 p-4">
                  <label className="mb-1.5 block text-xs font-medium text-[#6B645E]">
                    Atau isi nominal tarif persisnya (otomatis format titik):
                  </label>
                  <CurrencyInput
                    value={customRateIDR}
                    onChange={(val) => {
                      setCustomRateIDR(val);
                      if (val > 0) setPriceRange("");
                    }}
                    placeholder="2.500.000"
                    ariaLabel="Tarif jasa utama"
                    align="left"
                    className="h-10 max-w-[260px]"
                  />

                  {customRateIDR > 0 && (
                    <label className="mt-3 flex cursor-pointer items-center gap-2 text-xs text-[#1C1917]">
                      <input
                        type="checkbox"
                        checked={saveToRateCard}
                        onChange={(e) => setSaveToRateCard(e.target.checked)}
                        className="h-4 w-4 rounded border-[#DAD5CF] accent-[#1D4ED8]"
                      />
                      <span>
                        Simpan otomatis{" "}
                        <strong>
                          Jasa {resolvedProfession} ({formatIDR(customRateIDR)})
                        </strong>{" "}
                        ke daftar Rate Card saya
                      </span>
                    </label>
                  )}
                </div>
              </div>
            )}

            {/* STEP 4: Primary Automation Goal */}
            {step === 4 && (
              <div>
                <p className="font-mono-code text-xs font-semibold uppercase tracking-wider text-[#1D4ED8]">
                  Langkah 4 • Fokus Otomasi
                </p>
                <h1 className="font-display mt-2 text-2xl font-bold tracking-tight text-[#1C1917] sm:text-3xl">
                  Apa yang paling ingin kamu otomatiskan duluan?
                </h1>
                <p className="mt-1.5 text-sm text-[#6B645E]">
                  Kamu bisa <strong>pilih lebih dari satu</strong> prioritas
                  atau tulis kebutuhan khususmu sendiri.
                </p>

                <div className="mt-6 grid gap-3 sm:grid-cols-2">
                  {GOAL_OPTIONS.map((opt) => {
                    const Icon = opt.icon;
                    const selected = primaryGoals.includes(opt.id);
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() =>
                          toggleItem(primaryGoals, setPrimaryGoals, opt.id)
                        }
                        className={cn(
                          "group flex items-start gap-3 rounded-xl border p-4 text-left transition-all duration-150 active:scale-[0.99]",
                          selected
                            ? "border-[#1D4ED8] bg-[#EFF6FF]/60 ring-1 ring-[#1D4ED8]"
                            : "border-[#ECE8E4] bg-white hover:border-[#BFDBFE] hover:bg-[#F5F3F0]/50"
                        )}
                      >
                        <div
                          className={cn(
                            "flex h-9 w-9 shrink-0 items-center justify-center rounded-lg transition-colors",
                            selected
                              ? "bg-[#1D4ED8] text-white"
                              : "bg-[#F5F3F0] text-[#6B645E] group-hover:text-[#1D4ED8]"
                          )}
                        >
                          <Icon className="h-4 w-4" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center justify-between gap-2">
                            <span className="text-sm font-semibold text-[#1C1917]">
                              {opt.label}
                            </span>
                            {selected && (
                              <Check className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
                            )}
                          </div>
                          <p className="mt-0.5 text-xs text-[#6B645E]">
                            {opt.sub}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>

                {/* Custom Automation Goal */}
                <div className="mt-4">
                  <label className="mb-1.5 block text-xs font-medium text-[#6B645E]">
                    Tambahkan kebutuhan otomasi lainnya (opsional):
                  </label>
                  <input
                    type="text"
                    value={customGoal}
                    onChange={(e) => setCustomGoal(e.target.value)}
                    placeholder="Contoh: Tagihan rutin retainer bulanan ke 5 klien sekaligus..."
                    className="kd-input h-10 w-full px-3.5 text-sm"
                  />
                </div>

                {/* Live Summary Preview before entering Dashboard */}
                <div className="mt-5 rounded-xl border border-[#ECE8E4] bg-[#F5F3F0]/60 p-4 text-xs">
                  <div className="font-semibold text-[#1C1917]">
                    Ringkasan profil ruang kerjamu:
                  </div>
                  <div className="mt-1.5 flex flex-wrap gap-x-4 gap-y-1 text-[#6B645E]">
                    <span>
                      Bidang:{" "}
                      <strong className="text-[#1C1917]">
                        {resolvedProfession}
                      </strong>
                    </span>
                    <span>
                      Kapasitas:{" "}
                      <strong className="text-[#1C1917]">
                        {resolvedClients}
                      </strong>
                    </span>
                    <span>
                      Tarif:{" "}
                      <strong className="text-[#1C1917]">
                        {resolvedPrice}
                      </strong>
                    </span>
                  </div>
                </div>
              </div>
            )}
          </motion.div>
        </AnimatePresence>

        {/* Bottom Navigation Controls */}
        <div className="mt-8 flex items-center justify-between border-t border-[#ECE8E4] pt-5">
          {step > 1 ? (
            <Button variant="secondary" onClick={goPrev}>
              <ArrowLeft className="h-4 w-4" />
              Sebelumnya
            </Button>
          ) : (
            <span className="text-xs text-[#6B645E]">
              Estimasi waktu: &lt; 30 detik
            </span>
          )}

          {step < TOTAL_STEPS ? (
            <Button
              variant="primary"
              disabled={!canContinue}
              onClick={goNext}
            >
              Lanjut
              <ArrowRight className="h-4 w-4" />
            </Button>
          ) : (
            <Button
              variant="primary"
              disabled={!canContinue || isSaving}
              onClick={handleFinish}
            >
              <Sparkles className="h-4 w-4" />
              {isSaving ? "Menyiapkan..." : "Selesai & Masuk Dashboard"}
            </Button>
          )}
        </div>
      </main>
    </div>
  );
}
