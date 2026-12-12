"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { NA } from "@/shared/constants";
import { Icon } from "./icons";

type Variant = "primary" | "ghost" | "outline" | "danger" | "soft";
const VARIANTS: Record<Variant, string> = {
  primary: "bg-accent text-on-accent hover:bg-accent-2 font-semibold",
  ghost: "text-ink hover:bg-panel-2",
  outline: "border border-line bg-panel text-ink hover:bg-panel-2",
  soft: "bg-panel-2 text-ink hover:bg-panel-3 font-medium",
  danger: "border border-bad/40 text-bad hover:bg-bad-container/40",
};

export function Button({
  variant = "outline",
  size = "md",
  loading,
  className = "",
  children,
  ...rest
}: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: Variant; size?: "sm" | "md"; loading?: boolean }) {
  const sz = size === "sm" ? "h-8 px-3 text-xs" : "h-10 px-4 text-sm";
  return (
    <button
      {...rest}
      disabled={rest.disabled || loading}
      className={`inline-flex items-center justify-center gap-1.5 rounded-lg transition-colors duration-100 disabled:opacity-50 ${sz} ${VARIANTS[variant]} ${className}`}
    >
      {loading && <Spinner />}
      {children}
    </button>
  );
}

export function Spinner({ className = "" }: { className?: string }) {
  return <span className={`inline-block h-4 w-4 animate-spin rounded-full border-2 border-current border-t-transparent ${className}`} />;
}

export function Card({ title, actions, children, className = "", flush = false }: { title?: ReactNode; actions?: ReactNode; children: ReactNode; className?: string; flush?: boolean }) {
  return (
    <section className={`rounded-xl border border-line bg-panel ${className}`}>
      {(title || actions) && (
        <header className="flex items-center justify-between gap-2 px-4 pt-3.5 pb-2">
          <h2 className="text-[15px] font-semibold">{title}</h2>
          <div className="flex items-center gap-2">{actions}</div>
        </header>
      )}
      <div className={flush ? "" : title || actions ? "px-4 pb-4" : "p-4"}>{children}</div>
    </section>
  );
}

export type Tone = "mute" | "good" | "bad" | "warn" | "accent" | "star";
const BADGE_SOFT: Record<Tone, string> = {
  mute: "bg-panel-2 text-mute",
  good: "bg-good-container text-good",
  bad: "bg-bad-container text-[#ffdad7]",
  warn: "bg-warn-container text-warn",
  accent: "bg-accent/20 text-primary",
  star: "bg-star-container text-star",
};

export function Badge({ children, tone = "mute", className = "" }: { children: ReactNode; tone?: Tone; className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded px-1.5 py-0.5 text-[11px] font-semibold ${BADGE_SOFT[tone]} ${className}`}>{children}</span>;
}

/** Chip lọc dạng viên thuốc. */
export function Chip({ active, onClick, children, className = "" }: { active?: boolean; onClick?: () => void; children: ReactNode; className?: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex h-7 shrink-0 items-center gap-1 rounded-full px-3 text-xs transition-colors duration-100 ${
        active ? "bg-accent font-semibold text-on-accent" : "border border-line bg-panel text-mute hover:bg-panel-2 hover:text-ink"
      } ${className}`}
    >
      {children}
    </button>
  );
}

/** Chữ viết tắt tên đội trong vòng tròn (thay cho logo). */
export function initials(name: string): string {
  const words = name
    .replace(/\b(FC|CF|SC|AC|AFC|CD|FK|SK|United|City|Club)\b/gi, " ")
    .split(/[\s\-.]+/)
    .filter(Boolean);
  const src = words.length ? words : [name];
  const s = src.length >= 2 ? src[0][0] + src[src.length - 1][0] : src[0].slice(0, 2);
  return s.toUpperCase();
}

export function Monogram({ name, size = "sm", className = "" }: { name: string; size?: "sm" | "md" | "lg"; className?: string }) {
  const sz = { sm: "h-[18px] w-[18px] text-[8px]", md: "h-6 w-6 text-[10px]", lg: "h-14 w-14 text-base" }[size];
  return (
    <span className={`inline-flex shrink-0 items-center justify-center rounded-full bg-panel-3 font-bold text-ink ${sz} ${className}`}>
      {initials(name)}
    </span>
  );
}

/** Nút sao theo dõi. */
export function StarToggle({ on, onClick, title, size = 18 }: { on: boolean; onClick: () => void; title?: string; size?: number }) {
  return (
    <button
      type="button"
      onClick={(e) => {
        e.stopPropagation();
        onClick();
      }}
      title={title ?? (on ? "Bỏ theo dõi" : "Theo dõi")}
      aria-pressed={on}
      className={`inline-flex items-center justify-center transition-colors duration-100 ${on ? "text-accent" : "text-outline hover:text-ink"}`}
    >
      <Icon name="star" size={size} filled={on} />
    </button>
  );
}

/** Ô số liệu tổng quan (KPI). */
export function StatCard({ label, value, sub, extra, icon, tone }: { label: ReactNode; value: ReactNode; sub?: ReactNode; extra?: ReactNode; icon?: ReactNode; tone?: "good" | "bad" | "star" }) {
  const color = tone === "good" ? "text-good" : tone === "bad" ? "text-bad" : tone === "star" ? "text-star" : "text-ink";
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-start justify-between gap-2">
        <span className="text-xs text-mute">{label}</span>
        {extra}
      </div>
      <div className="mt-1 flex items-end justify-between gap-2">
        <div className="min-w-0">
          <span className={`tabular text-[26px] leading-8 font-bold ${color}`}>{value}</span>
          {sub && <span className="ml-1.5 text-xs text-mute tabular-nums">{sub}</span>}
        </div>
        {icon && <span className="text-mute">{icon}</span>}
      </div>
    </div>
  );
}

/** Phần không có dữ liệu: ghi "KHÔNG CÓ" và lý do. */
export function Missing({ reason }: { reason?: string | null }) {
  return (
    <div className="rounded-lg border border-dashed border-line px-3 py-4 text-center">
      <div className="text-sm font-semibold tracking-wide text-mute">{NA}</div>
      {reason && <div className="mt-1 text-xs text-mute">{reason}</div>}
    </div>
  );
}

export function ErrorBox({ message }: { message: string }) {
  return <div className="rounded-lg border border-bad/30 bg-bad-container/30 px-3 py-2 text-sm text-bad">{message}</div>;
}

export function Field({ label, children, hint }: { label: string; children: ReactNode; hint?: string }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs text-mute">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-[11px] text-mute">{hint}</span>}
    </label>
  );
}

export const inputCls =
  "h-10 w-full rounded-lg border border-line bg-panel-mid px-3 text-sm text-ink placeholder:text-mute focus:border-accent focus:outline-none";

export function Toggle({ checked, onChange, label }: { checked: boolean; onChange: (v: boolean) => void; label?: string }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="inline-flex items-center gap-2 text-sm"
    >
      <span className={`relative h-5 w-9 rounded-full transition ${checked ? "bg-accent" : "bg-panel-3"}`}>
        <span className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition ${checked ? "left-4.5" : "left-0.5"}`} />
      </span>
      {label}
    </button>
  );
}

/** Tiêu đề trang. */
export function PageHeader({ title, sub, actions }: { title: ReactNode; sub?: ReactNode; actions?: ReactNode }) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-xl font-bold lg:text-2xl">{title}</h1>
        {sub && <p className="mt-0.5 text-xs text-mute">{sub}</p>}
      </div>
      {actions && <div className="flex flex-wrap items-center gap-1.5">{actions}</div>}
    </div>
  );
}
