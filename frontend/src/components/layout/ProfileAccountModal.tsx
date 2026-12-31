import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import {
  BookOpen,
  Building2,
  Check,
  Mail,
  Phone,
  Rocket,
  SlidersHorizontal,
  User,
  X,
} from "lucide-react";
import { toast } from "sonner";
import { api, getAuthToken, setAuthToken } from "@/lib/api";
import { isQuickStartDismissed } from "@/components/command-center/QuickStartChecklistCard";
import type { AuthUser } from "@/components/auth/AuthModal";
import type { OnboardingProfile } from "@/pages/OnboardingPage";
import { Button } from "@/components/ui/primitives";

const PROFILE_OVERRIDE_PREFIX = "kawaldeal_profile_override_v1:";

export interface ProfileOverride {
  name: string;
  businessName: string;
  phone?: string;
  tagline?: string;
}

function getProfileOverrideKey(email: string): string {
  return `${PROFILE_OVERRIDE_PREFIX}${email.trim().toLowerCase()}`;
}

export function readProfileOverride(email: string): ProfileOverride | null {
  try {
    const raw = localStorage.getItem(getProfileOverrideKey(email));
    if (!raw) return null;
    return JSON.parse(raw) as ProfileOverride;
  } catch {
    return null;
  }
}

export function saveProfileOverride(
  email: string,
  override: ProfileOverride
): void {
  try {
    localStorage.setItem(getProfileOverrideKey(email), JSON.stringify(override));
  } catch {
    // ignore storage quota errors
  }
}

function getInitials(label: string): string {
  const words = label
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (words.length === 0) return "KD";
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase();
  return `${words[0][0]}${words[1][0]}`.toUpperCase();
}

interface ProfileAccountModalProps {
  open: boolean;
  user: AuthUser;
  onboardingProfile?: OnboardingProfile | null;
  onClose: () => void;
  onSaveProfile: (updated: ProfileOverride) => void;
  onEditOnboarding: () => void;
  onOpenGuide: () => void;
  onShowQuickStart?: () => void;
}

export function ProfileAccountModal({
  open,
  user,
  onboardingProfile,
  onClose,
  onSaveProfile,
  onEditOnboarding,
  onOpenGuide,
  onShowQuickStart,
}: ProfileAccountModalProps) {
  const [name, setName] = useState(user.name);
  const [businessName, setBusinessName] = useState(user.businessName);
  const [phone, setPhone] = useState("");
  const [tagline, setTagline] = useState("");
  const [isSaving, setIsSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!open) return;
    const saved = readProfileOverride(user.email);
    setName(saved?.name || user.name);
    setBusinessName(saved?.businessName || user.businessName);
    setPhone(saved?.phone || "");
    setTagline(saved?.tagline || "");
    setErrorMsg(null);
  }, [open, user.email, user.name, user.businessName]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape" && !isSaving) onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, isSaving, onClose]);

  const canSave =
    !isSaving && name.trim().length > 0 && businessName.trim().length > 0;
  const initials = getInitials(businessName || name);
  const isDemo = user.email.toLowerCase() === "demo@kawaldeal.id";

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;

    const trimmedName = name.trim();
    const trimmedBusiness = businessName.trim();
    const trimmedPhone = phone.trim();
    const trimmedTagline = tagline.trim();

    setIsSaving(true);
    setErrorMsg(null);

    try {
      if (getAuthToken()) {
        const res = await api.updateProfile({
          name: trimmedName,
          business_name: trimmedBusiness,
        });
        if (res.token) {
          setAuthToken(res.token);
        }
        const payload: ProfileOverride = {
          name: res.user?.name || trimmedName,
          businessName: res.user?.business_name || trimmedBusiness,
          phone: trimmedPhone,
          tagline: trimmedTagline,
        };
        saveProfileOverride(user.email, payload);
        onSaveProfile(payload);
        toast.success("Profil akun disimpan ke server", {
          description: `Nama & studio "${payload.businessName}" sekarang sinkron dengan PDF & tanda tangan AI.`,
        });
      } else {
        const payload: ProfileOverride = {
          name: trimmedName,
          businessName: trimmedBusiness,
          phone: trimmedPhone,
          tagline: trimmedTagline,
        };
        saveProfileOverride(user.email, payload);
        onSaveProfile(payload);
        toast.success("Profil akun diperbarui", {
          description: `Tampilan bisnis diperbarui menjadi ${payload.businessName}.`,
        });
      }
      onClose();
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : "Gagal menyimpan perubahan profil ke server.";
      setErrorMsg(msg);
      toast.error("Gagal memperbarui profil", { description: msg });
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
          aria-labelledby="profile-account-title"
        >
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.16 }}
            onClick={onClose}
            className="fixed inset-0 bg-[#1C1917]/40 backdrop-blur-[2px]"
          />

          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 8 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.97, y: 6 }}
            transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
            className="relative z-10 max-h-[90vh] w-full max-w-[500px] overflow-y-auto rounded-2xl border border-[#ECE8E4] bg-white shadow-2xl"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3 border-b border-[#ECE8E4] px-5 py-4 sm:px-6">
              <div className="flex items-center gap-3">
                <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-[#1D4ED8] text-sm font-bold text-white">
                  {initials}
                </div>
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2
                      id="profile-account-title"
                      className="text-base font-semibold text-[#1C1917]"
                    >
                      Profil &amp; Akun Bisnis
                    </h2>
                    <span className="rounded bg-[#F5F3F0] px-1.5 py-0.5 text-[11px] font-medium text-[#6B645E]">
                      {isDemo ? "Mode Demo" : "Akun Aktif"}
                    </span>
                  </div>
                  <p className="mt-0.5 truncate text-xs text-[#6B645E]">
                    {user.email}
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup modal profil"
                className="flex h-8 w-8 shrink-0 cursor-pointer items-center justify-center rounded-lg text-[#6B645E] transition-colors hover:bg-[#F5F3F0] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4 px-5 py-4 sm:px-6">
              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#1C1917]">
                    <User className="h-3.5 w-3.5 text-[#6B645E]" />
                    Nama Lengkap <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder="cth. Raka Pratama"
                    className="kd-input mt-1 h-9 w-full px-3 text-sm"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#1C1917]">
                    <Building2 className="h-3.5 w-3.5 text-[#6B645E]" />
                    Nama Bisnis / Studio <span className="text-[#B91C1C]">*</span>
                  </label>
                  <input
                    type="text"
                    required
                    value={businessName}
                    onChange={(e) => setBusinessName(e.target.value)}
                    placeholder="cth. KawalDeal Studio"
                    className="kd-input mt-1 h-9 w-full px-3 text-sm"
                  />
                </div>
              </div>

              <div className="grid gap-3 sm:grid-cols-2">
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#1C1917]">
                    <Mail className="h-3.5 w-3.5 text-[#6B645E]" />
                    Email Akun
                  </label>
                  <input
                    type="email"
                    value={user.email}
                    readOnly
                    disabled
                    className="mt-1 h-9 w-full cursor-not-allowed rounded-lg border border-[#ECE8E4] bg-[#F5F3F0] px-3 text-sm text-[#6B645E]"
                  />
                </div>
                <div>
                  <label className="flex items-center gap-1.5 text-xs font-medium text-[#1C1917]">
                    <Phone className="h-3.5 w-3.5 text-[#6B645E]" />
                    WhatsApp Bisnis (opsional)
                  </label>
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    placeholder="cth. 6281234567890"
                    className="kd-input mt-1 h-9 w-full px-3 text-sm"
                  />
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-[#1C1917]">
                  Spesialisasi / Tagline (opsional)
                </label>
                <input
                  type="text"
                  value={tagline}
                  onChange={(e) => setTagline(e.target.value)}
                  placeholder="cth. Web Developer & UI/UX Freelancer"
                  className="kd-input mt-1 h-9 w-full px-3 text-sm"
                />
              </div>

              {/* Onboarding summary & quick shortcuts */}
              <div className="rounded-xl border border-[#ECE8E4] bg-[#FAF8F5] p-3.5">
                <div className="text-xs font-semibold text-[#1C1917]">
                  Preferensi Workspace &amp; Panduan
                </div>
                {onboardingProfile ? (
                  <p className="mt-1 text-xs leading-relaxed text-[#6B645E]">
                    Fokus:{" "}
                    <strong className="font-medium text-[#1C1917]">
                      {onboardingProfile.profession || "Freelancer"}
                    </strong>{" "}
                    • Klien mingguan:{" "}
                    <strong className="font-medium text-[#1C1917]">
                      {onboardingProfile.weeklyClients}
                    </strong>
                  </p>
                ) : (
                  <p className="mt-1 text-xs text-[#6B645E]">
                    Atur jenis jasa &amp; standar harga di Onboarding agar AI
                    Agent makin presisi.
                  </p>
                )}

                <div className="mt-3 flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onEditOnboarding();
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ECE8E4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                  >
                    <SlidersHorizontal className="h-3.5 w-3.5" />
                    Ubah Preferensi Onboarding
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenGuide();
                    }}
                    className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#ECE8E4] bg-white px-2.5 py-1.5 text-xs font-medium text-[#1C1917] transition-colors hover:border-[#BFDBFE] hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                  >
                    <BookOpen className="h-3.5 w-3.5" />
                    Putar Ulang Tur Panduan
                  </button>
                  {onShowQuickStart && isQuickStartDismissed(user.email) && (
                    <button
                      type="button"
                      onClick={() => {
                        onClose();
                        onShowQuickStart();
                      }}
                      className="inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-2.5 py-1.5 text-xs font-medium text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE]"
                    >
                      <Rocket className="h-3.5 w-3.5" />
                      Tampilkan Mulai Cepat
                    </button>
                  )}
                </div>
              </div>

              {errorMsg && (
                <div
                  role="alert"
                  className="rounded-lg border border-[#F6CFCF] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
                >
                  {errorMsg}
                </div>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-[#ECE8E4] pt-3">
                <Button
                  type="button"
                  variant="secondary"
                  disabled={isSaving}
                  onClick={onClose}
                >
                  Batal
                </Button>
                <Button type="submit" variant="primary" disabled={!canSave}>
                  <Check className="h-3.5 w-3.5" />
                  {isSaving ? "Menyimpan..." : "Simpan Perubahan"}
                </Button>
              </div>
            </form>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
