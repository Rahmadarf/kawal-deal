import { motion } from "framer-motion";
import {
  ArrowLeft,
  Compass,
  Home,
  KeyRound,
  RefreshCw,
  ServerCrash,
  ShieldAlert,
  WifiOff,
  type LucideIcon,
} from "lucide-react";
import { Button } from "@/components/ui/primitives";

export type AppErrorCode = 401 | 403 | 404 | 500 | 503;

interface ErrorSpec {
  code: AppErrorCode;
  label: string;
  title: string;
  description: string;
  hint: string;
  accentBg: string;
  accentText: string;
  accentBorder: string;
  icon: LucideIcon;
  primaryLabel: string;
}

const ERROR_SPECS: Record<AppErrorCode, ErrorSpec> = {
  401: {
    code: 401,
    label: "Unauthorized",
    title: "Sesi kamu telah berakhir",
    description:
      "Token autentikasi tidak lagi berlaku atau kamu belum masuk ke akun KawalDeal.",
    hint: "Masuk kembali untuk melanjutkan pekerjaan di Command Center, proyek, dan invoice kamu.",
    accentBg: "bg-[#FFFBEB]",
    accentText: "text-[#B45309]",
    accentBorder: "border-[#F3DFAE]",
    icon: KeyRound,
    primaryLabel: "Masuk Kembali",
  },
  403: {
    code: 403,
    label: "Forbidden",
    title: "Kamu tidak memiliki izin akses",
    description:
      "Halaman atau data yang diminta dibatasi hanya untuk pemilik akun yang berwenang.",
    hint: "Pastikan kamu masuk menggunakan akun yang benar atau kembali ke beranda workspace.",
    accentBg: "bg-[#FEF2F2]",
    accentText: "text-[#B91C1C]",
    accentBorder: "border-[#F6CFCF]",
    icon: ShieldAlert,
    primaryLabel: "Kembali ke Beranda",
  },
  404: {
    code: 404,
    label: "Not Found",
    title: "Halaman tidak ditemukan",
    description:
      "Alamat yang kamu buka tidak tersedia, sudah dipindahkan, atau terdapat kesalahan penulisan URL.",
    hint: "Kembali ke halaman utama KawalDeal untuk mengakses Command Center dan menu lainnya.",
    accentBg: "bg-[#EFF6FF]",
    accentText: "text-[#1D4ED8]",
    accentBorder: "border-[#BFDBFE]",
    icon: Compass,
    primaryLabel: "Kembali ke Beranda",
  },
  500: {
    code: 500,
    label: "Internal Server Error",
    title: "Terjadi gangguan pada aplikasi",
    description:
      "Sistem mengalami kendala tak terduga saat memproses permintaan atau merender tampilan.",
    hint: "Muat ulang halaman ini. Jika kendala terus muncul, coba kembali beberapa saat lagi.",
    accentBg: "bg-[#FEF2F2]",
    accentText: "text-[#B91C1C]",
    accentBorder: "border-[#F6CFCF]",
    icon: ServerCrash,
    primaryLabel: "Muat Ulang Halaman",
  },
  503: {
    code: 503,
    label: "Service Unavailable",
    title: "Layanan sementara tidak tersedia",
    description:
      "Server backend KawalDeal sedang tidak dapat dijangkau atau dalam pemeliharaan singkat.",
    hint: "Periksa koneksi internet atau pastikan server backend sedang aktif, lalu coba lagi.",
    accentBg: "bg-[#FFFBEB]",
    accentText: "text-[#B45309]",
    accentBorder: "border-[#F3DFAE]",
    icon: WifiOff,
    primaryLabel: "Coba Sambungkan Ulang",
  },
};

export interface ErrorPageProps {
  code: AppErrorCode;
  detail?: string;
  requestedPath?: string;
  onGoHome: () => void;
  onRetry?: () => void;
  onLogin?: () => void;
}

export function ErrorPage({
  code,
  detail,
  requestedPath,
  onGoHome,
  onRetry,
  onLogin,
}: ErrorPageProps) {
  const spec = ERROR_SPECS[code];
  const Icon = spec.icon;

  const handlePrimary = () => {
    if (code === 401 && onLogin) {
      onLogin();
      return;
    }
    if ((code === 500 || code === 503) && onRetry) {
      onRetry();
      return;
    }
    if (code === 500 || code === 503) {
      window.location.reload();
      return;
    }
    onGoHome();
  };

  return (
    <div className="flex min-h-screen flex-col bg-white text-[#1C1917]">
      {/* Minimal Header */}
      <header className="border-b border-[#ECE8E4] bg-white">
        <div className="mx-auto flex h-16 max-w-[960px] items-center justify-between px-4 sm:px-6">
          <button
            type="button"
            onClick={onGoHome}
            className="flex cursor-pointer items-center gap-2.5 text-left"
          >
            <img src="/logo.svg" alt="KawalDeal" className="h-8 w-8" />
            <span className="font-display text-base font-bold tracking-tight text-[#1C1917]">
              KawalDeal
            </span>
          </button>

          <span className="font-mono-code text-xs font-medium text-[#6B645E]">
            HTTP {spec.code} • {spec.label}
          </span>
        </div>
      </header>

      {/* Main Centered Error Card */}
      <main className="mx-auto flex w-full max-w-[600px] flex-1 flex-col items-center justify-center px-4 py-12 sm:px-6">
        <motion.section
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.28, ease: [0.22, 1, 0.36, 1] }}
          className="w-full rounded-2xl border border-[#ECE8E4] bg-white p-6 sm:p-8"
        >
          <div className="flex items-center justify-between gap-4">
            <div
              className={`flex h-12 w-12 items-center justify-center rounded-xl border ${spec.accentBg} ${spec.accentBorder} ${spec.accentText}`}
            >
              <Icon className="h-6 w-6" />
            </div>
            <div className="font-mono-code text-4xl font-bold tracking-tight text-[#1C1917] sm:text-5xl">
              {spec.code}
            </div>
          </div>

          <h1 className="font-display mt-5 text-2xl font-bold tracking-tight text-[#1C1917]">
            {spec.title}
          </h1>
          <p className="mt-2 text-sm leading-relaxed text-[#6B645E]">
            {spec.description}
          </p>

          {(requestedPath || detail) && (
            <div className="mt-4 rounded-lg border border-[#ECE8E4] bg-[#F5F3F0] px-3.5 py-2.5 text-xs text-[#6B645E]">
              {requestedPath && (
                <div className="truncate">
                  Path:{" "}
                  <span className="font-mono-code font-medium text-[#1C1917]">
                    {requestedPath}
                  </span>
                </div>
              )}
              {detail && (
                <div className={requestedPath ? "mt-1 break-words" : "break-words"}>
                  Detail:{" "}
                  <span className="font-mono-code text-[#1C1917]">{detail}</span>
                </div>
              )}
            </div>
          )}

          <p className="mt-4 text-xs text-[#6B645E]">{spec.hint}</p>

          <div className="mt-6 flex flex-wrap items-center gap-2.5 border-t border-[#ECE8E4] pt-5">
            <Button variant="primary" onClick={handlePrimary}>
              {code === 500 || code === 503 ? (
                <RefreshCw className="h-4 w-4" />
              ) : code === 401 ? (
                <KeyRound className="h-4 w-4" />
              ) : (
                <Home className="h-4 w-4" />
              )}
              {spec.primaryLabel}
            </Button>

            {code !== 404 && (
              <Button variant="secondary" onClick={onGoHome}>
                <Home className="h-4 w-4" />
                Ke Halaman Utama
              </Button>
            )}

            {code === 404 && window.history.length > 1 && (
              <Button
                variant="secondary"
                onClick={() => window.history.back()}
              >
                <ArrowLeft className="h-4 w-4" />
                Halaman Sebelumnya
              </Button>
            )}
          </div>
        </motion.section>
      </main>
    </div>
  );
}

export function Error401Page(props: Omit<ErrorPageProps, "code">) {
  return <ErrorPage code={401} {...props} />;
}

export function Error403Page(props: Omit<ErrorPageProps, "code">) {
  return <ErrorPage code={403} {...props} />;
}

export function Error404Page(props: Omit<ErrorPageProps, "code">) {
  return <ErrorPage code={404} {...props} />;
}

export function Error500Page(props: Omit<ErrorPageProps, "code">) {
  return <ErrorPage code={500} {...props} />;
}

export function Error503Page(props: Omit<ErrorPageProps, "code">) {
  return <ErrorPage code={503} {...props} />;
}
