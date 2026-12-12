"use client";
import { useMemo, useState } from "react";
import { MARKET_LABELS, MARKETS, SOURCE_LABELS } from "@/shared/constants";
import type { PerformanceBucket, PerformanceResponse } from "@/shared/types";
import { useApi } from "../../lib/use-api";
import { addDays, pct, signedNum, vnDate, vnDateTime } from "../../lib/format";
import { pickText, RESULT_LABELS } from "../../lib/pick-format";
import { Chip, ErrorBox, Field, PageHeader, SettingsLink, Spinner, inputCls } from "../../components";

type Agg = { n: number; wins: number; halfWins: number; pushes: number; halfLosses: number; losses: number; profit: number };

function merge(bs: PerformanceBucket[]): Agg & { hitRate: number | null; roi: number | null } {
  const a = bs.reduce<Agg>(
    (s, b) => ({
      n: s.n + b.n,
      wins: s.wins + b.wins,
      halfWins: s.halfWins + b.halfWins,
      pushes: s.pushes + b.pushes,
      halfLosses: s.halfLosses + b.halfLosses,
      losses: s.losses + b.losses,
      profit: s.profit + b.profit,
    }),
    { n: 0, wins: 0, halfWins: 0, pushes: 0, halfLosses: 0, losses: 0, profit: 0 },
  );
  const decided = a.n - a.pushes;
  return { ...a, hitRate: decided > 0 ? (a.wins + 0.5 * a.halfWins) / decided : null, roi: a.n ? a.profit / a.n : null };
}

const toneOf = (x: number | null) => (x === null ? "text-ink" : x > 0 ? "text-good" : x < 0 ? "text-bad" : "text-ink");

/** Ô KPI có thanh so sánh AI (xanh lá) với Tôi (xanh nhạt). */
function Kpi({ label, value, tone, extra, ai, me, foot }: { label: string; value: string; tone?: string; extra?: React.ReactNode; ai: number; me: number; foot: string }) {
  const total = Math.abs(ai) + Math.abs(me);
  const aiPct = total > 0 ? (Math.abs(ai) / total) * 100 : 50;
  return (
    <div className="rounded-xl border border-line bg-panel p-4">
      <div className="flex items-start justify-between gap-2 text-xs text-mute">
        <span>{label}</span>
        {extra}
      </div>
      <div className={`tabular mt-1 text-[28px] leading-9 font-bold ${tone ?? "text-ink"}`}>{value}</div>
      <div className="mt-2 flex h-1.5 overflow-hidden rounded-full bg-panel-3">
        <div className="bg-good" style={{ width: `${aiPct}%` }} />
        <div className="bg-primary" style={{ width: `${100 - aiPct}%` }} />
      </div>
      <div className="mt-2 text-[11px] text-mute tabular-nums">{foot}</div>
    </div>
  );
}

/** Biểu đồ lãi lỗ cộng dồn theo ngày: AI và của tôi. */
function CumulativeChart({ daily }: { daily: PerformanceResponse["daily"] }) {
  const W = 800;
  const H = 220;
  const P = { l: 36, r: 16, t: 12, b: 26 };
  const pts = useMemo(() => {
    let ai = 0;
    let me = 0;
    return [{ date: "", ai: 0, me: 0 }, ...daily.map((d) => ({ date: d.date, ai: (ai += d.ai), me: (me += d.me) }))];
  }, [daily]);
  if (daily.length === 0) return <p className="py-10 text-center text-sm text-mute">Chưa có nhận định nào được chấm trong khoảng này.</p>;
  const vals = pts.flatMap((p) => [p.ai, p.me]);
  const lo = Math.min(0, ...vals);
  const hi = Math.max(0, ...vals);
  const span = hi - lo || 1;
  const x = (i: number) => P.l + (i / Math.max(1, pts.length - 1)) * (W - P.l - P.r);
  const y = (v: number) => P.t + (1 - (v - lo) / span) * (H - P.t - P.b);
  const path = (k: "ai" | "me") => pts.map((p, i) => `${i ? "L" : "M"}${x(i).toFixed(1)},${y(p[k]).toFixed(1)}`).join("");
  const ticks = [hi, (hi + lo) / 2, lo].filter((v, i, a) => a.indexOf(v) === i);
  const labelIdx = [1, Math.round(pts.length / 2), pts.length - 1].filter((v, i, a) => v >= 1 && a.indexOf(v) === i);
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="h-auto w-full" role="img" aria-label="Lãi lỗ cộng dồn">
      <defs>
        <linearGradient id="aiFill" x1="0" x2="0" y1="0" y2="1">
          <stop offset="0" stopColor="var(--color-good)" stopOpacity="0.25" />
          <stop offset="1" stopColor="var(--color-good)" stopOpacity="0" />
        </linearGradient>
      </defs>
      {ticks.map((v) => (
        <g key={v}>
          <line x1={P.l} x2={W - P.r} y1={y(v)} y2={y(v)} stroke="var(--color-line)" strokeDasharray={v === 0 ? "" : "3 4"} />
          <text x={P.l - 6} y={y(v) + 3} fontSize="10" textAnchor="end" fill="var(--color-mute)" className="tabular">
            {v > 0 ? "+" : ""}
            {v.toFixed(1)}
          </text>
        </g>
      ))}
      {lo < 0 && hi > 0 && <line x1={P.l} x2={W - P.r} y1={y(0)} y2={y(0)} stroke="var(--color-outline)" strokeOpacity="0.5" />}
      <path d={`${path("ai")}L${x(pts.length - 1)},${y(lo)}L${x(0)},${y(lo)}Z`} fill="url(#aiFill)" />
      <path d={path("me")} fill="none" stroke="var(--color-primary)" strokeWidth="2" />
      <path d={path("ai")} fill="none" stroke="var(--color-good)" strokeWidth="2.2" />
      <circle cx={x(pts.length - 1)} cy={y(pts[pts.length - 1].ai)} r="4" fill="var(--color-good)" />
      <circle cx={x(pts.length - 1)} cy={y(pts[pts.length - 1].me)} r="4" fill="var(--color-primary)" />
      {labelIdx.map((i) => (
        <text key={i} x={x(i)} y={H - 6} fontSize="10" textAnchor="middle" fill="var(--color-mute)" className="tabular">
          {pts[i].date.slice(8, 10)}/{pts[i].date.slice(5, 7)}
        </text>
      ))}
    </svg>
  );
}

const PERIODS = [
  { label: "30 ngày qua", days: 30 },
  { label: "7 ngày qua", days: 7 },
  { label: "Toàn bộ", days: 3650 },
];

export function PerformancePage() {
  const [market, setMarket] = useState("");
  const [league, setLeague] = useState("");
  const [prompt, setPrompt] = useState("");
  const [from, setFrom] = useState(addDays(vnDate(), -30));
  const [to, setTo] = useState(vnDate());
  const qs = new URLSearchParams({ ...(market && { market }), ...(league && { league }), ...(prompt && { prompt }), from, to }).toString();
  const { data, error, loading } = useApi<PerformanceResponse>(`/api/performance?${qs}`);

  const ai = merge(data?.buckets.filter((b) => b.source !== "me") ?? []);
  const me = merge(data?.buckets.filter((b) => b.source === "me") ?? []);
  const all = merge(data?.buckets ?? []);
  const setPeriod = (days: number) => {
    setFrom(addDays(vnDate(), -days));
    setTo(vnDate());
  };
  const periodActive = (days: number) => to === vnDate() && from === addDays(vnDate(), -days);

  return (
    <div className="mx-auto max-w-6xl space-y-4 p-3 lg:p-6">
      <PageHeader
        title={
          <span className="flex items-center gap-2">
            Hiệu quả phân tích <SettingsLink />
          </span>
        }
        sub="Lãi lỗ giả định mỗi nhận định 1 đơn vị, giá Hồng Kông. Chỉ tính nhận định tạo trước giờ bóng lăn. Hòa tiền không tính vào tỷ lệ đúng."
        actions={PERIODS.map((p) => (
          <Chip key={p.days} active={periodActive(p.days)} onClick={() => setPeriod(p.days)}>
            {p.label}
          </Chip>
        ))}
      />
      <div className="grid grid-cols-2 gap-3 rounded-xl border border-line bg-panel p-3 lg:grid-cols-5">
        <Field label="Loại kèo">
          <select className={`${inputCls} h-9`} value={market} onChange={(e) => setMarket(e.target.value)}>
            <option value="">Tất cả</option>
            {MARKETS.map((m) => (
              <option key={m} value={m}>
                {MARKET_LABELS[m]}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Giải đấu">
          <select className={`${inputCls} h-9`} value={league} onChange={(e) => setLeague(e.target.value)}>
            <option value="">Tất cả giải</option>
            {data?.filters.leagues.map((l) => (
              <option key={l.id} value={l.id}>
                {l.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Prompt">
          <select className={`${inputCls} h-9`} value={prompt} onChange={(e) => setPrompt(e.target.value)}>
            <option value="">Tất cả</option>
            {data?.filters.prompts.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        </Field>
        <Field label="Từ ngày">
          <input type="date" className={`${inputCls} tabular h-9`} value={from} onChange={(e) => setFrom(e.target.value)} />
        </Field>
        <Field label="Đến ngày">
          <input type="date" className={`${inputCls} tabular h-9`} value={to} onChange={(e) => setTo(e.target.value)} />
        </Field>
      </div>
      {error && <ErrorBox message={error} />}
      {loading && !data && <Spinner />}
      {data && (
        <>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Số nhận định" value={String(all.n)} ai={ai.n} me={me.n} foot={`AI ${ai.n} · Tôi ${me.n}`} />
            <Kpi
              label="Tỷ lệ đúng"
              value={pct(all.hitRate)}
              tone={all.hitRate === null ? undefined : all.hitRate >= 0.5 ? "text-good" : "text-bad"}
              extra={
                all.n > 0 && (
                  <span className="tabular rounded bg-good-container px-1.5 py-0.5 text-[10px] font-semibold text-good">
                    {all.wins + all.halfWins}T-{all.losses + all.halfLosses}B-{all.pushes}H
                  </span>
                )
              }
              ai={ai.hitRate ?? 0}
              me={me.hitRate ?? 0}
              foot={`AI ${pct(ai.hitRate)} · Tôi ${pct(me.hitRate)}`}
            />
            <Kpi label="Lãi lỗ cộng dồn" value={`${signedNum(all.profit)} đv`} tone={toneOf(all.profit)} extra={<span className="tabular-nums">1 đv/kèo</span>} ai={ai.profit} me={me.profit} foot={`AI ${signedNum(ai.profit)} · Tôi ${signedNum(me.profit)}`} />
            <Kpi label="ROI trung bình" value={pct(all.roi)} tone={toneOf(all.roi)} ai={ai.roi ?? 0} me={me.roi ?? 0} foot={`AI ${pct(ai.roi)} · Tôi ${pct(me.roi)}`} />
          </div>
          {all.n > 0 && all.n < 30 && <p className="text-[11px] text-warn">Mẫu nhỏ (dưới 30), chưa đủ để kết luận.</p>}

          <section className="rounded-xl border border-line bg-panel p-4">
            <div className="flex flex-wrap items-start justify-between gap-2">
              <div>
                <h2 className="text-[15px] font-semibold">Biểu đồ lãi lỗ cộng dồn theo ngày</h2>
                <p className="text-xs text-mute tabular-nums">
                  Đơn vị (đv) theo giá Hồng Kông, {from.slice(8, 10)}/{from.slice(5, 7)} – {to.slice(8, 10)}/{to.slice(5, 7)}
                </p>
              </div>
              <div className="flex gap-3 text-xs">
                <span className="text-good">● AI (Claude + Gemini): {signedNum(ai.profit)} đv</span>
                <span className="text-primary">● Của tôi: {signedNum(me.profit)} đv</span>
              </div>
            </div>
            <div className="mt-3">
              <CumulativeChart daily={data.daily} />
            </div>
          </section>

          <div className="grid gap-4 lg:grid-cols-2">
            <section className="overflow-hidden rounded-xl border border-line bg-panel">
              <header className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="text-[15px] font-semibold">Theo loại kèo</h2>
                <span className="text-xs text-mute">{data.byMarket.length} nhóm</span>
              </header>
              {data.byMarket.length === 0 ? (
                <p className="p-4 text-sm text-mute">Chưa có nhận định nào được chấm.</p>
              ) : (
                <div className="overflow-x-auto" data-no-swipe>
                  <table className="w-full min-w-[460px] text-[13px]">
                    <thead className="bg-panel-mid text-[11px] text-mute">
                      <tr className="text-left">
                        <th className="px-4 py-2 font-medium">Nguồn · Kèo</th>
                        <th className="px-2 py-2 text-right font-medium">Mẫu</th>
                        <th className="px-2 py-2 text-right font-medium">Đúng</th>
                        <th className="px-2 py-2 text-right font-medium">Lãi lỗ</th>
                        <th className="px-4 py-2 text-right font-medium">ROI</th>
                      </tr>
                    </thead>
                    <tbody className="tabular">
                      {data.byMarket.map((b) => (
                        <tr key={`${b.source}${b.market}`} className="border-t border-line">
                          <td className="px-4 py-2 font-sans">
                            {SOURCE_LABELS[b.source]} · {MARKET_LABELS[b.market]}
                          </td>
                          <td className="px-2 py-2 text-right text-mute">{b.n}</td>
                          <td className="px-2 py-2 text-right font-semibold">{pct(b.hitRate)}</td>
                          <td className={`px-2 py-2 text-right ${toneOf(b.profit)}`}>{signedNum(b.profit)}</td>
                          <td className={`px-4 py-2 text-right ${toneOf(b.roi)}`}>{pct(b.roi)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            <section className="overflow-hidden rounded-xl border border-line bg-panel">
              <header className="flex items-center justify-between border-b border-line px-4 py-3">
                <h2 className="text-[15px] font-semibold">Nhận định đã chấm gần đây</h2>
                <span className="text-xs text-primary">{data.recent.length} mới nhất</span>
              </header>
              {data.recent.length === 0 ? (
                <p className="p-4 text-sm text-mute">Chưa có.</p>
              ) : (
                <ul className="thin-scroll max-h-[420px] divide-y divide-line overflow-y-auto">
                  {data.recent.map((p) => (
                    <li key={p.id} className="flex items-center gap-3 px-4 py-2.5">
                      <div className="min-w-0 flex-1">
                        <div className="truncate text-[13px] font-semibold">
                          {p.home_name} vs {p.away_name}
                        </div>
                        <div className="truncate text-[11px] text-mute tabular-nums">
                          {vnDateTime(p.kickoff_utc)} · {SOURCE_LABELS[p.source]} · {MARKET_LABELS[p.market]} {pickText(p)}
                        </div>
                      </div>
                      <span
                        title={p.result ? RESULT_LABELS[p.result] : ""}
                        className={`tabular shrink-0 rounded px-2 py-0.5 text-[11px] font-bold ${
                          (p.profit ?? 0) > 0 ? "bg-good-container text-good" : (p.profit ?? 0) < 0 ? "bg-bad-container text-[#ffdad7]" : "bg-panel-2 text-mute"
                        }`}
                      >
                        {signedNum(p.profit)} đv
                      </span>
                    </li>
                  ))}
                </ul>
              )}
            </section>
          </div>
        </>
      )}
    </div>
  );
}
