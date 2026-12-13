"use client";
import { useMemo, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { MARKET_LABELS, SOURCE_LABELS, statusGroup } from "@/shared/constants";
import type { MatchListItem, PickRow, PredictionsResponse } from "@/shared/types";
import { useApi } from "../../lib/use-api";
import { pct, signedNum, vnDate, vnTime } from "../../lib/format";
import { pickText, resultKind } from "../../lib/pick-format";
import { Badge, Chip, ErrorBox, Icon, Monogram, PageHeader, SettingsLink, Spinner, StatCard } from "../../components";
import { DatePickerButton, longDate } from "../matches/date-strip";

type View = "analyzed" | "pending" | "confident" | "starred";

function Stars({ n }: { n: number | null }) {
  if (!n) return null;
  return (
    <span className="tracking-tight text-star" title={`Tự tin ${n}/5`}>
      {"★".repeat(n)}
      <span className="text-panel-3">{"★".repeat(5 - n)}</span>
    </span>
  );
}

function leagueLine(m: MatchListItem) {
  return (
    <span className="flex min-w-0 items-center gap-1.5 text-xs text-mute">
      <span className="h-3 w-0.5 shrink-0 rounded" style={{ background: m.league_color ?? "var(--color-outline)" }} />
      <span className="truncate">
        {m.league_name} · {vnTime(m.kickoff_utc)}
      </span>
    </span>
  );
}

function Rank({ r }: { r: string | null }) {
  return r ? <span className="tabular text-xs font-normal text-mute">[{r}]</span> : null;
}

/** Thẻ trận đáng chú ý. */
function NotableCard({ m, reasons, analyzed }: { m: MatchListItem; reasons: string[]; analyzed: boolean }) {
  return (
    <div className="flex w-72 shrink-0 flex-col gap-3 rounded-xl border border-line bg-panel p-4 lg:w-auto">
      <div className="flex items-center justify-between gap-2">
        {leagueLine(m)}
        {reasons[0] && <Badge tone={reasons[0].includes("top") ? "good" : reasons[0].includes("sắp") ? "warn" : "star"}>{reasons[0]}</Badge>}
      </div>
      <div className="space-y-2">
        {[
          [m.home_name, m.home_rank],
          [m.away_name, m.away_rank],
        ].map(([name, rank]) => (
          <div key={name} className="flex items-center gap-2">
            <Monogram name={name!} size="md" />
            <span className="truncate font-semibold">{name}</span>
            <Rank r={rank} />
          </div>
        ))}
      </div>
      {reasons.length > 1 && (
        <div className="flex flex-wrap gap-1">
          {reasons.slice(1).map((r) => (
            <Badge key={r}>{r}</Badge>
          ))}
        </div>
      )}
      <Link
        href={`/matches/${m.id}${analyzed || m.analysis_scheduled ? "#analysis" : ""}`}
        className={`mt-auto inline-flex h-9 items-center justify-center gap-1.5 rounded-lg text-xs font-semibold transition-colors duration-100 ${
          analyzed
            ? "bg-panel-2 text-ink hover:bg-panel-3"
            : m.analysis_scheduled
              ? "border border-accent/50 bg-accent/10 text-primary hover:bg-accent/20"
              : "bg-accent text-on-accent hover:bg-accent-2"
        }`}
      >
        {analyzed ? (
          "Xem phân tích"
        ) : m.analysis_scheduled ? (
          <>
            <Icon name="clock" size={14} /> Đã hẹn phân tích
          </>
        ) : (
          <>
            <Icon name="sparkle" size={14} /> Chạy phân tích AI
          </>
        )}
      </Link>
    </div>
  );
}

function matchStatusBadge(m: MatchListItem, picks: PickRow[]) {
  const g = statusGroup(m.status);
  const score = m.home_score !== null && m.away_score !== null ? `${m.home_score}-${m.away_score}` : "";
  if (g === "live") return <Badge tone="good">Đang đá {score && `· ${score}`}</Badge>;
  if (g === "finished") {
    const settled = picks.filter((p) => p.result);
    const profit = settled.reduce((s, p) => s + (p.profit ?? 0), 0);
    if (!settled.length) return <Badge>FT {score}</Badge>;
    return <Badge tone={profit > 0 ? "good" : profit < 0 ? "bad" : "mute"}>{profit > 0 ? "Đúng" : profit < 0 ? "Sai" : "Hòa"} · FT {score}</Badge>;
  }
  if (g === "other") return <Badge tone="warn">Hoãn/hủy</Badge>;
  return <Badge>Chưa đá</Badge>;
}

/** Thẻ kết luận của một trận: mỗi nhận định một khối, viền trái theo kết quả. */
function ConclusionCard({ m, picks }: { m: MatchListItem; picks: PickRow[] }) {
  return (
    <Link href={`/matches/${m.id}`} className="block rounded-xl border border-line bg-panel p-4 transition-colors duration-100 hover:border-outline/40">
      <div className="flex items-center justify-between gap-2">
        {leagueLine(m)}
        {matchStatusBadge(m, picks)}
      </div>
      <h3 className="mt-2 text-[15px] font-semibold">
        {m.home_name} <Rank r={m.home_rank} /> <span className="text-mute">vs</span> {m.away_name} <Rank r={m.away_rank} />
      </h3>
      <div className="mt-3 space-y-2">
        {picks.map((p) => {
          const k = resultKind(p.result);
          const border = k === "win" ? "border-good" : k === "lose" ? "border-bad" : k === "push" ? "border-warn" : "border-primary/60";
          return (
            <div key={p.id} className={`rounded-lg border-l-2 bg-panel-mid px-3 py-2 ${border}`}>
              <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                <span className={`text-[13px] font-bold tabular-nums ${k === "win" ? "text-good" : k === "lose" ? "text-bad" : "text-good"}`}>{pickText(p)}</span>
                <span className="text-[11px] text-mute">{MARKET_LABELS[p.market]}</span>
                <span className="ml-auto flex items-center gap-2 text-xs">
                  <Stars n={p.confidence} />
                  <Badge tone={p.source === "me" ? "accent" : "mute"}>{SOURCE_LABELS[p.source]}</Badge>
                  {p.result && <span className={`tabular font-semibold ${(p.profit ?? 0) > 0 ? "text-good" : (p.profit ?? 0) < 0 ? "text-bad" : "text-mute"}`}>{signedNum(p.profit)}</span>}
                </span>
              </div>
              {p.note && <p className="mt-1 line-clamp-3 text-xs leading-[18px] text-mute">{p.note}</p>}
            </div>
          );
        })}
      </div>
    </Link>
  );
}

export function PredictionsPage() {
  const router = useRouter();
  const params = useSearchParams();
  const date = params.get("date") ?? vnDate();
  const { data, error, loading } = useApi<PredictionsResponse>(`/api/predictions?date=${date}`);
  const [view, setView] = useState<View | null>(null);

  const s = useMemo(() => {
    const matches = new Map((data?.matches ?? []).map((m) => [m.id, m]));
    const picks = data?.picks ?? [];
    const ai = picks.filter((p) => p.source !== "me");
    const byMatch = new Map<number, PickRow[]>();
    for (const p of picks) byMatch.set(p.match_id, [...(byMatch.get(p.match_id) ?? []), p]);
    const aiMatches = new Set(ai.map((p) => p.match_id));
    const confident = ai.filter((p) => (p.confidence ?? 0) >= 4);
    const pendingMatches = new Set(picks.filter((p) => !p.result).map((p) => p.match_id));
    const settledAi = ai.filter((p) => p.result && p.result !== "push" && p.result !== "void");
    const wins = settledAi.filter((p) => resultKind(p.result) === "win").length;
    return { matches, picks, byMatch, aiMatches, confident, pendingMatches, settledAi, wins };
  }, [data]);

  const notable = (data?.notable ?? []).map((n) => ({ ...n, m: s.matches.get(n.id) })).filter((n) => n.m) as { id: number; reasons: string[]; m: MatchListItem }[];

  const conclusions = [...s.byMatch.entries()]
    .map(([id, picks]) => ({ m: s.matches.get(id), picks }))
    .filter((x): x is { m: MatchListItem; picks: PickRow[] } => !!x.m)
    .filter(({ m, picks }) => {
      if (view === "confident") return picks.some((p) => p.source !== "me" && (p.confidence ?? 0) >= 4);
      if (view === "starred") return m.league_starred;
      if (view === "analyzed") return s.aiMatches.has(m.id);
      return true;
    })
    .sort((a, b) => a.m.kickoff_utc.localeCompare(b.m.kickoff_utc));

  const unanalyzed = notable.filter((n) => !s.aiMatches.has(n.id));
  const shownNotable = view === "pending" ? unanalyzed : view === "starred" ? notable.filter((n) => n.m.league_starred) : notable;
  const setDate = (d: string) => router.replace(`/predictions?date=${d}`, { scroll: false });
  const toggle = (v: View) => setView((x) => (x === v ? null : v));

  return (
    <div className="mx-auto max-w-6xl space-y-5 p-3 lg:p-6">
      <PageHeader
        title={
          <span className="flex items-center justify-between gap-2">
            Dự đoán & Trận đáng chú ý <SettingsLink />
          </span>
        }
        sub="Tổng hợp các trận nổi bật trong ngày và nhận định từ Claude, Gemini và của bạn."
        actions={
          <div className="no-scrollbar -mx-3 flex items-center gap-1.5 overflow-x-auto px-3 lg:mx-0 lg:px-0" data-no-swipe>
            <span className="inline-flex h-8 shrink-0 items-center gap-1 rounded-full border border-line bg-panel pr-3 text-xs font-semibold">
              <DatePickerButton value={date} onChange={setDate} />
              {date === vnDate() ? "Hôm nay" : longDate(date).split(",")[0]} {date.slice(8, 10)}/{date.slice(5, 7)}
            </span>
            <Chip active={view === "analyzed"} onClick={() => toggle("analyzed")}>
              Có phân tích AI · <span className="tabular">{s.aiMatches.size}</span>
            </Chip>
            <Chip active={view === "pending"} onClick={() => toggle("pending")}>
              Chưa phân tích · <span className="tabular">{unanalyzed.length}</span>
            </Chip>
            <Chip active={view === "confident"} onClick={() => toggle("confident")}>
              AI tự tin ≥ 4★
            </Chip>
            <Chip active={view === "starred"} onClick={() => toggle("starred")} className={view === "starred" ? "" : "!text-star"}>
              Giải gắn sao
            </Chip>
          </div>
        }
      />
      {error && <ErrorBox message={error} />}
      {loading && !data && (
        <div className="flex items-center gap-2 text-sm text-mute">
          <Spinner /> Đang tải…
        </div>
      )}
      {data && (
        <>
          <div className="grid grid-cols-2 gap-2.5 lg:grid-cols-4 lg:gap-4">
            <StatCard label="Đã phân tích" value={s.aiMatches.size} sub={`/ ${data.totalMatches} trận`} icon={<Icon name="brain" size={22} />} />
            <StatCard label="Tự tin cao (≥ 4★)" value={s.confident.length} sub="kèo chọn" tone="star" icon={<Icon name="star" size={22} />} />
            <StatCard label="Chờ kết quả" value={s.pendingMatches.size} sub="trận" icon={<Icon name="clock" size={22} />} />
            <StatCard
              label="Tỷ lệ đúng của AI"
              value={s.settledAi.length ? pct(s.wins / s.settledAi.length) : "—"}
              sub={s.settledAi.length ? `(${s.wins}/${s.settledAi.length})` : ""}
              tone={s.settledAi.length ? (s.wins / s.settledAi.length >= 0.5 ? "good" : "bad") : undefined}
              icon={<Icon name="check" size={22} />}
            />
          </div>

          {view !== "analyzed" && view !== "confident" && (
            <section className="space-y-2.5">
              <div className="flex items-end justify-between gap-2">
                <h2 className="flex items-center gap-1.5 text-[17px] font-semibold">
                  <Icon name="sparkle" size={18} className="text-star" /> Trận đáng chú ý
                </h2>
                <span className="hidden text-xs text-mute sm:block">Ưu tiên trận theo dõi, giải gắn sao và chênh lệch thứ hạng</span>
              </div>
              {shownNotable.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-mute">
                  Chưa có trận đáng chú ý. Bấm ☆ ở một trận hoặc giải để theo dõi.
                </p>
              ) : (
                <div className="no-scrollbar -mx-3 flex gap-3 overflow-x-auto px-3 lg:mx-0 lg:grid lg:grid-cols-3 lg:gap-4 lg:px-0" data-no-swipe>
                  {shownNotable.map((n) => (
                    <NotableCard key={n.id} m={n.m} reasons={n.reasons} analyzed={s.aiMatches.has(n.id)} />
                  ))}
                </div>
              )}
            </section>
          )}

          {view !== "pending" && (
            <section className="space-y-2.5">
              <div className="flex items-end justify-between gap-2">
                <h2 className="text-[17px] font-semibold">Kết luận phân tích</h2>
                <span className="text-xs text-mute">{conclusions.length} trận có nhận định</span>
              </div>
              {conclusions.length === 0 ? (
                <p className="rounded-xl border border-dashed border-line p-4 text-center text-sm text-mute">Chưa có nhận định nào cho ngày này.</p>
              ) : (
                <div className="grid gap-3 lg:grid-cols-2 lg:gap-4">
                  {conclusions.map(({ m, picks }) => (
                    <ConclusionCard key={m.id} m={m} picks={picks} />
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}
    </div>
  );
}
