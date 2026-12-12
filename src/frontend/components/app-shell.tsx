"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import type { ReactNode } from "react";
import { vnDate } from "@/shared/time";
import { Icon, type IconName } from "./icons";

interface NavItem {
  href: string;
  label: string;
  icon: IconName;
}

const DESKTOP_NAV: NavItem[] = [
  { href: "/", label: "Trận", icon: "ball" },
  { href: "/predictions", label: "Dự đoán", icon: "target" },
  { href: "/following", label: "Theo dõi", icon: "star" },
  { href: "/performance", label: "Hiệu quả", icon: "chart" },
  { href: "/settings", label: "Cài đặt", icon: "gear" },
];

const MOBILE_NAV: NavItem[] = [
  { href: "/", label: "Trận", icon: "ball" },
  { href: "/live", label: "Đang đá", icon: "live" },
  { href: "/predictions", label: "Dự đoán", icon: "target" },
  { href: "/following", label: "Theo dõi", icon: "star" },
  { href: "/performance", label: "Hiệu quả", icon: "chart" },
];

function today(): string {
  const d = vnDate();
  return `${d.slice(8, 10)}/${d.slice(5, 7)}/${d.slice(0, 4)}`;
}

/** Nút sang Cài đặt cho điện thoại (thanh dưới không có mục Cài đặt). */
export function SettingsLink() {
  return (
    <Link href="/settings" aria-label="Cài đặt" className="inline-flex h-9 w-9 items-center justify-center rounded-full text-mute hover:bg-panel-2 hover:text-ink lg:hidden">
      <Icon name="gear" size={20} />
    </Link>
  );
}

export function AppShell({ children }: { children: ReactNode }) {
  const path = usePathname();
  const active = (href: string) => (href === "/" ? path === "/" || path.startsWith("/matches") : path.startsWith(href));
  const detailPage = path.startsWith("/matches/");
  return (
    <div className="min-h-dvh">
      {/* Máy tính: thanh trên */}
      <header className="sticky top-0 z-30 hidden h-12 items-center gap-7 border-b border-line bg-bg/95 px-4 backdrop-blur lg:flex">
        <Link href="/" className="font-head text-lg font-bold text-brand">
          Phân tích trận
        </Link>
        <nav className="flex gap-1">
          {DESKTOP_NAV.map((n) => (
            <Link
              key={n.href}
              href={n.href}
              className={`rounded-lg px-3 py-1.5 text-sm transition-colors duration-100 ${
                active(n.href) ? "bg-panel-2 font-semibold text-ink" : "text-mute hover:text-ink"
              }`}
            >
              {n.label}
            </Link>
          ))}
        </nav>
        <span className="tabular ml-auto text-xs text-mute" suppressHydrationWarning>
          GMT+7 · {today()}
        </span>
      </header>
      <main className={detailPage ? "lg:pb-0" : "pb-20 lg:pb-0"}>{children}</main>
      {/* Điện thoại: thanh dưới (ẩn ở trang chi tiết trận, nơi có nút Phân tích ghim đáy) */}
      <nav hidden={detailPage} className="pb-safe fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-bg/95 pt-2 backdrop-blur lg:hidden">
        {MOBILE_NAV.map((n) => {
          const on = active(n.href);
          return (
            <Link
              key={n.href}
              href={n.href}
              className={`flex flex-1 flex-col items-center gap-0.5 text-[11px] transition-colors duration-100 ${on ? "font-semibold text-primary" : "text-mute"}`}
            >
              <Icon name={n.icon} size={22} filled={on && n.icon === "star"} />
              {n.label}
            </Link>
          );
        })}
      </nav>
    </div>
  );
}
