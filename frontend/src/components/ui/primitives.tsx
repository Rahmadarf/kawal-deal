import { useEffect, useId, useState, type ButtonHTMLAttributes, type ReactNode } from "react";
import { animate, motion } from "framer-motion";
import { AlertCircle, RefreshCw } from "lucide-react";
import { cn, formatIDR, formatNumberID } from "@/lib/utils";

type ButtonVariant = "primary" | "secondary" | "danger-outline" | "ghost";
type ButtonSize = "md" | "sm";

interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: ButtonSize;
}

export function Button({
  variant = "secondary",
  size = "md",
  className,
  ...props
}: ButtonProps) {
  return (
    <button
      {...props}
      className={cn(
        "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-[background-color,border-color,color,transform,box-shadow] duration-150 active:scale-[0.98] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-50 disabled:active:scale-100",
        size === "md" && "min-h-[40px] px-4 text-sm",
        size === "sm" && "min-h-[32px] px-3 text-[13px]",
        variant === "primary" &&
          "bg-[#1D4ED8] text-white hover:bg-[#1E40AF] border border-transparent shadow-[0_1px_2px_rgba(29,78,216,0.2)] hover:shadow-[0_4px_12px_rgba(29,78,216,0.22)]",
        variant === "secondary" &&
          "bg-white text-[#1C1917] border border-[#DAD5CF] hover:bg-[#F5F3F0]",
        variant === "danger-outline" &&
          "bg-white text-[#B91C1C] border border-[#DAD5CF] hover:bg-[#FEF2F2] hover:border-[#F6CFCF]",
        variant === "ghost" &&
          "bg-transparent text-[#6B645E] hover:bg-[#F5F3F0] hover:text-[#1C1917]",
        className
      )}
    />
  );
}

export type ChipTone = "success" | "warning" | "danger" | "primary" | "neutral";

export function StatusChip({
  children,
  tone = "neutral",
  className,
}: {
  children: ReactNode;
  tone?: ChipTone;
  bordered?: boolean;
  className?: string;
}) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 text-xs font-semibold whitespace-nowrap",
        tone === "success" && "text-[#047857]",
        tone === "warning" && "text-[#B45309]",
        tone === "danger" && "text-[#B91C1C]",
        tone === "primary" && "text-[#1D4ED8]",
        tone === "neutral" && "text-[#6B645E]",
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          "h-1.5 w-1.5 shrink-0 rounded-xs",
          tone === "success" && "bg-[#047857]",
          tone === "warning" && "bg-[#B45309]",
          tone === "danger" && "bg-[#B91C1C]",
          tone === "primary" && "bg-[#1D4ED8]",
          tone === "neutral" && "bg-[#9CA3AF]"
        )}
      />
      {children}
    </span>
  );
}

export interface TabOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function SegmentedTabs<T extends string>({
  options,
  value,
  onChange,
  className,
}: {
  options: TabOption<T>[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}) {
  const layoutGroupId = useId();

  return (
    <div
      role="tablist"
      className={cn(
        "inline-flex flex-wrap items-center gap-1 rounded-lg bg-[#F5F3F0] p-1",
        className
      )}
    >
      {options.map((opt) => {
        const active = opt.value === value;
        return (
          <button
            key={opt.value}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onChange(opt.value)}
            className={cn(
              "relative inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 py-1 text-[13px] transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
              active
                ? "font-semibold text-[#1D4ED8]"
                : "font-medium text-[#6B645E] hover:text-[#1C1917]"
            )}
          >
            {active && (
              <motion.span
                layoutId={`seg-tab-${layoutGroupId}`}
                transition={{ type: "spring", stiffness: 480, damping: 36 }}
                className="absolute inset-0 rounded-md bg-white shadow-[0_1px_2px_rgba(28,25,23,0.07)]"
              />
            )}
            <span className="relative z-10">{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={cn(
                  "relative z-10 text-xs tabular-nums",
                  active ? "text-[#1D4ED8]" : "text-[#6B645E]"
                )}
              >
                {opt.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

export function CurrencyInput({
  value,
  onChange,
  placeholder = "0",
  ariaLabel,
  align = "right",
  className,
}: {
  value: number;
  onChange: (nextValue: number) => void;
  placeholder?: string;
  ariaLabel?: string;
  align?: "left" | "right";
  className?: string;
}) {
  const formatted = value > 0 ? formatNumberID(value) : "";

  const handleChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const digitsOnly = e.target.value.replace(/[^\d]/g, "");
    const next = digitsOnly ? parseInt(digitsOnly, 10) : 0;
    onChange(next);
  };

  return (
    <div
      className={cn(
        "flex items-center rounded-lg border border-[#DAD5CF] bg-white px-2.5 transition-[border-color,box-shadow] duration-150 focus-within:border-[#2563EB] focus-within:ring-2 focus-within:ring-[#EFF6FF]",
        className
      )}
    >
      <span className="select-none text-xs font-medium text-[#6B645E]">Rp</span>
      <input
        type="text"
        inputMode="numeric"
        value={formatted}
        onChange={handleChange}
        placeholder={placeholder}
        aria-label={ariaLabel}
        className={cn(
          "h-full w-full bg-transparent pl-1.5 text-sm font-semibold text-[#1C1917] tabular-nums placeholder:font-normal placeholder:text-[#9CA3AF] focus:outline-none",
          align === "right" ? "text-right" : "text-left"
        )}
      />
    </div>
  );
}

export function AnimatedIDR({
  value,
  className,
}: {
  value: number;
  className?: string;
}) {
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    const controls = animate(display, value, {
      duration: 0.45,
      ease: [0.22, 1, 0.36, 1],
      onUpdate: (latest) => setDisplay(Math.round(latest)),
    });
    return () => controls.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [value]);

  return <span className={cn("tabular-nums", className)}>{formatIDR(display)}</span>;
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description?: string;
  action?: ReactNode;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 6 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.25, ease: [0.22, 1, 0.36, 1] }}
      className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DAD5CF] bg-white px-6 py-10 text-center"
    >
      <p className="font-display text-sm font-semibold text-[#1C1917]">
        {title}
      </p>
      {description && (
        <p className="mt-1 max-w-md text-[13px] text-[#6B645E]">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </motion.div>
  );
}

export function TableSkeleton({
  rows = 4,
  cols = 5,
}: {
  rows?: number;
  cols?: number;
}) {
  return (
    <div
      aria-busy="true"
      aria-label="Memuat data"
      className="overflow-hidden rounded-xl border border-[#ECE8E4] bg-white"
    >
      <div className="border-b border-[#ECE8E4] bg-[#F5F3F0] px-4 py-3">
        <div className="grid gap-4" style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}>
          {Array.from({ length: cols }).map((_, idx) => (
            <div key={idx} className="kd-shimmer-surface h-3 w-20 rounded" />
          ))}
        </div>
      </div>
      <div className="divide-y divide-[#ECE8E4]">
        {Array.from({ length: rows }).map((_, rIdx) => (
          <div
            key={rIdx}
            className="grid items-center gap-4 px-4 py-3.5"
            style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
          >
            {Array.from({ length: cols }).map((_, cIdx) => (
              <div
                key={cIdx}
                className={cn(
                  "kd-shimmer-surface h-3.5 rounded",
                  cIdx === 0 ? "w-28" : cIdx === cols - 1 ? "ml-auto w-16" : "w-3/4"
                )}
              />
            ))}
          </div>
        ))}
      </div>
    </div>
  );
}

export function CardSkeleton({ count = 2 }: { count?: number }) {
  return (
    <div aria-busy="true" aria-label="Memuat data" className="grid gap-4 xl:grid-cols-2">
      {Array.from({ length: count }).map((_, idx) => (
        <div
          key={idx}
          className="space-y-3 rounded-xl border border-[#ECE8E4] bg-white p-5"
        >
          <div className="flex items-center justify-between gap-3">
            <div className="kd-shimmer-surface h-4 w-44 rounded" />
            <div className="kd-shimmer-surface h-3.5 w-16 rounded" />
          </div>
          <div className="kd-shimmer-surface h-3 w-56 rounded" />
          <div className="grid grid-cols-3 gap-2 pt-2">
            <div className="kd-shimmer-surface h-12 rounded-lg" />
            <div className="kd-shimmer-surface h-12 rounded-lg" />
            <div className="kd-shimmer-surface h-12 rounded-lg" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function ErrorState({
  title = "Gagal memuat data",
  description = "Periksa koneksi internet atau pastikan server backend sedang aktif.",
  onRetry,
  isRetrying = false,
}: {
  title?: string;
  description?: string;
  onRetry?: () => void;
  isRetrying?: boolean;
}) {
  return (
    <div
      role="alert"
      className="flex flex-col items-center justify-center rounded-xl border border-[#F6CFCF] bg-[#FEF2F2]/60 px-6 py-8 text-center"
    >
      <AlertCircle className="h-6 w-6 text-[#B91C1C]" />
      <p className="font-display mt-2.5 text-sm font-semibold text-[#1C1917]">
        {title}
      </p>
      <p className="mt-1 max-w-md text-[13px] text-[#6B645E]">{description}</p>
      {onRetry && (
        <div className="mt-4">
          <Button
            size="sm"
            variant="secondary"
            disabled={isRetrying}
            onClick={onRetry}
          >
            <RefreshCw className={cn("h-3.5 w-3.5", isRetrying && "animate-spin")} />
            {isRetrying ? "Memuat ulang..." : "Coba lagi"}
          </Button>
        </div>
      )}
    </div>
  );
}
