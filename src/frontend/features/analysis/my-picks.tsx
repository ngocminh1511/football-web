"use client";
import { useState } from "react";
import { MARKET_LABELS, MARKETS, COMPANY_IDS, SELECTION_LABELS, isHandicap, type Market, type Selection } from "@/shared/constants";
import type { OddsLine, PickRow } from "@/shared/types";
import { api } from "../../lib/api";
import { displayHandicap, formatLine, formatPrice, formatTotal } from "../../lib/format";
import { Badge, Button, ErrorBox, inputCls } from "../../components";

function mainLine(odds: OddsLine[], market: Market): OddsLine | null {
  for (const id of COMPANY_IDS) {
    const o = odds.find((x) => x.companyId === id && x.market === market && x.line !== null);
    if (o) return o;
  }
  return null;
}

function PickEditor({
  matchId,
  market,
  current,
  odds,
  locked,
  onSaved,
}: {
  matchId: number;
  market: Market;
  current: PickRow | undefined;
  odds: OddsLine[];
  locked: boolean;
  onSaved: () => void;
}) {
  const ah = isHandicap(market);
  const main = mainLine(odds, market);
  const shownLine = (l: number | null) => (l === null ? null : ah ? displayHandicap(l) : l);
  const [sel, setSel] = useState<Selection | null>(current?.selection ?? null);
  const [line, setLine] = useState<string>(String(shownLine(current ? current.line : main?.line ?? null) ?? ""));
  const [price, setPrice] = useState<string>(String(current?.price ?? ""));
  const [note, setNote] = useState(current?.note ?? "");
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const options: Selection[] = ah ? ["home", "away"] : ["over", "under"];

  const choose = (s: Selection) => {
    setSel(s);
    if (!current && main) {
      setLine(String(shownLine(main.line)));
      setPrice(String((s === "home" || s === "over" ? main.priceA : main.priceB) ?? ""));
    }
  };

  async function save(clear = false) {
    setSaving(true);
    setError(null);
    try {
      await api(`/api/matches/${matchId}/picks`, {
        method: "POST",
        json: clear
          ? { market, selection: null }
          : { market, selection: sel, line: Number(line), price: Number(price), note: note || undefined },
      });
      if (clear) setSel(null);
      onSaved();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setSaving(false);
    }
  }

  const result = current?.result;
  return (
    <div className="rounded-lg border border-line p-3">
      <div className="mb-2 flex items-center gap-2">
        <span className="text-sm font-semibold">{MARKET_LABELS[market]}</span>
        {main && (
          <span className="tabular text-xs text-mute">
            {ah ? formatLine(displayHandicap(main.line)) : formatTotal(main.line)} · {formatPrice(main.priceA)} / {formatPrice(main.priceB)}
          </span>
        )}
        {result && <Badge tone={result.includes("win") ? "good" : result.includes("lose") ? "bad" : "mute"}>{result}</Badge>}
        {locked && <Badge>Đã khóa</Badge>}
      </div>
      <div className="flex flex-wrap items-end gap-2">
        {options.map((o) => (
          <button
            key={o}
            disabled={locked}
            onClick={() => choose(o)}
            className={`h-9 rounded-lg px-3 text-sm ${sel === o ? "bg-accent font-semibold text-on-accent" : "bg-panel-2 text-mute"} disabled:opacity-60`}
          >
            {SELECTION_LABELS[o]}
          </button>
        ))}
        <input
          className={`${inputCls} h-9 w-20`}
          disabled={locked}
          inputMode="decimal"
          value={line}
          onChange={(e) => setLine(e.target.value)}
          placeholder={ah ? "Mốc chủ" : "Mốc"}
          aria-label="Mốc"
        />
        <input
          className={`${inputCls} h-9 w-20`}
          disabled={locked}
          inputMode="decimal"
          value={price}
          onChange={(e) => setPrice(e.target.value)}
          placeholder="Giá"
          aria-label="Giá"
        />
      </div>
      <input
        className={`${inputCls} mt-2 h-9`}
        disabled={locked}
        value={note}
        onChange={(e) => setNote(e.target.value)}
        placeholder="Ghi chú (tùy chọn)"
      />
      {error && <div className="mt-2"><ErrorBox message={error} /></div>}
      {!locked && (
        <div className="mt-2 flex gap-2">
          <Button size="sm" variant="primary" disabled={!sel || !line || !price} loading={saving} onClick={() => save()}>
            Lưu
          </Button>
          {current && (
            <Button size="sm" variant="ghost" onClick={() => save(true)}>
              Xóa
            </Button>
          )}
        </div>
      )}
      {ah && <p className="mt-1 text-[11px] text-mute">Mốc theo góc nhìn đội chủ: số âm là chủ chấp.</p>}
    </div>
  );
}

export function MyPicks({
  matchId,
  picks,
  odds,
  locked,
  onSaved,
}: {
  matchId: number;
  picks: PickRow[];
  odds: OddsLine[];
  locked: boolean;
  onSaved: () => void;
}) {
  return (
    <div className="grid gap-3 lg:grid-cols-2">
      {MARKETS.map((m) => (
        <PickEditor
          key={`${m}:${picks.find((p) => p.market === m)?.id ?? "new"}`}
          matchId={matchId}
          market={m}
          current={picks.find((p) => p.market === m)}
          odds={odds}
          locked={locked}
          onSaved={onSaved}
        />
      ))}
    </div>
  );
}
