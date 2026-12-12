"use client";
import type { OddsPoint } from "@/shared/types";
import { displayHandicap, vnDateTime } from "../../lib/format";

/** Biểu đồ bậc thang: mốc (đường đậm) và giá phía A (đường nhạt) theo thời gian. */
export function OddsChart({ title, points, handicap }: { title: string; points: OddsPoint[]; handicap: boolean }) {
  const W = 320;
  const H = 120;
  const P = { l: 34, r: 34, t: 8, b: 18 };
  const t0 = Date.parse(points[0].changedAt);
  const t1 = Math.max(Date.parse(points[points.length - 1].changedAt), t0 + 60_000);
  const lines = points.map((p) => (handicap ? displayHandicap(p.line) : p.line) ?? 0);
  const prices = points.map((p) => p.priceA ?? 0);
  const range = (xs: number[]) => {
    const lo = Math.min(...xs);
    const hi = Math.max(...xs);
    return lo === hi ? [lo - 0.5, hi + 0.5] : [lo, hi];
  };
  const [l0, l1] = range(lines);
  const [p0, p1] = range(prices);
  const x = (t: number) => P.l + ((t - t0) / (t1 - t0)) * (W - P.l - P.r);
  const yL = (v: number) => P.t + (1 - (v - l0) / (l1 - l0)) * (H - P.t - P.b);
  const yP = (v: number) => P.t + (1 - (v - p0) / (p1 - p0)) * (H - P.t - P.b);
  const step = (vals: number[], y: (v: number) => number) =>
    points
      .map((p, i) => {
        const xi = x(Date.parse(p.changedAt));
        const prev = i === 0 ? "" : `H${xi.toFixed(1)}`;
        return i === 0 ? `M${xi.toFixed(1)},${y(vals[i]).toFixed(1)}` : `${prev}V${y(vals[i]).toFixed(1)}`;
      })
      .join("") + `H${(W - P.r).toFixed(1)}`;
  return (
    <figure className="rounded-lg border border-line p-2">
      <figcaption className="mb-1 flex justify-between text-xs">
        <span>{title}</span>
        <span className="text-mute">
          <span className="text-primary">━</span> mốc <span className="text-warn">━</span> giá {handicap ? "chủ" : "tài"}
        </span>
      </figcaption>
      <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={title}>
        <line x1={P.l} x2={W - P.r} y1={H - P.b} y2={H - P.b} stroke="var(--color-line)" />
        <path d={step(prices, yP)} fill="none" stroke="var(--color-warn)" strokeWidth="1.2" opacity="0.8" />
        <path d={step(lines, yL)} fill="none" stroke="var(--color-accent)" strokeWidth="2" />
        <text x={2} y={yL(l1) + 4} fontSize="9" fill="var(--color-accent)">{l1}</text>
        <text x={2} y={yL(l0) + 4} fontSize="9" fill="var(--color-accent)">{l0}</text>
        <text x={W - P.r + 3} y={yP(p1) + 4} fontSize="9" fill="var(--color-warn)">{p1.toFixed(2)}</text>
        <text x={W - P.r + 3} y={yP(p0) + 4} fontSize="9" fill="var(--color-warn)">{p0.toFixed(2)}</text>
        <text x={P.l} y={H - 4} fontSize="9" fill="var(--color-mute)">{vnDateTime(points[0].changedAt)}</text>
        <text x={W - P.r} y={H - 4} fontSize="9" fill="var(--color-mute)" textAnchor="end">
          {vnDateTime(points[points.length - 1].changedAt)}
        </text>
      </svg>
    </figure>
  );
}
