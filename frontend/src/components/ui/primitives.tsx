import type { ButtonHTMLAttributes, ReactNode } from "react";
import { cn } from "@/lib/utils";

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
        "inline-flex items-center justify-center gap-2 rounded-lg font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB] disabled:opacity-50",
        size === "md" && "min-h-[40px] px-4 text-sm",
        size === "sm" && "min-h-[32px] px-3 text-[13px]",
        variant === "primary" &&
          "bg-[#1D4ED8] text-white hover:bg-[#1E40AF] border border-transparent",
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
  bordered = false,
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
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-0.5 text-xs font-semibold whitespace-nowrap",
        tone === "success" && "bg-[#ECFDF5] text-[#047857]",
        tone === "success" && bordered && "border border-[#BFE8D6]",
        tone === "warning" && "bg-[#FFFBEB] text-[#B45309]",
        tone === "warning" && bordered && "border border-[#F3DFAE]",
        tone === "danger" && "bg-[#FEF2F2] text-[#B91C1C]",
        tone === "danger" && bordered && "border border-[#F6CFCF]",
        tone === "primary" && "bg-[#EFF6FF] text-[#1D4ED8]",
        tone === "primary" && bordered && "border border-[#BFDBFE]",
        tone === "neutral" && "bg-[#F5F3F0] text-[#6B645E]",
        tone === "neutral" && bordered && "border border-[#ECE8E4]",
        className
      )}
    >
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
              "inline-flex min-h-[32px] items-center gap-1.5 rounded-md px-3 py-1 text-[13px] font-medium transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#2563EB]",
              active
                ? "bg-white font-semibold text-[#1D4ED8] shadow-[0_1px_2px_rgba(28,25,23,0.06)]"
                : "text-[#6B645E] hover:text-[#1C1917]"
            )}
          >
            <span>{opt.label}</span>
            {opt.count !== undefined && (
              <span
                className={cn(
                  "text-xs tabular-nums",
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
    <div className="flex flex-col items-center justify-center rounded-xl border border-dashed border-[#DAD5CF] bg-white px-6 py-10 text-center">
      <p className="text-sm font-semibold text-[#1C1917]">{title}</p>
      {description && (
        <p className="mt-1 max-w-md text-[13px] text-[#6B645E]">
          {description}
        </p>
      )}
      {action && <div className="mt-4">{action}</div>}
    </div>
  );
}
