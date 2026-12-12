"use client";
import { MARKET_LABELS, SELECTION_LABELS, isHandicap } from "@/shared/constants";
import type { AnalysisSummary } from "@/shared/types";
import { formatLine, formatPrice, formatTotal, num, pct, vnDateTime } from "../../lib/format";
import { Badge, ErrorBox } from "../../components";

function Stars({ n }: { n: number }) {
  return (
    <span className="text-warn" title={`${n}/5`}>
      {"★".repeat(n)}
      <span className="text-line">{"★".repeat(5 - n)}</span>
    </span>
  );
}

export function AnalysisResult({ a }: { a: AnalysisSummary }) {
  const header = (
    <div className="flex flex-wrap items-center gap-1.5 text-xs text-mute">
      <Badge tone="accent">{a.provider === "claude" ? "Claude" : "Gemini"}</Badge>
      <span>{a.model}</span>
      {a.promptName && (
        <span>
          · {a.promptName} v{a.promptVersion}
        </span>
      )}
      <span>· {vnDateTime(a.createdAt)}</span>
    </div>
  );
  if (a.error || !a.output) {
    return (
      <div className="space-y-2">
        {header}
        <ErrorBox message={a.error ?? "Không có kết quả."} />
      </div>
    );
  }
  const probs = a.probabilities;
  return (
    <div className="space-y-3">
      {header}
      <p className="text-sm leading-relaxed">{a.output.summary}</p>
      {probs && probs.lambdaHome !== null && (
        <p className="text-xs text-mute">
          Code tính: bàn kỳ vọng {num(probs.lambdaHome)} – {num(probs.lambdaAway)}
          {probs.cornersHome !== null && <> · góc kỳ vọng {num(probs.cornersHome, 1)} – {num(probs.cornersAway, 1)}</>}
        </p>
      )}
      <div className="space-y-2">
        {a.output.markets.map((x) => {
          const p = probs?.markets.find((m) => m.market === x.market);
          const sideA = x.pick === "home" || x.pick === "over";
          const model = p ? (sideA ? p.modelA : p.modelB) : null;
          const implied = p ? (sideA ? p.impliedA : p.impliedB) : null;
          const ev = p ? (sideA ? p.evA : p.evB) : null;
          const line = x.line === null ? "—" : isHandicap(x.market) ? formatLine(x.line) : formatTotal(x.line);
          return (
            <div key={x.market} className="rounded-lg border border-line p-3">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-semibold">{MARKET_LABELS[x.market]}</span>
                <Badge tone={x.pick === "skip" ? "mute" : "accent"}>{SELECTION_LABELS[x.pick]}</Badge>
                {x.pick !== "skip" && (
                  <span className="tabular text-sm">
                    {line} @ {formatPrice(x.price)}
                  </span>
                )}
                <span className="ml-auto">
                  <Stars n={x.confidence} />
                </span>
              </div>
              {x.pick !== "skip" && p && (
                <div className="mt-1 text-xs text-mute tabular-nums">
                  Code: thị trường {pct(implied)}
                  {model ? (
                    <>
                      {" "}
                      · mô hình thắng {pct(model.win)}, hòa tiền {pct(model.push)} · EV {ev !== null ? ev.toFixed(3) : "—"}
                    </>
                  ) : (
                    <> · mô hình: {p.warning ?? "—"}</>
                  )}
                </div>
              )}
              {x.reasons.length > 0 && (
                <ul className="mt-2 list-disc space-y-0.5 pl-5 text-sm">
                  {x.reasons.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
              {x.risks.length > 0 && (
                <ul className="mt-1 list-disc space-y-0.5 pl-5 text-sm text-warn">
                  {x.risks.map((r, i) => (
                    <li key={i}>{r}</li>
                  ))}
                </ul>
              )}
            </div>
          );
        })}
      </div>
      {a.output.missing_data.length > 0 && (
        <div className="text-xs text-mute">
          <span className="font-semibold">Thiếu dữ liệu:</span> {a.output.missing_data.join("; ")}
        </div>
      )}
    </div>
  );
}
