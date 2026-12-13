"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import type { AppSettings } from "@/shared/schemas";
import type { SettingsResponse } from "@/shared/types";
import { api } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import { useIsDesktop } from "../../lib/use-media";
import { ErrorBox, Icon, Spinner, type IconName } from "../../components";
import { KeysSection } from "./keys-section";
import { ModelSection } from "./model-section";
import { PromptsSection } from "./prompts-section";
import { LeaguesSection } from "./leagues-section";
import { JobsSection } from "./jobs-section";
import { ManualLoadSection } from "./manual-load-section";

interface SectionDef {
  key: string;
  label: string;
  icon: IconName;
  group: string;
  color: string;
  hint: (d: SettingsResponse) => string;
}

const SECTIONS: SectionDef[] = [
  {
    key: "keys",
    label: "Khóa API",
    icon: "key",
    group: "Kết nối & AI",
    color: "text-primary",
    hint: (d) => {
      const n = (p: string) => d.keys.filter((k) => k.provider === p).length;
      return `iSports (${n("isports")}), Claude (${n("claude")}), Gemini (${n("gemini")})`;
    },
  },
  { key: "model", label: "Model AI", icon: "brain", group: "Kết nối & AI", color: "text-brand", hint: () => "Model chính và dự phòng" },
  { key: "prompts", label: "Prompt", icon: "prompt", group: "Kết nối & AI", color: "text-mute", hint: () => "Prompt phân tích theo giải, có phiên bản" },
  {
    key: "leagues",
    label: "Giải đấu",
    icon: "trophy",
    group: "Dữ liệu & tự động hóa",
    color: "text-star",
    hint: (d) => `${d.leagues.filter((l) => l.is_starred).length} giải gắn sao · thứ tự ưu tiên`,
  },
  {
    key: "load",
    label: "Tải dữ liệu",
    icon: "cloud",
    group: "Dữ liệu & tự động hóa",
    color: "text-primary",
    hint: () => "Nạp lịch thi đấu và chỉ số thủ công",
  },
  {
    key: "jobs",
    label: "Việc nền",
    icon: "clock",
    group: "Dữ liệu & tự động hóa",
    color: "text-good",
    hint: (d) => `${d.jobs.filter((j) => j.enabled).length}/${d.jobs.length} việc đang bật`,
  },
];

/** Mục đang mở lưu trên địa chỉ (#keys, #model…) để tải lại trang vẫn ở đúng mục. Rỗng = danh sách (điện thoại). */
function useHashTab(): [string, (k: string) => void] {
  const [tab, setTab] = useState("");
  useEffect(() => {
    const read = () => {
      const h = window.location.hash.slice(1);
      setTab(SECTIONS.some((t) => t.key === h) ? h : "");
    };
    read();
    window.addEventListener("hashchange", read);
    return () => window.removeEventListener("hashchange", read);
  }, []);
  return [
    tab,
    (k) => {
      setTab(k);
      history.replaceState(null, "", k ? `#${k}` : window.location.pathname);
      window.scrollTo({ top: 0 });
    },
  ];
}

/** Trạng thái hệ thống: việc nền lỗi, dung lượng database. */
function SystemStatus({ data }: { data: SettingsResponse }) {
  const failing = data.jobs.filter((j) => j.enabled && j.lastOk === false);
  const activeIsports = data.keys.find((k) => k.provider === "isports" && k.isActive);
  const size = data.dbSizeMb;
  return (
    <div className="space-y-2.5 rounded-xl border border-line bg-panel p-4 text-[13px]">
      <div className="flex items-center justify-between">
        <span className="font-semibold">Trạng thái hệ thống</span>
        <span className={`h-2 w-2 rounded-full ${failing.length ? "bg-bad" : "bg-good"}`} />
      </div>
      <div className="flex items-center justify-between text-xs">
        <span className="text-mute">Khóa iSports</span>
        <span className={`tabular-nums ${activeIsports ? "text-ink" : "text-warn"}`}>
          {activeIsports ? `${activeIsports.label || "Khóa"} ••••${activeIsports.last4}` : "Chưa có"}
        </span>
      </div>
      {size !== null && (
        <div>
          <div className="flex items-center justify-between text-xs">
            <span className="text-mute">Database</span>
            <span className={`tabular ${size > 400 ? "text-warn" : "text-ink"}`}>{size.toFixed(0)}/500 MB</span>
          </div>
          <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-panel-3">
            <div className={size > 400 ? "h-full bg-warn" : "h-full bg-good"} style={{ width: `${Math.min(100, (size / 500) * 100)}%` }} />
          </div>
        </div>
      )}
      <div className="flex items-center justify-between text-xs">
        <span className="text-mute">Việc nền</span>
        <span className={`font-semibold ${failing.length ? "text-bad" : "text-good"}`}>
          {failing.length ? `${failing.length} việc lỗi` : "Hoạt động"}
        </span>
      </div>
    </div>
  );
}

export function SettingsPage() {
  const { data, setData, error, reload } = useApi<SettingsResponse>("/api/settings");
  const [tab, setTab] = useHashTab();
  const desktop = useIsDesktop();
  const current = SECTIONS.find((s) => s.key === tab);
  const desktopTab = current?.key ?? "keys";

  async function saveSettings(patch: Partial<AppSettings>) {
    setData(await api<SettingsResponse>("/api/settings", { method: "PUT", json: patch }));
  }

  const content = (key: string) =>
    data && (
      <>
        {key === "keys" && <KeysSection keys={data.keys} onChanged={() => reload()} />}
        {key === "model" && <ModelSection settings={data.settings} keys={data.keys} onSave={saveSettings} />}
        {key === "prompts" && <PromptsSection leagues={data.leagues} />}
        {key === "leagues" && <LeaguesSection leagues={data.leagues} onChange={(fn) => setData((d) => (d ? { ...d, leagues: fn(d.leagues) } : d))} />}
        {key === "load" && <ManualLoadSection />}
        {key === "jobs" && <JobsSection data={data} onSave={saveSettings} reload={() => reload()} />}
      </>
    );

  const groups = [...new Set(SECTIONS.map((s) => s.group))];

  return (
    <div className="mx-auto max-w-6xl p-3 lg:p-6">
      {/* Điện thoại: thanh trên có nút quay lại */}
      <div className="mb-3 flex items-center gap-2 lg:hidden">
        {current ? (
          <button
            onClick={() => setTab("")}
            className="-ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-panel-2"
            aria-label="Quay lại"
          >
            <Icon name="back" size={20} />
          </button>
        ) : (
          <Link href="/" className="-ml-1 inline-flex h-9 w-9 items-center justify-center rounded-full hover:bg-panel-2" aria-label="Về trang trận">
            <Icon name="back" size={20} />
          </Link>
        )}
        <h1 className="text-lg font-bold">{current?.label ?? "Cài đặt"}</h1>
      </div>
      {error && <ErrorBox message={error} />}
      {!data ? (
        !error && <Spinner />
      ) : (
        <>
          {/* Điện thoại: danh sách mục hoặc mục đang mở */}
          {!desktop && (
            <div>
              {current ? (
                <div className="space-y-3">{content(current.key)}</div>
              ) : (
                <div className="space-y-4">
                  <SystemStatus data={data} />
                  {groups.map((g) => (
                    <section key={g}>
                      <h2 className="mb-1.5 px-1 text-[11px] font-semibold tracking-wide text-mute uppercase">{g}</h2>
                      <div className="overflow-hidden rounded-xl border border-line bg-panel">
                        {SECTIONS.filter((s) => s.group === g).map((s) => (
                          <button
                            key={s.key}
                            onClick={() => setTab(s.key)}
                            className="flex w-full items-center gap-3 border-t border-line px-3 py-3 text-left first:border-t-0 active:bg-panel-2"
                          >
                            <span className={`inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-panel-2 ${s.color}`}>
                              <Icon name={s.icon} size={18} />
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="block text-sm font-semibold">{s.label}</span>
                              <span className="block truncate text-xs text-mute">{s.hint(data)}</span>
                            </span>
                            <Icon name="chevronRight" size={18} className="text-mute" />
                          </button>
                        ))}
                      </div>
                    </section>
                  ))}
                </div>
              )}
            </div>
          )}

          {/* Máy tính: cột menu + nội dung */}
          {desktop && (
            <div className="grid grid-cols-[260px_minmax(0,1fr)] gap-6">
              <aside className="space-y-3">
                <nav className="space-y-0.5 rounded-xl border border-line bg-panel p-2">
                  {SECTIONS.map((s) => {
                    const on = s.key === desktopTab;
                    return (
                      <button
                        key={s.key}
                        onClick={() => setTab(s.key)}
                        className={`flex w-full items-center gap-3 rounded-lg px-3 py-2 text-left text-sm transition-colors duration-100 ${
                          on ? "bg-accent font-semibold text-on-accent" : "text-ink/90 hover:bg-panel-2"
                        }`}
                      >
                        <Icon name={s.icon} size={18} className={on ? "" : "text-mute"} />
                        {s.label}
                      </button>
                    );
                  })}
                </nav>
                <SystemStatus data={data} />
              </aside>
              <div className="min-w-0 space-y-3">
                <div>
                  <h1 className="text-xl font-bold">{SECTIONS.find((s) => s.key === desktopTab)?.label}</h1>
                  <p className="text-xs text-mute">{SECTIONS.find((s) => s.key === desktopTab)?.hint(data)}</p>
                </div>
                {content(desktopTab)}
              </div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
