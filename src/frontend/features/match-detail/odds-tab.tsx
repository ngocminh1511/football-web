"use client";
import { MARKET_LABELS, MARKETS, COMPANIES, isHandicap, type Market } from "@/shared/constants";
import type { OddsLine, OddsPoint, Section } from "@/shared/types";
import { displayHandicap, formatLine, formatPrice, formatTotal, vnDateTime } from "../../lib/format";
import { Missing } from "../../components";
import { OddsChart } from "./odds-chart";

const showLine = (m: Market, l: number | null) => (isHandicap(m) ? formatLine(displayHandicap(l)) : formatTotal(l));

function MarketTable({ market, rows }: { market: Market; rows: OddsLine[] }) {
  const ah = isHandicap(market);
  const corners = market.endsWith("corners");
  const [a, b] = ah ? ["Chủ", "Khách"] : ["Tài", "Xỉu"];
  return (
    <div>
      <h3 className="mb-1.5 text-sm font-semibold">
        {MARKET_LABELS[market]} {corners && <span className="text-xs font-normal text-mute">(chỉ giá hiện tại)</span>}
      </h3>
      {rows.length === 0 ? (
        <Missing />
      ) : (
        // Điện thoại: cuộn ngang, cột nhà cái đứng yên.
        <div className="overflow-x-auto rounded-lg border border-line" data-no-swipe>
          <table className="tabular-nums w-full min-w-[460px] text-sm">
            <thead className="bg-panel-2 text-xs text-mute">
              <tr>
                <th className="sticky left-0 bg-panel-2 px-2 py-1.5 text-left font-medium">Nhà cái</th>
                <th className="px-2 py-1.5 font-medium">{ah ? "Mốc (chủ)" : "Mốc"}</th>
                <th className="px-2 py-1.5 font-medium">{a}</th>
                <th className="px-2 py-1.5 font-medium">{b}</th>
                {!corners && (
                  <>
                    <th className="px-2 py-1.5 font-medium">Mở cửa</th>
                    <th className="px-2 py-1.5 font-medium">{a} mở</th>
                    <th className="px-2 py-1.5 font-medium">{b} mở</th>
                  </>
                )}
                <th className="px-2 py-1.5 font-medium">Đổi lúc</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((o) => (
                <tr key={o.companyId} className="border-t border-line text-center">
                  <td className="sticky left-0 bg-panel px-2 py-1.5 text-left">{o.company}</td>
                  <td className="px-2 py-1.5 font-semibold">{showLine(market, o.line)}</td>
                  <td className="px-2 py-1.5">{formatPrice(o.priceA)}</td>
                  <td className="px-2 py-1.5">{formatPrice(o.priceB)}</td>
                  {!corners && (
                    <>
                      <td className="px-2 py-1.5 text-mute">{showLine(market, o.openLine)}</td>
                      <td className="px-2 py-1.5 text-mute">{formatPrice(o.openPriceA)}</td>
                      <td className="px-2 py-1.5 text-mute">{formatPrice(o.openPriceB)}</td>
                    </>
                  )}
                  <td className="whitespace-nowrap px-2 py-1.5 text-xs text-mute">{o.changedAt ? vnDateTime(o.changedAt) : "—"}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

export function OddsTab({ odds, history, pinned, live = false }: { odds: Section<OddsLine[]>; history: OddsPoint[]; pinned: boolean; live?: boolean }) {
  return (
    <div className="space-y-5">
      {live && odds.data && (
        <p className="rounded-lg border border-good/30 bg-good-container/30 px-3 py-2 text-xs text-good">
          Trận đang đá: cột Mốc / giá là kèo trong trận; cột Mở cửa là kèo mở trước trận.
        </p>
      )}
      {odds.missing && odds.data && <p className="text-xs text-warn">Một phần lỗi: {odds.missing}</p>}
      {!odds.data ? (
        <Missing reason={odds.missing} />
      ) : (
        MARKETS.map((m) => <MarketTable key={m} market={m} rows={odds.data!.filter((o) => o.market === m)} />)
      )}
      <div>
        <h3 className="mb-1.5 text-sm font-semibold">Biến động kèo</h3>
        {!pinned ? (
          <p className="text-xs text-mute">Theo dõi trận (☆) để ghi và xem biểu đồ biến động (việc nền ghi kèo mỗi 5 phút).</p>
        ) : history.length < 2 ? (
          <p className="text-xs text-mute">Chưa đủ dữ liệu biến động.</p>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {MARKETS.map((m) => {
              const pts = history.filter((h) => h.market === m);
              const company = [8, 47, 3].find((c) => pts.some((p) => p.companyId === c));
              if (!company) return null;
              return (
                <OddsChart
                  key={m}
                  title={`${MARKET_LABELS[m]} · ${COMPANIES[company]}`}
                  points={pts.filter((p) => p.companyId === company)}
                  handicap={isHandicap(m)}
                />
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
