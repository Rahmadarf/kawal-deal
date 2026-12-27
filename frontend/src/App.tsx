import { useState } from "react";
import {
  QueryClient,
  QueryClientProvider,
  useQuery,
} from "@tanstack/react-query";
import { AnimatePresence, MotionConfig, motion } from "framer-motion";
import { Toaster } from "sonner";
import { api, type Invoice } from "@/lib/api";
import { AppShell, type NavPage } from "@/components/layout/AppShell";
import { CommandCenterPage } from "@/pages/CommandCenterPage";
import { ProjectsPage } from "@/pages/ProjectsPage";
import { InvoicesPage } from "@/pages/InvoicesPage";
import { ScheduledBillingsPage } from "@/pages/ScheduledBillingsPage";
import { RateCardsPage } from "@/pages/RateCardsPage";
import { NotificationsPage } from "@/pages/NotificationsPage";
import { AGENT_PRESETS } from "@/components/command-center/AgentCommandBox";

const queryClient = new QueryClient({
  defaultOptions: {
    queries: {
      refetchOnWindowFocus: true,
      refetchInterval: 15000,
      retry: 1,
    },
  },
});

function KawalDealWorkspace() {
  const [activePage, setActivePage] = useState<NavPage>("command-center");
  const [searchQuery, setSearchQuery] = useState("");
  const [prefilledPrompt, setPrefilledPrompt] = useState<{
    trigger: string;
    prompt: string;
  } | null>(null);

  const { data: health, isError: healthError } = useQuery({
    queryKey: ["health"],
    queryFn: api.health,
  });

  const { data: pendingApprovals = [] } = useQuery({
    queryKey: ["approvals", "pending"],
    queryFn: () => api.listApprovals("pending"),
  });

  const goToCommandCenterWithPreset = (trigger: string, prompt: string) => {
    setPrefilledPrompt({ trigger, prompt });
    setActivePage("command-center");
  };

  const handleRemindOverdue = (inv: Invoice) => {
    goToCommandCenterWithPreset(
      "check_overdue",
      `Siapkan pengingat penagihan untuk invoice jatuh tempo ${inv.invoice_number} atas nama ${inv.client_name || "klien"} (${inv.client_email || ""}) sebesar Rp${inv.amount_idr.toLocaleString("id-ID")}.`
    );
  };

  return (
    <AppShell
      activePage={activePage}
      onNavigate={setActivePage}
      pendingApprovalCount={pendingApprovals.length}
      searchQuery={searchQuery}
      onSearchChange={setSearchQuery}
      health={health}
      healthError={healthError}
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
              prefilledPrompt={prefilledPrompt}
              onClearPrefill={() => setPrefilledPrompt(null)}
              onNavigateNotifications={() => setActivePage("notifications")}
            />
          )}

          {activePage === "projects" && (
            <ProjectsPage
              searchQuery={searchQuery}
              onStartNewBrief={() =>
                goToCommandCenterWithPreset(
                  AGENT_PRESETS[0].trigger,
                  AGENT_PRESETS[0].prompt
                )
              }
            />
          )}

          {activePage === "invoices" && (
            <InvoicesPage
              globalSearch={searchQuery}
              onIssueInvoice={() =>
                goToCommandCenterWithPreset(
                  AGENT_PRESETS[1].trigger,
                  AGENT_PRESETS[1].prompt
                )
              }
              onRemindOverdue={handleRemindOverdue}
            />
          )}

          {activePage === "schedules" && (
            <ScheduledBillingsPage searchQuery={searchQuery} />
          )}

          {activePage === "rate-cards" && (
            <RateCardsPage searchQuery={searchQuery} />
          )}

          {activePage === "notifications" && (
            <NotificationsPage searchQuery={searchQuery} />
          )}
        </motion.div>
      </AnimatePresence>
    </AppShell>
  );
}

export default function App() {
  return (
    <MotionConfig reducedMotion="user">
      <QueryClientProvider client={queryClient}>
        <KawalDealWorkspace />
        <Toaster
          position="bottom-right"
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
