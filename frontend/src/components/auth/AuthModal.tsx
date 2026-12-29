import { useEffect, useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  AlertCircle,
  ArrowRight,
  Eye,
  EyeOff,
  Loader2,
  ShieldCheck,
  Sparkles,
  X,
} from "lucide-react";
import { api, createGitHubOAuthState, setAuthToken } from "@/lib/api";
import { Button, SegmentedTabs } from "@/components/ui/primitives";

declare global {
  interface Window {
    google?: {
      accounts?: {
        oauth2?: {
          initTokenClient: (config: {
            client_id: string;
            scope: string;
            callback: (response: {
              access_token?: string;
              error?: string;
              error_description?: string;
            }) => void;
            error_callback?: (err: { type?: string; message?: string }) => void;
          }) => {
            requestAccessToken: (overrideConfig?: { prompt?: string }) => void;
          };
        };
      };
    };
  }
}

export interface AuthUser {
  name: string;
  email: string;
  businessName: string;
}

interface AuthModalProps {
  open: boolean;
  initialMode?: "login" | "register";
  onClose: () => void;
  onAuthenticated: (user: AuthUser, isNewAccount: boolean) => void;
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
  const [oauthLoading, setOauthLoading] = useState<"google" | "github" | null>(
    null
  );
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const { data: providers } = useQuery({
    queryKey: ["auth-providers"],
    queryFn: api.getAuthProviders,
    enabled: open,
    staleTime: 60_000,
  });

  useEffect(() => {
    if (open) {
      setMode(initialMode);
      setErrorMsg(null);
      if (initialMode === "register") {
        setEmail("");
        setPassword("");
      } else {
        setEmail("demo@kawaldeal.id");
        setPassword("kawaldeal-demo");
      }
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
    setErrorMsg(null);
    try {
      const res = await api.demoLogin();
      if (res.token) setAuthToken(res.token);
      toast.success("Masuk ke Demo Mode", {
        description: `Selamat datang, ${res.user.business_name}!`,
      });
      onAuthenticated(
        {
          name: res.user.name,
          email: res.user.email,
          businessName: res.user.business_name,
        },
        false
      );
    } catch {
      toast.success("Masuk ke Demo Mode", {
        description: "Selamat datang di KawalDeal Studio.",
      });
      onAuthenticated(
        {
          name: "Raka Pratama (Demo)",
          email: "demo@kawaldeal.id",
          businessName: "KawalDeal Studio",
        },
        false
      );
    } finally {
      setIsLoading(false);
    }
  };

  const startGoogleRedirect = (clientId: string) => {
    const redirectUri = window.location.origin;
    const params = new URLSearchParams({
      client_id: clientId,
      redirect_uri: redirectUri,
      response_type: "token",
      scope: "openid email profile",
      state: "google_oauth",
      prompt: "select_account",
    });
    window.location.href = `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
  };

  const handleGoogleLogin = () => {
    setErrorMsg(null);
    if (!providers?.google_enabled || !providers.google_client_id) {
      const msg = "Login Google belum dikonfigurasi di server.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    const clientId = providers.google_client_id;
    setOauthLoading("google");

    // If GIS script is blocked (e.g. adblocker) or not loaded, fall back directly to full-page redirect
    const oauth2 = window.google?.accounts?.oauth2;
    if (!oauth2) {
      startGoogleRedirect(clientId);
      return;
    }

    const tokenClient = oauth2.initTokenClient({
      client_id: clientId,
      scope: "openid email profile",
      callback: async (tokenResponse) => {
        if (tokenResponse.error || !tokenResponse.access_token) {
          setOauthLoading(null);
          if (tokenResponse.error !== "access_denied") {
            const msg =
              tokenResponse.error_description ||
              "Autentikasi Google dibatalkan atau gagal.";
            setErrorMsg(msg);
            toast.error("Login Google gagal", { description: msg });
          }
          return;
        }

        try {
          const res = await api.loginWithGoogle(tokenResponse.access_token);
          if (res.token) setAuthToken(res.token);
          toast.success(
            res.is_new_account
              ? "Akun Google berhasil didaftarkan!"
              : "Berhasil masuk dengan Google",
            {
              description: `Selamat datang, ${res.user.business_name}.`,
            }
          );
          onAuthenticated(
            {
              name: res.user.name,
              email: res.user.email,
              businessName: res.user.business_name,
            },
            Boolean(res.is_new_account)
          );
        } catch (err) {
          const msg =
            err instanceof Error
              ? err.message
              : "Gagal memverifikasi akun Google di server.";
          setErrorMsg(msg);
          toast.error("Login Google gagal", { description: msg });
        } finally {
          setOauthLoading(null);
        }
      },
      error_callback: (err) => {
        // Automatic fallback to full-page OAuth redirect when browser blocks popups
        if (err?.type === "popup_failed_to_open" || err?.type === "unknown") {
          startGoogleRedirect(clientId);
          return;
        }
        setOauthLoading(null);
      },
    });

    tokenClient.requestAccessToken();
  };

  const handleGitHubLogin = () => {
    setErrorMsg(null);
    if (!providers?.github_enabled || !providers.github_client_id) {
      const msg = "Login GitHub belum dikonfigurasi di server.";
      setErrorMsg(msg);
      toast.error(msg);
      return;
    }

    setOauthLoading("github");
    const redirectUri = `${window.location.origin}/`;
    const oauthState = createGitHubOAuthState();
    const params = new URLSearchParams({
      client_id: providers.github_client_id,
      scope: "read:user user:email",
      redirect_uri: redirectUri,
      state: oauthState,
    });
    window.location.href = `https://github.com/login/oauth/authorize?${params.toString()}`;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMsg(null);

    if (!email.trim()) {
      setErrorMsg("Email wajib diisi.");
      return;
    }
    if (!password) {
      setErrorMsg("Kata sandi wajib diisi.");
      return;
    }
    if (mode === "register" && !name.trim()) {
      setErrorMsg("Nama lengkap wajib diisi.");
      return;
    }

    setIsLoading(true);
    try {
      if (mode === "register") {
        const res = await api.register({
          name: name.trim(),
          business_name: businessName.trim() || `${name.trim()} Studio`,
          email: email.trim(),
          password,
        });
        if (res.token) setAuthToken(res.token);
        toast.success("Akun berhasil dibuat!", {
          description: `Selamat datang, ${res.user.business_name}.`,
        });
        onAuthenticated(
          {
            name: res.user.name,
            email: res.user.email,
            businessName: res.user.business_name,
          },
          true
        );
      } else {
        const res = await api.login({
          email: email.trim(),
          password,
        });
        if (res.token) setAuthToken(res.token);
        toast.success("Berhasil masuk", {
          description: `Sesi aktif sebagai ${res.user.business_name}.`,
        });
        onAuthenticated(
          {
            name: res.user.name,
            email: res.user.email,
            businessName: res.user.business_name,
          },
          false
        );
      }
    } catch (err) {
      const msg =
        err instanceof Error
          ? err.message
          : mode === "register"
          ? "Gagal mendaftarkan akun. Coba lagi."
          : "Email atau kata sandi salah.";
      setErrorMsg(msg);
      toast.error(
        mode === "register" ? "Pendaftaran gagal" : "Gagal masuk",
        { description: msg }
      );
    } finally {
      setIsLoading(false);
    }
  };

  const busy = isLoading || oauthLoading !== null;
  const googleReady = Boolean(providers?.google_enabled && providers.google_client_id);
  const githubReady = Boolean(providers?.github_enabled && providers.github_client_id);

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
            className="relative z-10 max-h-[90vh] w-full max-w-[420px] overflow-y-auto rounded-2xl border border-[#ECE8E4] bg-white p-5 shadow-[0_24px_64px_rgba(28,25,23,0.18)] sm:p-6"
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
                onChange={(nextMode) => {
                  setMode(nextMode);
                  setErrorMsg(null);
                  if (
                    nextMode === "register" &&
                    email === "demo@kawaldeal.id"
                  ) {
                    setEmail("");
                    setPassword("");
                  }
                }}
                className="w-full justify-center"
                options={[
                  { value: "login", label: "Masuk (Login)" },
                  { value: "register", label: "Daftar (Sign Up)" },
                ]}
              />
            </div>

            {/* Compact 1-Row Demo Mode Trigger */}
            <button
              type="button"
              disabled={busy}
              onClick={handleDemoLogin}
              className="mt-3.5 flex w-full items-center justify-between rounded-lg border border-[#BFDBFE] bg-[#EFF6FF] px-3 py-2 text-left text-[13px] font-semibold text-[#1D4ED8] transition-colors hover:bg-[#DBEAFE] disabled:opacity-50"
            >
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="h-3.5 w-3.5" />
                Masuk Instan dengan Akun Demo
              </span>
              <ArrowRight className="h-3.5 w-3.5 shrink-0" />
            </button>

            {/* Real OAuth Buttons: Google & GitHub */}
            <div className="mt-2.5 grid grid-cols-2 gap-2.5">
              <button
                type="button"
                disabled={busy || (providers !== undefined && !googleReady)}
                title={
                  providers !== undefined && !googleReady
                    ? "Google OAuth belum dikonfigurasi di server"
                    : "Lanjutkan dengan Google"
                }
                onClick={handleGoogleLogin}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#DAD5CF] bg-white px-3 text-xs font-semibold text-[#1C1917] transition-all duration-150 hover:bg-[#F5F3F0] active:scale-[0.98] disabled:opacity-50"
              >
                {oauthLoading === "google" ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
                ) : (
                  <GoogleIcon />
                )}
                <span>Google</span>
              </button>

              <button
                type="button"
                disabled={busy || (providers !== undefined && !githubReady)}
                title={
                  providers !== undefined && !githubReady
                    ? "GitHub OAuth belum dikonfigurasi di server"
                    : "Lanjutkan dengan GitHub"
                }
                onClick={handleGitHubLogin}
                className="inline-flex h-10 items-center justify-center gap-2 rounded-lg border border-[#DAD5CF] bg-white px-3 text-xs font-semibold text-[#1C1917] transition-all duration-150 hover:bg-[#F5F3F0] active:scale-[0.98] disabled:opacity-50"
              >
                {oauthLoading === "github" ? (
                  <Loader2 className="h-4 w-4 animate-spin text-[#1D4ED8]" />
                ) : (
                  <GitHubIcon />
                )}
                <span>GitHub</span>
              </button>
            </div>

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

                {errorMsg && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-lg border border-[#F6CFCF] bg-[#FEF2F2] px-3 py-2 text-xs text-[#B91C1C]"
                  >
                    <AlertCircle className="mt-0.5 h-3.5 w-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}

                <Button
                  type="submit"
                  variant="primary"
                  disabled={busy}
                  className="mt-1 min-h-[40px] w-full"
                >
                  {isLoading
                    ? mode === "login"
                      ? "Memeriksa..."
                      : "Mendaftarkan..."
                    : mode === "login"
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

function GoogleIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.2-2.27H12v4.51h6.47c-.29 1.48-1.14 2.73-2.4 3.58v3h3.86c2.26-2.09 3.56-5.17 3.56-8.82z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.86-3c-1.08.72-2.45 1.16-4.07 1.16-3.13 0-5.78-2.11-6.73-4.96H1.29v3.09C3.26 21.3 7.31 24 12 24z"
      />
      <path
        fill="#FBBC05"
        d="M5.27 14.29c-.25-.72-.38-1.49-.38-2.29s.14-1.57.38-2.29V6.62H1.29A11.96 11.96 0 0 0 0 12c0 1.94.46 3.77 1.29 5.38l3.98-3.09z"
      />
      <path
        fill="#EA4335"
        d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.98 3.09c.95-2.85 3.6-4.96 6.73-4.96z"
      />
    </svg>
  );
}

function GitHubIcon() {
  return (
    <svg className="h-4 w-4 shrink-0" viewBox="0 0 24 24" aria-hidden="true">
      <path
        fill="#1C1917"
        fillRule="evenodd"
        clipRule="evenodd"
        d="M12 0C5.37 0 0 5.37 0 12c0 5.31 3.435 9.795 8.205 11.385.6.105.825-.255.825-.57 0-.285-.015-1.23-.015-2.235-3.015.555-3.795-.735-4.035-1.41-.135-.345-.72-1.41-1.23-1.695-.42-.225-1.02-.78-.015-.795.945-.015 1.62.87 1.845 1.23 1.08 1.815 2.805 1.305 3.495.99.105-.78.42-1.305.765-1.605-2.67-.3-5.46-1.335-5.46-5.925 0-1.305.465-2.385 1.23-3.225-.12-.3-.54-1.53.12-3.18 0 0 1.005-.315 3.3 1.23.96-.27 1.98-.405 3-.405s2.04.135 3 .405c2.295-1.56 3.3-1.23 3.3-1.23.66 1.65.24 2.88.12 3.18.765.84 1.23 1.905 1.23 3.225 0 4.605-2.805 5.625-5.475 5.925.435.375.81 1.095.81 2.22 0 1.605-.015 2.895-.015 3.3 0 .315.225.69.825.57A12.02 12.02 0 0 0 24 12c0-6.63-5.37-12-12-12z"
      />
    </svg>
  );
}
