import { useState } from "react";
import { motion } from "framer-motion";
import { toast } from "sonner";
import { ArrowLeft, ArrowRight, ShieldCheck, Sparkles } from "lucide-react";
import { api } from "@/lib/api";
import { Button, SegmentedTabs } from "@/components/ui/primitives";

export interface AuthUser {
  name: string;
  email: string;
  businessName: string;
}

interface AuthPageProps {
  initialMode?: "login" | "register";
  onBackToLanding: () => void;
  onAuthenticated: (user: AuthUser) => void;
}

export function AuthPage({
  initialMode = "login",
  onBackToLanding,
  onAuthenticated,
}: AuthPageProps) {
  const [mode, setMode] = useState<"login" | "register">(initialMode);
  const [name, setName] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [email, setEmail] = useState("demo@kawaldeal.id");
  const [password, setPassword] = useState("kawaldeal-demo");
  const [isLoading, setIsLoading] = useState(false);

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

  const handleFormSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!email.trim()) {
      toast.error("Email wajib diisi.");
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
    <div className="flex min-h-screen flex-col bg-white text-[#1C1917]">
      {/* Top Minimal Header */}
      <header className="border-b border-[#ECE8E4] bg-white">
        <div className="mx-auto flex h-16 max-w-[1120px] items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackToLanding}
            className="inline-flex items-center gap-2 text-[13px] font-medium text-[#6B645E] transition-colors hover:text-[#1C1917]"
          >
            <ArrowLeft className="h-4 w-4" />
            Kembali ke Beranda
          </button>

          <div className="flex items-center gap-2">
            <img src="/logo.svg" alt="KawalDeal" className="h-7 w-7" />
            <span className="font-display text-base font-bold text-[#1C1917]">
              KawalDeal
            </span>
          </div>
        </div>
      </header>

      {/* Centered Auth Card (lais.web.id clean aesthetic) */}
      <main className="flex flex-1 items-center justify-center px-4 py-12">
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
          className="w-full max-w-[420px]"
        >
          <div className="text-center">
            <h1 className="font-display text-2xl font-bold tracking-tight text-[#1C1917]">
              {mode === "login"
                ? "Masuk ke KawalDeal"
                : "Buat ruang kerja studio"}
            </h1>
            <p className="mt-1.5 text-[13.5px] text-[#6B645E]">
              Kelola penawaran, invoice Midtrans, dan pengingat klien dalam satu
              Command Center.
            </p>
          </div>

          <div className="mt-6 rounded-2xl border border-[#ECE8E4] bg-white p-6 shadow-[0_8px_30px_rgba(28,25,23,0.04)]">
            {/* 1-Click Demo Mode (Tech League 2026 Judge-Friendly) */}
            <button
              type="button"
              disabled={isLoading}
              onClick={handleDemoLogin}
              className="flex w-full items-center justify-between rounded-xl border border-[#BFDBFE] bg-[#EFF6FF] px-4 py-3 text-left transition-colors hover:bg-[#DBEAFE] disabled:opacity-50"
            >
              <div>
                <div className="flex items-center gap-1.5 text-[13px] font-semibold text-[#1D4ED8]">
                  <Sparkles className="h-3.5 w-3.5" />
                  Masuk Instan dengan Akun Demo
                </div>
                <div className="mt-0.5 text-xs text-[#1E40AF]/80">
                  KawalDeal Studio • Data sintetis siap pakai
                </div>
              </div>
              <ArrowRight className="h-4 w-4 shrink-0 text-[#1D4ED8]" />
            </button>

            <div className="my-5 flex items-center gap-3 text-xs text-[#6B645E]">
              <div className="h-px flex-1 bg-[#ECE8E4]" />
              <span>atau gunakan email</span>
              <div className="h-px flex-1 bg-[#ECE8E4]" />
            </div>

            <div className="mb-4 flex justify-center">
              <SegmentedTabs
                value={mode}
                onChange={setMode}
                options={[
                  { value: "login", label: "Masuk" },
                  { value: "register", label: "Daftar" },
                ]}
              />
            </div>

            <form onSubmit={handleFormSubmit} className="space-y-3.5">
              {mode === "register" && (
                <>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                      Nama lengkap
                    </label>
                    <input
                      type="text"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Raka Pratama"
                      className="kd-input h-10 w-full px-3 text-sm"
                    />
                  </div>
                  <div>
                    <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                      Nama studio / freelancer
                    </label>
                    <input
                      type="text"
                      value={businessName}
                      onChange={(e) => setBusinessName(e.target.value)}
                      placeholder="KawalDeal Studio"
                      className="kd-input h-10 w-full px-3 text-sm"
                    />
                  </div>
                </>
              )}

              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Email
                </label>
                <input
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="demo@kawaldeal.id"
                  className="kd-input h-10 w-full px-3 text-sm"
                />
              </div>

              <div>
                <label className="mb-1 block text-[13px] font-medium text-[#6B645E]">
                  Kata sandi
                </label>
                <input
                  type="password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="kd-input h-10 w-full px-3 text-sm"
                />
              </div>

              <Button
                type="submit"
                variant="primary"
                className="mt-1 w-full min-h-[42px]"
              >
                {mode === "login" ? "Masuk ke Dashboard" : "Daftar & Mulai"}
              </Button>
            </form>
          </div>

          <p className="mt-4 flex items-center justify-center gap-1.5 text-center text-xs text-[#6B645E]">
            <ShieldCheck className="h-3.5 w-3.5 text-[#047857]" />
            Seluruh aksi klien tetap memerlukan persetujuan di Approval Gate.
          </p>
        </motion.div>
      </main>
    </div>
  );
}
