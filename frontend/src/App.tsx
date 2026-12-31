import { useEffect, useRef, useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Toaster, toast } from "sonner";
import {
  api,
  ApiError,
  clearAuthToken,
  getAuthToken,
  onUnauthorized,
  setAuthToken,
  verifyAndConsumeGitHubOAuthState,
  type Invoice,
} from "@/lib/api";
import { AppShell, type NavPage } from "@/components/layout/AppShell";
import { CommandPalette } from "@/components/layout/CommandPalette";
import {
  ProfileAccountModal,
  readProfileOverride,
  type ProfileOverride,
} from "@/components/layout/ProfileAccountModal";
import { ErrorBoundary } from "@/components/layout/ErrorBoundary";
import {
  Error401Page,
  Error403Page,
  Error404Page,
  Error500Page,
  Error503Page,
  type AppErrorCode,
} from "@/pages/ErrorPage";
import { CommandCenterPage } from "@/pages/CommandCenterPage";
import { ProjectsPage } from "@/pages/ProjectsPage";
import { InvoicesPage } from "@/pages/InvoicesPage";
import { ScheduledBillingsPage } from "@/pages/ScheduledBillingsPage";
import { RateCardsPage } from "@/pages/RateCardsPage";
import { NotificationsPage } from "@/pages/NotificationsPage";
import { TelegramIntegrationPage } from "@/pages/TelegramIntegrationPage";
import { LandingPage } from "@/pages/LandingPage";
import { AuthModal, type AuthUser } from "@/components/auth/AuthModal";
import {
  OnboardingPage,
  readOnboardingProfile,
  type OnboardingProfile,
} from "@/pages/OnboardingPage";
import {
  FeatureTourModal,
  hasSeenFeatureTour,
} from "@/components/onboarding/FeatureTourModal";
import { AGENT_PRESETS } from "@/components/command-center/AgentCommandBox";
import { resetQuickStartDismissed } from "@/components/command-center/QuickStartChecklistCard";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      refetchInterval: 15000,
      retry: 1,
    },
  },
});

type AppScreen = "landing" | "onboarding" | "dashboard";

const SESSION_KEY = "kawaldeal_session_user_v1";

function readSessionUser(): AuthUser | null {
  try {
    const raw = sessionStorage.getItem(SESSION_KEY);
    return raw ? (JSON.parse(raw) as AuthUser) : null;
  } catch {
    return null;
  }
}

function KawalDealWorkspace({
  user,
  onboardingProfile,
  autoStartTour,
  onTourConsumed,
  onUpdateProfile,
  onEditOnboarding,
  onLogout,
}: {
  user: AuthUser;
  onboardingProfile: OnboardingProfile | null;
  autoStartTour: boolean;
  onTourConsumed: () => void;
  onUpdateProfile: (override: ProfileOverride) => void;
  onEditOnboarding: () => void;
  onLogout: () => void;
}) {
  const [activePage, setActivePage] = useState<NavPage>("command-center");
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [profileModalOpen, setProfileModalOpen] = useState(false);
  const [tourOpen, setTourOpen] = useState(
    () => autoStartTour || !hasSeenFeatureTour()
  );
  const [prefilledPrompt, setPrefilledPrompt] = useState<{
    trigger: string;
    prompt: string;
    autoRun?: boolean;
  } | null>(null);

  const { data: health, isError: healthError } = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
  });

  const { data: pendingApprovals = [] } = useQuery({
    queryKey: ["approvals", "pending"],
    queryFn: () => api.listApprovals("pending"),
  });

  const goToCommandCenterWithPreset = (
    trigger: string,
    prompt: string,
    autoRun = false
  ) => {
    setPrefilledPrompt({ trigger, prompt, autoRun });
    setActivePage("command-center");
  };

  const handleRemindOverdue = (inv: Invoice) => {
    goToCommandCenterWithPreset(
      "check_overdue",
      `Siapkan pengingat penagihan untuk invoice jatuh tempo ${inv.invoice_number} atas nama ${inv.client_name || "klien"} (${inv.client_email || ""}) sebesar Rp${inv.amount_idr.toLocaleString("id-ID")}.`
    );
  };

  return (
    <>
      <AppShell
        activePage={activePage}
        onNavigate={setActivePage}
        pendingApprovalCount={pendingApprovals.length}
        health={health}
        healthError={healthError}
        userName={user.businessName}
        userEmail={user.email}
        onOpenCommandPalette={() => setCommandPaletteOpen(true)}
        onOpenProfile={() => setProfileModalOpen(true)}
        onOpenGuide={() => {
          setActivePage("command-center");
          window.setTimeout(() => setTourOpen(true), 80);
        }}
        onLogout={onLogout}
      >
      <AnimatePresence mode="wait">
        <motion.div
          key={activePage}
          initial={{ opacity: 0, y: 6 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, y: -4 }}
          transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
        >
          {activePage === "command-center" && (
            <CommandCenterPage
              health={health}
              userEmail={user.email}
              onboardingProfile={onboardingProfile}
              onEditOnboarding={onEditOnboarding}
              prefilledPrompt={prefilledPrompt}
              onClearPrefill={() => setPrefilledPrompt(null)}
              onNavigate={setActivePage}
              onNavigateNotifications={() => setActivePage("notifications")}
            />
          )}

          {activePage === "projects" && (
            <ProjectsPage
              onCreateClientBrief={(prompt, autoRun) =>
                goToCommandCenterWithPreset("brief_intake", prompt, autoRun)
              }
            />
          )}

          {activePage === "invoices" && (
            <InvoicesPage
              onIssueInvoice={() =>
                goToCommandCenterWithPreset(
                  AGENT_PRESETS[1].trigger,
                  AGENT_PRESETS[1].prompt
                )
              }
              onRemindOverdue={handleRemindOverdue}
            />
          )}

          {activePage === "schedules" && <ScheduledBillingsPage />}

          {activePage === "rate-cards" && <RateCardsPage />}

          {activePage === "notifications" && <NotificationsPage />}

          {activePage === "telegram" && <TelegramIntegrationPage />}
        </motion.div>
      </AnimatePresence>
    </AppShell>

      <CommandPalette
        open={commandPaletteOpen}
        onOpenChange={setCommandPaletteOpen}
        onNavigate={setActivePage}
        onRunPreset={goToCommandCenterWithPreset}
        onOpenGuide={() => {
          setActivePage("command-center");
          window.setTimeout(() => setTourOpen(true), 80);
        }}
      />

      <ProfileAccountModal
        open={profileModalOpen}
        user={user}
        onboardingProfile={onboardingProfile}
        onClose={() => setProfileModalOpen(false)}
        onSaveProfile={onUpdateProfile}
        onEditOnboarding={onEditOnboarding}
        onOpenGuide={() => {
          setActivePage("command-center");
          window.setTimeout(() => setTourOpen(true), 80);
        }}
        onShowQuickStart={() => {
          resetQuickStartDismissed(user.email);
          setActivePage("command-center");
          window.scrollTo({ top: 0, behavior: "smooth" });
          toast.success("Panduan Mulai Cepat ditampilkan kembali");
        }}
      />

      <FeatureTourModal
        open={tourOpen}
        onClose={() => {
          setTourOpen(false);
          onTourConsumed();
        }}
      />
    </>
  );
}

function resolveErrorCodeFromPath(pathname: string): AppErrorCode | null {
  const clean = pathname.replace(/\/+$/, "") || "/";
  if (clean === "/") return null;
  if (clean === "/error/401" || clean === "/401") return 401;
  if (clean === "/error/403" || clean === "/403") return 403;
  if (clean === "/error/404" || clean === "/404") return 404;
  if (clean === "/error/500" || clean === "/500") return 500;
  if (clean === "/error/503" || clean === "/503") return 503;
  return 404;
}

function RootRouter() {
  const [user, setUser] = useState<AuthUser | null>(() => readSessionUser());
  const [onboardingProfile, setOnboardingProfile] =
    useState<OnboardingProfile | null>(() => {
      const initial = readSessionUser();
      return initial ? readOnboardingProfile(initial.email) : null;
    });
  const [screen, setScreen] = useState<AppScreen>(() =>
    readSessionUser() ? "dashboard" : "landing"
  );
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [shouldStartTour, setShouldStartTour] = useState(false);
  const [activeErrorCode, setActiveErrorCode] = useState<AppErrorCode | null>(
    () => resolveErrorCodeFromPath(window.location.pathname)
  );
  const [requestedPath, setRequestedPath] = useState(
    () => window.location.pathname
  );
  const githubHandledRef = useRef(false);
  const googleHandledRef = useRef(false);

  // Handle Google OAuth redirect fallback callback (#access_token=...&state=google_oauth)
  useEffect(() => {
    const rawHash = window.location.hash.replace(/^#/, "");
    if (!rawHash || googleHandledRef.current) return;
    const params = new URLSearchParams(rawHash);
    if (params.get("state") !== "google_oauth") return;

    googleHandledRef.current = true;
    const accessToken = params.get("access_token");
    const oauthErr = params.get("error");
    window.history.replaceState(
      {},
      document.title,
      window.location.pathname + window.location.search
    );

    if (oauthErr || !accessToken) {
      if (oauthErr && oauthErr !== "access_denied") {
        toast.error("Login Google gagal", { description: oauthErr });
      }
      return;
    }

    const toastId = toast.loading("Memverifikasi akun Google...");
    api
      .loginWithGoogle(accessToken)
      .then((res) => {
        if (res.token) setAuthToken(res.token);
        toast.success(
          res.is_new_account
            ? "Akun Google berhasil didaftarkan!"
            : "Berhasil masuk dengan Google",
          {
            id: toastId,
            description: `Selamat datang, ${res.user.business_name}.`,
          }
        );
        enterAuthenticated(
          {
            name: res.user.name,
            email: res.user.email,
            businessName: res.user.business_name,
          },
          Boolean(res.is_new_account)
        );
      })
      .catch((err) => {
        toast.error("Login Google gagal", {
          id: toastId,
          description:
            err instanceof Error
              ? err.message
              : "Gagal memverifikasi akun Google di server.",
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const handlePopState = () => {
      setRequestedPath(window.location.pathname);
      setActiveErrorCode(resolveErrorCodeFromPath(window.location.pathname));
    };
    window.addEventListener("popstate", handlePopState);
    return () => window.removeEventListener("popstate", handlePopState);
  }, []);

  // Handle GitHub OAuth redirect callback (?code=...&state=github_oauth:<nonce>)
  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    const code = params.get("code");
    const state = params.get("state");
    if (!code || !state?.startsWith("github_oauth") || githubHandledRef.current) {
      return;
    }

    githubHandledRef.current = true;
    const redirectUri = `${window.location.origin}/`;
    window.history.replaceState({}, document.title, window.location.pathname);

    if (!verifyAndConsumeGitHubOAuthState(state)) {
      toast.error("Verifikasi sesi GitHub tidak valid", {
        description:
          "Silakan ulangi tombol Masuk dengan GitHub untuk keamanan akun.",
      });
      return;
    }

    const toastId = toast.loading("Memverifikasi akun GitHub...");
    api
      .loginWithGitHub(code, redirectUri)
      .then((res) => {
        if (res.token) setAuthToken(res.token);
        toast.success(
          res.is_new_account
            ? "Akun GitHub berhasil didaftarkan!"
            : "Berhasil masuk dengan GitHub",
          {
            id: toastId,
            description: `Selamat datang, ${res.user.business_name}.`,
          }
        );
        enterAuthenticated(
          {
            name: res.user.name,
            email: res.user.email,
            businessName: res.user.business_name,
          },
          Boolean(res.is_new_account)
        );
      })
      .catch((err) => {
        toast.error("Login GitHub gagal", {
          id: toastId,
          description:
            err instanceof Error
              ? err.message
              : "Gagal memverifikasi kode OAuth GitHub.",
        });
      });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  // Listen for mid-session 401 Unauthorized responses
  useEffect(() => {
    return onUnauthorized(() => {
      clearAuthToken();
      try {
        sessionStorage.removeItem(SESSION_KEY);
      } catch {
        // ignore
      }
      queryClient.clear();
      setUser(null);
      setOnboardingProfile(null);
      setScreen("landing");
      setActiveErrorCode(401);
      toast.warning("Sesi login kamu telah berakhir", {
        description: "Silakan masuk kembali untuk melanjutkan.",
      });
    });
  }, []);

  // Verify active JWT session via /api/auth/me on initial mount
  useEffect(() => {
    const token = getAuthToken();
    if (!token) return;
    let cancelled = false;
    api
      .getMe()
      .then((res) => {
        if (cancelled) return;
        const override = readProfileOverride(res.user.email);
        const verifiedUser: AuthUser = {
          name: override?.name || res.user.name,
          email: res.user.email,
          businessName: override?.businessName || res.user.business_name,
        };
        try {
          sessionStorage.setItem(SESSION_KEY, JSON.stringify(verifiedUser));
        } catch {
          // ignore
        }
        setUser(verifiedUser);
        setOnboardingProfile(readOnboardingProfile(verifiedUser.email));
        setScreen((prev) => (prev === "landing" ? "dashboard" : prev));
      })
      .catch((err) => {
        if (cancelled) return;
        if (err instanceof ApiError && err.status === 401) {
          clearAuthToken();
          try {
            sessionStorage.removeItem(SESSION_KEY);
          } catch {
            // ignore
          }
          queryClient.clear();
          setUser(null);
          setOnboardingProfile(null);
          setScreen("landing");
        }
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const enterAuthenticated = (nextUser: AuthUser, isNewAccount: boolean) => {
    queryClient.clear();
    const override = readProfileOverride(nextUser.email);
    const mergedUser: AuthUser = {
      ...nextUser,
      name: override?.name || nextUser.name,
      businessName: override?.businessName || nextUser.businessName,
    };
    try {
      sessionStorage.setItem(SESSION_KEY, JSON.stringify(mergedUser));
    } catch {
      // ignore storage errors
    }
    setUser(mergedUser);
    setAuthModalOpen(false);
    const existingProfile = readOnboardingProfile(mergedUser.email);
    setOnboardingProfile(existingProfile);
    if (window.location.hash || window.location.pathname !== "/") {
      window.history.replaceState({}, document.title, "/");
    }
    window.scrollTo(0, 0);
    // Demo & Login go straight to Dashboard; Onboarding shows for new sign-ups
    setScreen(isNewAccount ? "onboarding" : "dashboard");
  };

  const handleEnterDemoDirect = async () => {
    try {
      const res = await api.demoLogin();
      if (res.token) setAuthToken(res.token);
      enterAuthenticated(
        {
          name: res.user.name,
          email: res.user.email,
          businessName: res.user.business_name,
        },
        false
      );
    } catch {
      enterAuthenticated(
        {
          name: "Raka Pratama (Demo)",
          email: "demo@kawaldeal.id",
          businessName: "KawalDeal Studio",
        },
        false
      );
    }
    toast.success("Masuk ke Dashboard Demo", {
      description: "KawalDeal Studio siap digunakan.",
    });
  };

  const handleUpdateProfile = (override: ProfileOverride) => {
    setUser((prev) => {
      if (!prev) return prev;
      const updated: AuthUser = {
        ...prev,
        name: override.name,
        businessName: override.businessName,
      };
      try {
        sessionStorage.setItem(SESSION_KEY, JSON.stringify(updated));
      } catch {
        // ignore
      }
      return updated;
    });
  };

  const handleLogout = () => {
    clearAuthToken();
    try {
      sessionStorage.removeItem(SESSION_KEY);
    } catch {
      // ignore
    }
    queryClient.clear();
    setUser(null);
    setOnboardingProfile(null);
    setScreen("landing");
    toast.info("Kamu telah keluar dari sesi", {
      description: "Token dan cache akun telah dibersihkan.",
    });
  };

  const handleResetToHome = () => {
    window.history.replaceState({}, document.title, "/");
    setRequestedPath("/");
    setActiveErrorCode(null);
  };

  if (activeErrorCode === 401) {
    return (
      <Error401Page
        onGoHome={handleResetToHome}
        onLogin={() => {
          handleResetToHome();
          setScreen("landing");
          setAuthMode("login");
          setAuthModalOpen(true);
        }}
      />
    );
  }

  if (activeErrorCode === 403) {
    return <Error403Page onGoHome={handleResetToHome} />;
  }

  if (activeErrorCode === 404) {
    return (
      <Error404Page
        requestedPath={requestedPath !== "/error/404" ? requestedPath : undefined}
        onGoHome={handleResetToHome}
      />
    );
  }

  if (activeErrorCode === 500) {
    return (
      <Error500Page
        onGoHome={handleResetToHome}
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (activeErrorCode === 503) {
    return (
      <Error503Page
        onGoHome={handleResetToHome}
        onRetry={() => window.location.reload()}
      />
    );
  }

  if (screen === "onboarding" && user) {
    return (
      <OnboardingPage
        userName={user.businessName}
        userEmail={user.email}
        onComplete={(profile) => {
          setOnboardingProfile(profile);
          queryClient.invalidateQueries({ queryKey: ["rate-cards"] });
          setShouldStartTour(true);
          setScreen("dashboard");
        }}
        onSkip={() => {
          setShouldStartTour(true);
          setScreen("dashboard");
        }}
      />
    );
  }

  if (screen === "dashboard" && user) {
    return (
      <KawalDealWorkspace
        user={user}
        onboardingProfile={onboardingProfile}
        autoStartTour={shouldStartTour}
        onTourConsumed={() => setShouldStartTour(false)}
        onUpdateProfile={handleUpdateProfile}
        onEditOnboarding={() => setScreen("onboarding")}
        onLogout={handleLogout}
      />
    );
  }

  return (
    <>
      <LandingPage
        onOpenAuth={(mode = "login") => {
          setAuthMode(mode);
          setAuthModalOpen(true);
        }}
        onEnterDemo={handleEnterDemoDirect}
      />
      <AuthModal
        open={authModalOpen}
        initialMode={authMode}
        onClose={() => setAuthModalOpen(false)}
        onAuthenticated={enterAuthenticated}
      />
    </>
  );
}

export default function App() {
  const [isMobileViewport, setIsMobileViewport] = useState(() =>
    typeof window !== "undefined"
      ? window.matchMedia("(max-width: 767px)").matches
      : false
  );

  useEffect(() => {
    const mq = window.matchMedia("(max-width: 767px)");
    const update = (e: MediaQueryListEvent) => setIsMobileViewport(e.matches);
    setIsMobileViewport(mq.matches);
    mq.addEventListener("change", update);
    return () => mq.removeEventListener("change", update);
  }, []);

  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <ErrorBoundary>
          <RootRouter />
        </ErrorBoundary>
        <Toaster
          position={isMobileViewport ? "top-center" : "bottom-right"}
          offset={isMobileViewport ? 64 : 16}
          richColors
          closeButton
          toastOptions={{
            style: {
              fontFamily: "var(--font-sans)",
              borderRadius: "10px",
            },
          }}
        />
      </QueryClientProvider>
    </MotionConfig>
  );
}
