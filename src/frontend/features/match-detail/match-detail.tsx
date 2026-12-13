"use client";
import { useEffect, useState } from "react";
import Link from "next/link";
import { STATUS_LABELS, statusGroup } from "@/shared/constants";
import type { MatchDetail } from "@/shared/types";
import { api } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import { ago, vnDateTime } from "../../lib/format";
import { Button, ErrorBox, Icon, Monogram, Spinner, Tabs } from "../../components";
import { AnalysisPanel } from "../analysis";
import { OddsTab } from "./odds-tab";
import { ProbabilityTab } from "./probability-tab";
import { ContextTab, FormTab, LineupTab, StatsTab } from "./info-tabs";
import { AnalyzeSheet, ScheduleBanner, canSchedule } from "./analyze-sheet";

const TABS = [
  { key: "odds", label: "Kèo" },
  { key: "prob", label: "Xác suất" },
  { key: "form", label: "Phong độ" },
  { key: "stats", label: "Chỉ số" },
  { key: "lineup", label: "Đội hình" },
  { key: "context", label: "Bối cảnh" },
  { key: "analysis", label: "Phân tích" },
];

function TeamBlock({ name, rank, big }: { name: string; rank: string | null; big: boolean }) {
  return (
    <div className="flex min-w-0 flex-col items-center gap-1.5 text-center">
      <Monogram name={name} size="lg" className={`bg-surface-lowest/70 ${big ? "lg:h-16 lg:w-16 lg:text-lg" : ""}`} />
      <div className={`font-head max-w-full leading-tight font-bold ${big ? "text-[15px] lg:text-2xl" : "text-sm"}`}>
        <span className="line-clamp-2">{name}</span>
      </div>
      {rank && <span className="text-[11px] opacity-85">Hạng <span className="tabular">{rank}</span></span>}
    </div>
  );
}

/** Đếm ngược tới giờ bóng lăn (hh:mm:ss; quá 1 ngày thì hiện số ngày). */
function Countdown({ kickoff }: { kickoff: string }) {
  const [now, setNow] = useState<number | null>(null);
  useEffect(() => {
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(t);
  }, []);
  const left = now === null ? null : Math.max(0, Date.parse(kickoff) - now);
  let text = "vs";
  if (left !== null && left > 0) {
    const s = Math.floor(left / 1000);
    const d = Math.floor(s / 86400);
    const hh = String(Math.floor((s % 86400) / 3600)).padStart(2, "0");
    const mm = String(Math.floor((s % 3600) / 60)).padStart(2, "0");
    const ss = String(s % 60).padStart(2, "0");
    text = d > 0 ? `${d}n ${hh}:${mm}` : `${hh}:${mm}:${ss}`;
  }
  return <div className="tabular text-[30px] leading-10 font-bold lg:text-[40px] lg:leading-[48px]">{text}</div>;
}

/**
 * Chi tiết trận. Điện thoại: trang riêng, nút Phân tích ghim đáy.
 * Máy tính (embedded): khung bên phải, nút Phân tích ở đầu khung.
 */
export function MatchDetailView({ id, embedded = false, onClose }: { id: number; embedded?: boolean; onClose?: () => void }) {
  const { data, error, loading, reload, setData } = useApi<MatchDetail>(`/api/matches/${id}`);
  const [tab, setTab] = useState("odds");
  const [runSignal, setRunSignal] = useState(0);
  const [running, setRunning] = useState(false);
  const [pinning, setPinning] = useState(false);
  const [sheet, setSheet] = useState(false);

  // Mở từ thông báo (/matches/<id>#analysis): vào thẳng tab Phân tích.
  useEffect(() => {
    if (window.location.hash === "#analysis") setTab("analysis");
  }, []);

  async function togglePin() {
    if (!data) return;
    setPinning(true);
    try {
      const r = await api<{ pinned: boolean }>(`/api/matches/${id}/pin`, { method: "POST", json: { pinned: !data.match.is_pinned } });
      setData({ ...data, match: { ...data.match, is_pinned: r.pinned } });
    } finally {
      setPinning(false);
    }
  }

  const runNow = () => {
    setTab("analysis");
    setRunSignal((x) => x + 1);
  };
  // Trận còn hơn 30 phút mới đá: hỏi chạy ngay hay hẹn giờ. Không thì như cũ.
  const analyze = () => {
    if (data && canSchedule(data)) setSheet(true);
    else if (tab !== "analysis") setTab("analysis");
    else setRunSignal((x) => x + 1);
  };

  if (!data) {
    return (
      <div className="p-4">
        {error ? <ErrorBox message={error} /> : (
          <div className="flex items-center gap-2 text-sm text-mute">
            <Spinner /> Đang tải trận…
          </div>
        )}
      </div>
    );
  }
  const m = data.match;
  const hasScore = m.home_score !== null && m.away_score !== null;

  return (
    <div className={embedded ? "" : "pb-24"}>
      <header className={`bg-league text-on-league ${embedded ? "px-4 pt-3 pb-4" : "px-3 pt-3 pb-4 lg:px-8 lg:pb-5"}`}>
        <div className={`flex items-center gap-2 text-xs ${embedded ? "" : "mx-auto max-w-6xl"}`}>
          {!embedded && (
            <Link href="/" className="-ml-1 inline-flex h-8 w-8 items-center justify-center rounded-full hover:bg-white/10" aria-label="Quay lại">
              <Icon name="back" size={20} />
            </Link>
          )}
          <span className="min-w-0 truncate font-semibold">
            {[m.league_name, m.round && `Vòng ${m.round}`, !embedded && m.location].filter(Boolean).join(" · ")}
          </span>
          <div className="ml-auto flex shrink-0 items-center gap-1">
            <button
              onClick={togglePin}
              disabled={pinning}
              title={m.is_pinned ? "Bỏ theo dõi" : "Theo dõi trận (kèo tự cập nhật thường xuyên hơn)"}
              className={`inline-flex h-7 items-center gap-1 rounded-full px-2.5 text-[11px] font-semibold transition-colors duration-100 ${
                m.is_pinned ? "bg-white/15 text-star" : "bg-white/10 hover:bg-white/15"
              }`}
            >
              <Icon name="star" size={14} filled={m.is_pinned} />
              {!embedded && (m.is_pinned ? "Đang theo dõi" : "Theo dõi")}
            </button>
            <button
              onClick={() => reload(`/api/matches/${id}?refresh=1`)}
              disabled={loading}
              title="Làm mới kèo và dữ liệu"
              className="inline-flex h-7 items-center gap-1 rounded-full bg-white/10 px-2.5 text-[11px] font-semibold hover:bg-white/15"
            >
              {loading ? <Spinner className="h-3.5 w-3.5" /> : <Icon name="refresh" size={14} />}
              {!embedded && "Làm mới kèo"}
            </button>
            {embedded && (
              <Link href={`/matches/${id}`} className="inline-flex h-7 items-center rounded-full bg-white/10 px-2.5 text-[11px] font-semibold hover:bg-white/15">
                Mở trang riêng
              </Link>
            )}
            {embedded && onClose && (
              <button onClick={onClose} className="inline-flex h-7 w-7 items-center justify-center rounded-full hover:bg-white/10" aria-label="Đóng">
                <Icon name="close" size={18} />
              </button>
            )}
          </div>
        </div>
        <div className={`mt-3 grid grid-cols-[1fr_auto_1fr] items-center gap-2 ${embedded ? "" : "mx-auto max-w-5xl lg:gap-6"}`}>
          <TeamBlock name={m.home_name} rank={m.home_rank} big={!embedded} />
          <div className="text-center">
            <div className="tabular text-[11px] opacity-85">{vnDateTime(m.kickoff_utc)}</div>
            {hasScore ? (
              <div className="tabular text-[34px] leading-10 font-bold lg:text-[40px] lg:leading-[48px]">
                {m.home_score} - {m.away_score}
              </div>
            ) : (
              <Countdown kickoff={m.kickoff_utc} />
            )}
            <div className={`text-[11px] font-semibold ${statusGroup(m.status) === "live" ? "text-good" : "opacity-85"}`}>
              {STATUS_LABELS[m.status] ?? m.status}
              {data.odds.fetchedAt && <span className="font-normal opacity-85"> · Kèo cập nhật {ago(data.odds.fetchedAt)}</span>}
            </div>
          </div>
          <TeamBlock name={m.away_name} rank={m.away_rank} big={!embedded} />
        </div>
        <div className={embedded ? "" : "mx-auto max-w-5xl"}>
          <ScheduleBanner s={data.schedule} onOpen={() => setSheet(true)} />
        </div>
      </header>
      <AnalyzeSheet
        open={sheet}
        onClose={() => setSheet(false)}
        detail={data}
        onRunNow={runNow}
        onScheduled={(s) => setData({ ...data, schedule: s, match: s ? { ...data.match, is_pinned: true } : data.match })}
      />

      <div className={embedded ? "px-3 pb-6" : "mx-auto max-w-6xl px-3 lg:px-8"}>
        <Tabs
          tabs={TABS}
          active={tab}
          onChange={setTab}
          extra={
            <span className={embedded ? "" : "hidden lg:inline"}>
              <Button size="sm" variant="primary" loading={running} onClick={analyze}>
                <Icon name="sparkle" size={14} /> {tab === "analysis" ? "Chạy phân tích AI" : "Phân tích AI"}
              </Button>
            </span>
          }
        >
          {tab === "odds" && <OddsTab odds={data.odds} history={data.oddsHistory} pinned={m.is_pinned} live={statusGroup(m.status) === "live"} />}
          {tab === "prob" && <ProbabilityTab d={data} />}
          {tab === "form" && <FormTab d={data} />}
          {tab === "stats" && <StatsTab d={data} />}
          {tab === "lineup" && <LineupTab d={data} />}
          {tab === "context" && <ContextTab d={data} />}
          {/* Giữ panel phân tích trong cây để không mất trạng thái khi đổi tab. */}
          <div className={tab === "analysis" ? "" : "hidden"}>
            <AnalysisPanel detail={data} runSignal={runSignal} onChanged={() => reload()} onRunningChange={setRunning} />
          </div>
        </Tabs>
      </div>

      {!embedded && (
        <div className="pb-safe fixed inset-x-0 bottom-0 z-40 border-t border-line bg-bg/95 px-3 pt-2 backdrop-blur lg:hidden">
          <Button variant="primary" className="w-full shadow-lg shadow-black/40" loading={running} onClick={analyze}>
            <Icon name="sparkle" size={16} /> {tab === "analysis" ? "Chạy phân tích" : "Phân tích trận đấu"}
          </Button>
        </div>
      )}
    </div>
  );
}
