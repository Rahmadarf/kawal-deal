import { useEffect, useRef, useState } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { AnimatePresence, motion } from "framer-motion";
import { toast } from "sonner";
import {
  BellRing,
  Bot,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  ExternalLink,
  Link2,
  Loader2,
  RefreshCw,
  Send,
  ShieldCheck,
  Unlink,
} from "lucide-react";
import { api, type TelegramPairCodeResponse } from "@/lib/api";
import { formatDateTimeWIB } from "@/lib/utils";
import {
  Button,
  CardSkeleton,
  ErrorState,
  StatusChip,
} from "@/components/ui/primitives";

function getRemainingSeconds(expiresAt?: string | null): number {
  if (!expiresAt) return 0;
  const diff = Math.floor((new Date(expiresAt).getTime() - Date.now()) / 1000);
  return Math.max(0, diff);
}

function formatCountdown(seconds: number): string {
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return `${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
}

export function TelegramIntegrationPage() {
  const queryClient = useQueryClient();
  const [localPairCode, setLocalPairCode] =
    useState<TelegramPairCodeResponse | null>(null);
  const [remainingSec, setRemainingSec] = useState(0);
  const [copiedCmd, setCopiedCmd] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);
  const prevConnectedRef = useRef<boolean | null>(null);

  const isWaitingForPair = Boolean(localPairCode && remainingSec > 0);

  const {
    data: status,
    isLoading,
    isError,
    isFetching,
    refetch,
  } = useQuery({
    queryKey: ["telegram-integration"],
    queryFn: api.getTelegramIntegration,
    // Auto-poll every 3 seconds while waiting for user to click Start in Telegram
    refetchInterval: (query) => {
      const d = query.state.data;
      if (d?.connected) return 15000;
      if (isWaitingForPair || d?.active_code) return 3000;
      return 15000;
    },
  });

  // Sync server-returned active_code if user reloaded mid-pairing
  useEffect(() => {
    if (status?.connected) {
      setLocalPairCode(null);
      setRemainingSec(0);
      if (prevConnectedRef.current === false) {
        toast.success("Telegram berhasil terhubung!", {
          description: status.connection?.username
            ? `Terhubung dengan @${status.connection.username}.`
            : "Akun Telegram kamu kini aktif menerima notifikasi & approval.",
        });
      }
    } else if (status?.active_code && !localPairCode) {
      const secs = getRemainingSeconds(status.active_code.expires_at);
      if (secs > 0) {
        setLocalPairCode({
          code: status.active_code.code,
          deep_link: status.active_code.deep_link,
          expires_at: status.active_code.expires_at,
          bot_username:
            status.active_code.bot_username || status.bot_username || "",
        });
        setRemainingSec(secs);
      }
    }
    if (status !== undefined) {
      prevConnectedRef.current = status.connected;
    }
  }, [status, localPairCode]);

  // 1-second countdown ticker for active pair code
  useEffect(() => {
    if (!localPairCode?.expires_at) {
      setRemainingSec(0);
      return;
    }
    const tick = () => {
      const secs = getRemainingSeconds(localPairCode.expires_at);
      setRemainingSec(secs);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [localPairCode]);

  const generateCodeMutation = useMutation({
    mutationFn: api.createTelegramPairCode,
    onSuccess: (res) => {
      setLocalPairCode(res);
      setRemainingSec(getRemainingSeconds(res.expires_at) || 600);
      toast.info("Kode pairing Telegram siap (berlaku 10 menit)", {
        description:
          "Klik Buka Bot Telegram lalu tekan Start untuk menghubungkan otomatis.",
      });
    },
    onError: (err) => {
      toast.error("Gagal membuat kode pairing", {
        description:
          err instanceof Error ? err.message : "Coba beberapa saat lagi.",
      });
    },
  });

  const testMutation = useMutation({
    mutationFn: api.testTelegramIntegration,
    onSuccess: () => {
      toast.success("Pesan tes terkirim ke Telegram!", {
        description: "Cek aplikasi Telegram kamu untuk memastikan pesan masuk.",
      });
    },
    onError: (err) => {
      toast.error("Gagal mengirim pesan tes", {
        description:
          err instanceof Error ? err.message : "Periksa koneksi bot Telegram.",
      });
    },
  });

  const disconnectMutation = useMutation({
    mutationFn: api.disconnectTelegramIntegration,
    onSuccess: () => {
      setConfirmDisconnect(false);
      setLocalPairCode(null);
      queryClient.invalidateQueries({ queryKey: ["telegram-integration"] });
      toast.info("Koneksi Telegram diputuskan");
    },
    onError: (err) => {
      toast.error("Gagal memutuskan koneksi", {
        description: err instanceof Error ? err.message : undefined,
      });
    },
  });

  const handleCopyCommand = async (code: string) => {
    const cmd = `/pair ${code}`;
    try {
      await navigator.clipboard.writeText(cmd);
      setCopiedCmd(true);
      toast.success("Perintah pairing tersalin", {
        description: `Tempel "${cmd}" di chat bot Telegram.`,
      });
      window.setTimeout(() => setCopiedCmd(false), 2000);
    } catch {
      toast.error("Tidak dapat menyalin otomatis. Silakan salin manual.");
    }
  };

  const handleDisconnectClick = () => {
    if (confirmDisconnect) {
      disconnectMutation.mutate();
      return;
    }
    setConfirmDisconnect(true);
    window.setTimeout(() => setConfirmDisconnect(false), 3500);
  };

  const activePair = localPairCode;
  const isExpired = Boolean(activePair && remainingSec === 0);

  return (
    <div className="space-y-4">
      {/* Page Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-[26px] font-semibold leading-tight tracking-[-0.01em] text-[#1C1917]">
            Integrasi Telegram
          </h1>
          <p className="mt-0.5 text-[13px] text-[#6B645E]">
            Hubungkan akun Telegram untuk menerima notifikasi pembayaran &amp;
            menyetujui Approval Gate langsung dari HP.
          </p>
        </div>

        {status && (
          <StatusChip tone={status.connected ? "success" : "neutral"}>
            {status.connected ? "Terhubung" : "Belum terhubung"}
          </StatusChip>
        )}
      </div>

      {isLoading ? (
        <CardSkeleton count={2} />
      ) : isError ? (
        <ErrorState
          title="Gagal memuat status integrasi Telegram"
          onRetry={() => refetch()}
          isRetrying={isFetching}
        />
      ) : !status?.bot_configured ? (
        <div className="rounded-xl border border-[#F3DFAE] bg-[#FFFBEB] p-5 text-[13.5px] text-[#B45309]">
          <strong className="font-semibold">
            Bot Telegram belum dikonfigurasi di server.
          </strong>{" "}
          Pastikan <span className="font-mono-code">TELEGRAM_BOT_TOKEN</span>{" "}
          sudah diisi pada <span className="font-mono-code">backend/.env</span>{" "}
          agar fitur pairing dinamis dapat digunakan.
        </div>
      ) : (
        <div className="grid gap-4 lg:grid-cols-12">
          {/* Main Connection Card */}
          <div className="lg:col-span-7">
            <AnimatePresence mode="wait">
              {status.connected && status.connection ? (
                <motion.section
                  key="connected"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl border border-[#BFE8D6] bg-white p-6"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#ECFDF5] text-[#047857]">
                        <CheckCircle2 className="h-5 w-5" />
                      </div>
                      <div>
                        <h2 className="font-display text-base font-bold text-[#1C1917]">
                          Akun Telegram Terhubung
                        </h2>
                        <p className="mt-0.5 text-[13px] text-[#6B645E]">
                          Bot{" "}
                          <span className="font-mono-code font-medium text-[#1C1917]">
                            @{status.bot_username || "KawalDealBot"}
                          </span>{" "}
                          aktif mengirim notifikasi &amp; tombol Approval Gate
                          ke akun ini.
                        </p>
                      </div>
                    </div>
                  </div>

                  {/* Connected Account Metadata */}
                  <dl className="mt-5 grid gap-3 rounded-xl border border-[#ECE8E4] bg-[#F5F3F0]/60 p-4 text-[13px] sm:grid-cols-3">
                    <div>
                      <dt className="text-xs font-medium text-[#6B645E]">
                        Nama / Username
                      </dt>
                      <dd className="mt-0.5 font-semibold text-[#1C1917]">
                        {status.connection.first_name || "Pengguna Telegram"}
                      </dd>
                      {status.connection.username && (
                        <div className="font-mono-code text-xs text-[#1D4ED8]">
                          @{status.connection.username}
                        </div>
                      )}
                    </div>

                    <div>
                      <dt className="text-xs font-medium text-[#6B645E]">
                        Chat ID
                      </dt>
                      <dd className="font-mono-code mt-0.5 font-medium text-[#1C1917] tabular-nums">
                        {status.connection.chat_id}
                      </dd>
                    </div>

                    <div>
                      <dt className="text-xs font-medium text-[#6B645E]">
                        Terhubung sejak
                      </dt>
                      <dd className="mt-0.5 font-medium text-[#1C1917] tabular-nums">
                        {formatDateTimeWIB(status.connection.connected_at)}
                      </dd>
                    </div>
                  </dl>

                  {/* Actions */}
                  <div className="mt-5 flex flex-wrap items-center gap-2.5 border-t border-[#ECE8E4] pt-4">
                    <Button
                      variant="primary"
                      disabled={testMutation.isPending}
                      onClick={() => testMutation.mutate()}
                    >
                      <Send className="h-4 w-4" />
                      {testMutation.isPending
                        ? "Mengirim..."
                        : "Kirim Pesan Tes"}
                    </Button>

                    <Button
                      variant="danger-outline"
                      disabled={disconnectMutation.isPending}
                      onClick={handleDisconnectClick}
                    >
                      <Unlink className="h-4 w-4" />
                      {disconnectMutation.isPending
                        ? "Memutuskan..."
                        : confirmDisconnect
                        ? "Klik lagi untuk putuskan"
                        : "Putuskan Koneksi"}
                    </Button>
                  </div>
                </motion.section>
              ) : (
                <motion.section
                  key="disconnected"
                  initial={{ opacity: 0, y: 6 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -6 }}
                  transition={{ duration: 0.2 }}
                  className="rounded-xl border border-[#ECE8E4] bg-white p-6"
                >
                  <div className="flex items-start gap-3">
                    <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#EFF6FF] text-[#1D4ED8]">
                      <Bot className="h-5 w-5" />
                    </div>
                    <div>
                      <h2 className="font-display text-base font-bold text-[#1C1917]">
                        Hubungkan Bot Telegram Freelancer
                      </h2>
                      <p className="mt-0.5 text-[13px] leading-relaxed text-[#6B645E]">
                        Satu klik untuk menyambungkan akun Telegram pribadimu ke{" "}
                        <span className="font-mono-code font-medium text-[#1C1917]">
                          @{status.bot_username || "KawalDealBot"}
                        </span>{" "}
                        menggunakan kode pairing sekali pakai (berlaku 10
                        menit).
                      </p>
                    </div>
                  </div>

                  {!activePair ? (
                    <div className="mt-5 border-t border-[#ECE8E4] pt-4">
                      <Button
                        variant="primary"
                        disabled={generateCodeMutation.isPending}
                        onClick={() => generateCodeMutation.mutate()}
                      >
                        <Link2 className="h-4 w-4" />
                        {generateCodeMutation.isPending
                          ? "Membuat kode..."
                          : "Hubungkan Telegram"}
                      </Button>
                    </div>
                  ) : (
                    <div className="mt-5 space-y-4 border-t border-[#ECE8E4] pt-4">
                      {/* Countdown & Live Polling Banner */}
                      <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-[#BFDBFE] bg-[#EFF6FF]/70 px-3.5 py-2.5 text-xs">
                        <span className="inline-flex items-center gap-2 font-semibold text-[#1D4ED8]">
                          {isExpired ? (
                            "Kode pairing sudah kedaluwarsa"
                          ) : (
                            <>
                              <Loader2 className="h-3.5 w-3.5 animate-spin" />
                              Menunggu kamu menekan Start di Telegram...
                            </>
                          )}
                        </span>
                        <span className="font-mono-code inline-flex items-center gap-1 font-semibold text-[#1E40AF] tabular-nums">
                          <Clock className="h-3.5 w-3.5" />
                          {formatCountdown(remainingSec)}
                        </span>
                      </div>

                      {/* 1-Click Deep Link CTA */}
                      <div className="flex flex-wrap items-center gap-2.5">
                        <a
                          href={activePair.deep_link}
                          target="_blank"
                          rel="noreferrer"
                          className="inline-flex min-h-[42px] items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#1E40AF]"
                        >
                          Buka Bot Telegram
                          <ExternalLink className="h-4 w-4" />
                        </a>

                        <Button
                          variant="secondary"
                          disabled={generateCodeMutation.isPending}
                          onClick={() => generateCodeMutation.mutate()}
                        >
                          <RefreshCw className="h-3.5 w-3.5" />
                          Buat kode baru
                        </Button>
                      </div>

                      {/* Manual Copy Command Box */}
                      <div>
                        <div className="mb-1.5 text-xs font-medium text-[#6B645E]">
                          Atau kirim perintah manual ini ke bot{" "}
                          <span className="font-mono-code text-[#1C1917]">
                            @{activePair.bot_username || status.bot_username}
                          </span>
                          :
                        </div>
                        <div className="flex items-center justify-between gap-2 rounded-lg border border-[#DAD5CF] bg-[#F5F3F0] px-3.5 py-2.5">
                          <code className="font-mono-code text-sm font-semibold text-[#1C1917]">
                            /pair {activePair.code}
                          </code>
                          <button
                            type="button"
                            onClick={() => handleCopyCommand(activePair.code)}
                            className="inline-flex items-center gap-1.5 rounded-md border border-[#DAD5CF] bg-white px-2.5 py-1 text-xs font-semibold text-[#1C1917] transition-colors hover:bg-[#EFF6FF] hover:text-[#1D4ED8]"
                          >
                            {copiedCmd ? (
                              <>
                                <Check className="h-3.5 w-3.5 text-[#047857]" />
                                <span className="text-[#047857]">Tersalin</span>
                              </>
                            ) : (
                              <>
                                <Copy className="h-3.5 w-3.5" />
                                Salin
                              </>
                            )}
                          </button>
                        </div>
                      </div>
                    </div>
                  )}
                </motion.section>
              )}
            </AnimatePresence>
          </div>

          {/* Right Info Rail: What Telegram Bot Can Do */}
          <aside className="space-y-3 rounded-xl border border-[#ECE8E4] bg-white p-5 lg:col-span-5">
            <h2 className="font-display text-sm font-bold text-[#1C1917]">
              Yang bisa dilakukan lewat Bot Telegram
            </h2>
            <ul className="space-y-3 text-[13px] text-[#6B645E]">
              <li className="flex items-start gap-2.5">
                <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#1D4ED8]" />
                <span>
                  <strong className="text-[#1C1917]">
                    Approval Gate dari HP:
                  </strong>{" "}
                  Setujui atau tolak pengiriman quotation, invoice, dan
                  follow-up langsung lewat tombol inline.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <BellRing className="mt-0.5 h-4 w-4 shrink-0 text-[#047857]" />
                <span>
                  <strong className="text-[#1C1917]">
                    Notifikasi Lunas Real-Time:
                  </strong>{" "}
                  Terima kabar seketika saat klien menyelesaikan pembayaran via
                  Midtrans.
                </span>
              </li>
              <li className="flex items-start gap-2.5">
                <Bot className="mt-0.5 h-4 w-4 shrink-0 text-[#B45309]" />
                <span>
                  <strong className="text-[#1C1917]">
                    Perintah Cepat Chat:
                  </strong>{" "}
                  Ketik <span className="font-mono-code text-[#1C1917]">/summary</span>{" "}
                  untuk cek arus kas atau{" "}
                  <span className="font-mono-code text-[#1C1917]">/overdue</span>{" "}
                  untuk cek tagihan terlambat.
                </span>
              </li>
            </ul>
          </aside>
        </div>
      )}
    </div>
  );
}
