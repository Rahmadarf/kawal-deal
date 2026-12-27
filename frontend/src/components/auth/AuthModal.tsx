import { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  ArrowRight,
  Eye,
  EyeOff,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { api } from "@/lib/api";
import { Button, SegmentedTabs } from "@/components/ui/primitives";

export interface AuthUser {
  name: string;
  email: string;
  businessName: string;
}

interface AuthModalProps {
  open: boolean;
  initialMode?: "login" | "register";
  onClose: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

const EASE = [0.22, 1, 0.36, 1] as const;

export function AuthModal({
  open,
  initialMode = "login",
  onClose,
  onAuthenticated,
}: AuthModalProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("demo@kawaldeal.id");
  const [password, setPassword] = useState("kawaldeal-demo");
  const [showPassword, setShowPassword] = useState(false);
  const [isLoading, setIsLoading] = useState(false);

  useEffect(() => {
    if (open) {
      setMode(initialMode);
    }
  }, [open, initialMode]);

  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [open, onClose]);

  const handleDemoLogin = async () => {
    setIsLoading(true);
    try {
      const res = await api.demoLogin();
      toast.success("Masuk ke Demo Mode", {
        description: `Selamat datang, ${res.user.business_name}!`,
      });
      onAuthenticated({
        name: res.user.name,
        email: res.user.email,
        businessName: res.user.business_name,
      });
    } catch {
      toast.success("Masuk ke Demo Mode", {
        description: "Selamat datang di KawalDeal Studio.",
      });
      onAuthenticated({
        name: "Raka Pratama (Demo)",
        email: "demo@kawaldeal.id",
        businessName: "KawalDeal Studio",
      });
    } finally {
      setIsLoading(false);
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Email wajib diisi.");
      return;
    }
    if (mode === "register" && !name.trim()) {
      toast.error("Nama lengkap wajib diisi.");
      return;
    }

    const displayBiz =
      mode === "register" && businessName.trim()
        ? businessName.trim()
        : "KawalDeal Studio";
    const displayName =
      mode === "register" && name.trim() ? name.trim() : "Raka Pratama";

    toast.success(
      mode === "login" ? "Berhasil masuk" : "Akun berhasil dibuat",
      {
        description: `Sesi aktif sebagai ${displayBiz}.`,
      }
    );

    onAuthenticated({
      name: displayName,
      email: email.trim(),
      businessName: displayBiz,
    });
  };

  return (
    <AnimatePresence>
      {open && (
        <div
          role="dialog"
          aria-modal="true"
          aria-labelledby="auth-modal-title"
          className="fixed inset-0 z-50 flex items-center justify-center p-4"
        >
          {/* Backdrop */}
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            onClick={onClose}
            className="absolute inset-0 bg-[#1C1917]/35 backdrop-blur-[2px]"
          />

          {/* Modal Dialog */}
          <motion.div
            initial={{ opacity: 0, scale: 0.96, y: 10 }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            exit={{ opacity: 0, scale: 0.96, y: 8 }}
            transition={{ duration: 0.22, ease: EASE }}
            className="relative z-10 w-full max-w-[430px] overflow-hidden rounded-2xl border border-[#ECE8E4] bg-white p-6 shadow-[0_24px_64px_rgba(28,25,23,0.18)]"
          >
            {/* Header */}
            <div className="flex items-start justify-between gap-3">
              <div className="flex items-center gap-2.5">
                <img src="/logo.svg" alt="KawalDeal" className="h-7 w-7" />
                <div>
                  <h2
                    id="auth-modal-title"
                    className="font-display text-lg font-bold leading-tight text-[#1C1917]"
                  >
                    {mode === "login"
                      ? "Masuk ke KawalDeal"
                      : "Daftar Akun Baru"}
                  </h2>
                  <p className="text-xs text-[#6B645E]">
                    {mode === "login"
                      ? "Lanjutkan pengelolaan proyek & tagihan klienmu."
                      : "Mulai otomatisasi quotation & invoice studimu."}
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={onClose}
                aria-label="Tutup modal"
                className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-[#6B645E] transition-colors hover:bg-[#F5F3F0] hover:text-[#1C1917]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {/* Mode Switcher (Masuk / Daftar) */}
            <div className="mt-5 flex justify-center">
              <SegmentedTabs
                value={mode}
                onChange={setMode}
                className="w-full justify-center"
                options={[
                  { value: "login", label: "Masuk (Login)" },
                  { value: "register", label: "Daftar (Sign Up)" },
                ]}
              />
            </div>

            {/* 1-Click Demo Mode */}
            <button
              type="button"
              disabled={isLoading}
              onClick={handleDemoLogin}
              className="mt-4 flex w-full items-center justify-between rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-3.5 py-2.5 text-left transition-colors hover:bg-[#DBEAFE] disabled:opacity-50"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1D4ED8]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Masuk Instan dengan Akun Demo
                </div>
                <div className="text-[11.5px] text-[#1E40AF]/80">
                  KawalDeal Studio • Tanpa perlu isi password
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
            </button>

            <div className="my-4 flex items-center gap-3 text-xs text-[#6B645E]">
              <div className="h-px flex-1 bg-[#ECE8E4]" />
              <span>atau dengan email</span>
              <div className="h-px flex-1 bg-[#ECE8E4]" />
            </div>

            {/* Animated Form Body */}
            <AnimatePresence mode="wait">
              <motion.form
                key={mode}
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.15 }}
                onSubmit={handleSubmit}
                className="space-y-3"
              >
                {mode === "register" && (
                  <div className="grid gap-3 sm:grid-cols-2">
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#6B645E]">
                        Nama lengkap
                      </label>
                      <input
                        type="text"
                        required
                        value={name}
                        onChange={(e) => setName(e.target.value)}
                        placeholder="Raka Pratama"
                        className="kd-input h-9 w-full px-3 text-sm"
                      />
                    </div>
                    <div>
                      <label className="mb-1 block text-xs font-medium text-[#6B645E]">
                        Nama studio
                      </label>
                      <input
                        type="text"
                        value={businessName}
                        onChange={(e) => setBusinessName(e.target.value)}
                        placeholder="KawalDeal Studio"
                        className="kd-input h-9 w-full px-3 text-sm"
                      />
                    </div>
                  </div>
                )}

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6B645E]">
                    Email
                  </label>
                  <input
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="demo@kawaldeal.id"
                    className="kd-input h-9 w-full px-3 text-sm"
                  />
                </div>

                <div>
                  <label className="mb-1 block text-xs font-medium text-[#6B645E]">
                    Kata sandi
                  </label>
                  <div className="relative">
                    <input
                      type={showPassword ? "text" : "password"}
                      required
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder="••••••••"
                      className="kd-input h-9 w-full pl-3 pr-9 text-sm"
                    />
                    <button
                      type="button"
                      onClick={() => setShowPassword((p) => !p)}
                      aria-label={
                        showPassword
                          ? "Sembunyikan kata sandi"
                          : "Tampilkan kata sandi"
                      }
                      className="absolute right-2.5 top-1/2 -translate-y-1/2 text-[#6B645E] hover:text-[#1C1917]"
                    >
                      {showPassword ? (
                        <EyeOff className="h-4 w-4" />
                      ) : (
                        <Eye className="h-4 w-4" />
                      )}
                    </button>
                  </div>
                </div>

                <Button
                  type="submit"
                  variant="primary"
                  className="mt-1 min-h-[40px] w-full"
                >
                  {mode === "login"
                    ? "Masuk ke Dashboard"
                    : "Buat Akun & Lanjut"}
                </Button>
              </motion.form>
            </AnimatePresence>

            <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-[11.5px] text-[#6B645E]">
              <ShieldCheck className="h-3.5 w-3.5 text-[#047857]" />
              Seluruh aksi eksternal tetap melewati Approval Gate.
            </p>
          </motion.div>
        </div>
      )}
    </AnimatePresence>
  );
}
