"use client";
import { COMPANIES, MARKET_LABELS, isHandicap } from "@/shared/constants";
import type { MarketProbability, MatchDetail } from "@/shared/types";
import { displayHandicap, formatLine, formatPrice, formatTotal, num, pct } from "../../lib/format";
import { Badge, Missing } from "../../components";

/** Giá Hồng Kông hòa vốn: EV = thắng × giá − thua = 0 ⇒ giá = thua / thắng (nửa thắng, nửa thua đã tính 0,5). */
function fairPrice(win: number, lose: number): number | null {
  return win > 0 ? lose / win : null;
}

function Bar({ label, p, strong }: { label: string; p: number; strong?: boolean }) {
  return (
    <div className="flex items-center gap-2 text-sm">
      <span className="w-16 shrink-0 text-xs text-mute">{label}</span>
      <div className="h-2.5 flex-1 overflow-hidden rounded-full bg-panel-2">
        <div className={`h-full rounded-full ${strong ? "bg-accent" : "bg-accent/50"}`} style={{ width: `${Math.min(100, p * 100)}%` }} />
      </div>
      <span className="tabular w-14 text-right">{pct(p)}</span>
    </div>
  );
}

function SideRow({
  name,
  price,
  implied,
  model,
  ev,
}: {
  name: string;
  price: number | null;
  implied: number | null;
  model: { win: number; push: number; lose: number } | null;
  ev: number | null;
}) {
  const fair = model ? fairPrice(model.win, model.lose) : null;
  const value = ev !== null && ev > 0;
  return (
    <tr className="border-t border-line text-center">
      <td className="sticky left-0 bg-panel px-2 py-1.5 text-left font-medium">{name}</td>
      <td className="px-2 py-1.5">{formatPrice(price)}</td>
      <td className="px-2 py-1.5">{pct(implied)}</td>
      <td className="px-2 py-1.5 font-semibold">{model ? pct(model.win) : "—"}</td>
      <td className="px-2 py-1.5 text-mute">{model ? pct(model.push) : "—"}</td>
      <td className="px-2 py-1.5 text-mute">{fair !== null ? fair.toFixed(2) : "—"}</td>
      <td className={`px-2 py-1.5 font-semibold ${ev === null ? "" : value ? "text-good" : "text-bad"}`}>
        {ev === null ? "—" : `${ev > 0 ? "+" : ""}${(ev * 100).toFixed(1)}%`}
      </td>
    </tr>
  );
}

function MarketCard({ m, d }: { m: MarketProbability; d: MatchDetail }) {
  const ah = isHandicap(m.market);
  const o = d.odds.data?.find((x) => x.companyId === m.companyId && x.market === m.market) ?? null;
  const lineText = m.line === null ? "—" : ah ? formatLine(displayHandicap(m.line)) : formatTotal(m.line);
  const best = [m.evA, m.evB].filter((x): x is number => x !== null);
  const hasValue = best.some((x) => x > 0);
  return (
    <div className="rounded-lg border border-line">
      <div className="flex flex-wrap items-center gap-2 border-b border-line px-3 py-2">
        <span className="text-sm font-semibold">{MARKET_LABELS[m.market]}</span>
        <span className="tabular text-sm">{lineText}</span>
        {m.companyId !== null && <span className="text-xs text-mute">{COMPANIES[m.companyId]}</span>}
        {hasValue && <Badge tone="good">có giá trị theo mô hình</Badge>}
      </div>
      {m.line === null ? (
        <div className="p-3">
          <Missing reason={m.warning} />
        </div>
      ) : (
        <>
          <div className="overflow-x-auto" data-no-swipe>
            <table className="tabular-nums w-full min-w-[480px] text-sm">
              <thead className="text-[11px] text-mute">
                <tr>
                  <th className="sticky left-0 bg-panel px-2 py-1.5 text-left font-medium">Cửa</th>
                  <th className="px-2 py-1.5 font-medium">Giá</th>
                  <th className="px-2 py-1.5 font-medium">Thị trường</th>
                  <th className="px-2 py-1.5 font-medium">Mô hình thắng</th>
                  <th className="px-2 py-1.5 font-medium">Hòa tiền</th>
                  <th className="px-2 py-1.5 font-medium">Giá hòa vốn</th>
                  <th className="px-2 py-1.5 font-medium">EV</th>
                </tr>
              </thead>
              <tbody>
                <SideRow name={ah ? "Chủ" : "Tài"} price={o?.priceA ?? null} implied={m.impliedA} model={m.modelA} ev={m.evA} />
                <SideRow name={ah ? "Khách" : "Xỉu"} price={o?.priceB ?? null} implied={m.impliedB} model={m.modelB} ev={m.evB} />
              </tbody>
            </table>
          </div>
          {m.warning && <p className="px-3 pb-2 text-xs text-mute">Mô hình: {m.warning}</p>}
        </>
      )}
    </div>
  );
}

export function ProbabilityTab({ d }: { d: MatchDetail }) {
  const p = d.probabilities;
  const o = p.outcomes;
  const m = d.match;
  return (
    <div className="space-y-5">
      <p className="text-xs text-mute">
        Tính bằng code, không gọi AI. Mô hình Poisson nền từ xG/bàn thắng 5 trận gần nhất cùng giải; cần đủ mẫu chấm lại trước khi tin.
      </p>

      {p.warnings.length > 0 && (
        <ul className="space-y-1 rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">
          {p.warnings.map((w) => (
            <li key={w}>• {w}</li>
          ))}
        </ul>
      )}

      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-4">
        <Box label={`Bàn kỳ vọng ${m.home_name}`} v={num(p.lambdaHome)} />
        <Box label={`Bàn kỳ vọng ${m.away_name}`} v={num(p.lambdaAway)} />
        <Box label="Tổng bàn kỳ vọng" v={p.lambdaHome !== null && p.lambdaAway !== null ? num(p.lambdaHome + p.lambdaAway) : "—"} />
        <Box label="Tổng góc kỳ vọng" v={o?.cornersTotal != null ? num(o.cornersTotal, 1) : p.cornersHome !== null && p.cornersAway !== null ? num(p.cornersHome + p.cornersAway, 1) : "—"} />
      </div>

      {o ? (
        <div className="grid gap-5 lg:grid-cols-2">
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Kết quả trận</h3>
            <Bar label="Chủ thắng" p={o.home} strong={o.home >= o.draw && o.home >= o.away} />
            <Bar label="Hòa" p={o.draw} strong={o.draw > o.home && o.draw >= o.away} />
            <Bar label="Khách thắng" p={o.away} strong={o.away > o.home && o.away > o.draw} />
            <Bar label="Hai đội ghi" p={o.btts} />
          </div>
          <div className="space-y-2">
            <h3 className="text-sm font-semibold">Tổng số bàn</h3>
            {o.totalGoals.map((x, i) => (
              <Bar key={i} label={i === o.totalGoals.length - 1 ? `≥ ${i} bàn` : `${i} bàn`} p={x} />
            ))}
          </div>
          <div className="lg:col-span-2">
            <h3 className="mb-2 text-sm font-semibold">Tỷ số dễ xảy ra nhất</h3>
            <div className="flex flex-wrap gap-2">
              {o.topScores.map((s) => (
                <span key={`${s.home}-${s.away}`} className="tabular rounded-lg bg-panel-2 px-3 py-1.5 text-sm">
                  <b>
                    {s.home}-{s.away}
                  </b>{" "}
                  <span className="text-mute">{pct(s.p)}</span>
                </span>
              ))}
            </div>
          </div>
        </div>
      ) : (
        <Missing reason="Chưa đủ số liệu để tính số bàn kỳ vọng. Bấm Nạp bù trong Cài đặt để có thêm trận đã lưu." />
      )}

      <div className="space-y-3">
        <h3 className="text-sm font-semibold">Theo kèo (nhà cái ưu tiên: Bet365 → Pinnacle → Crown)</h3>
        <div className="grid gap-3 xl:grid-cols-2">
          {p.markets.map((x) => (
            <MarketCard key={x.market} m={x} d={d} />
          ))}
        </div>
        <p className="text-[11px] text-mute">
          Thị trường: xác suất đã bỏ lãi nhà cái. Mô hình thắng: tính nửa thắng là 0,5. Giá hòa vốn: giá Hồng Kông tối thiểu để EV ≥ 0. EV: lợi nhuận kỳ vọng trên 1 đơn vị với giá hiện tại.
        </p>
      </div>
    </div>
  );
}

function Box({ label, v }: { label: string; v: string }) {
  return (
    <div className="rounded-lg bg-panel-2 px-3 py-2">
      <div className="truncate text-[11px] text-mute">{label}</div>
      <div className="tabular text-lg font-semibold">{v}</div>
    </div>
  );
}
