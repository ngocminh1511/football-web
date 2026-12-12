"use client";
import { useCallback, useRef, useState } from "react";
import { api } from "./api";
import { addDays } from "@/shared/time";

export interface LoadStep {
  kind: "schedule" | "stats";
  /** Ngày theo GMT+0 (iSports). */
  date: string;
}

interface LoadResult {
  kind: string;
  date: string;
  total?: number;
  written?: number;
  received?: number;
  skipped?: string;
}

/**
 * Các bước tải cho khoảng ngày giờ Việt Nam [from, to].
 * Một ngày giờ Việt Nam trải qua hai ngày GMT+0 (D-1 từ 17h và D đến 17h), nên lấy từ from-1 đến to.
 * Chỉ số chỉ lấy cho ngày đã qua hoặc hôm nay.
 */
export function stepsForRange(from: string, to: string, opts: { schedule: boolean; stats: boolean }): LoadStep[] {
  const today = new Date().toISOString().slice(0, 10);
  const steps: LoadStep[] = [];
  for (let d = addDays(from, -1); d <= to; d = addDays(d, 1)) {
    if (opts.schedule) steps.push({ kind: "schedule", date: d });
    if (opts.stats && d <= today) steps.push({ kind: "stats", date: d });
  }
  return steps;
}

/** Các bước cho danh sách ngày GMT+0 (nạp bù): mỗi ngày lịch rồi chỉ số, ngày gần nhất trước (có ích nhất nếu giữa chừng hết lượt). */
export function stepsForDays(dates: string[]): LoadStep[] {
  return [...dates].sort().reverse().flatMap((date) => [
    { kind: "schedule" as const, date },
    { kind: "stats" as const, date },
  ]);
}

const KIND_LABEL = { schedule: "lịch", stats: "chỉ số" } as const;
const fmt = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

function describe(r: LoadResult): string {
  if (r.skipped) return `${KIND_LABEL[r.kind as LoadStep["kind"]]} ${fmt(r.date)}: bỏ qua (${r.skipped})`;
  if (r.kind === "schedule") return `Lịch ${fmt(r.date)}: ${r.total ?? 0} trận, ghi ${r.written ?? 0}`;
  return `Chỉ số ${fmt(r.date)}: nhận ${r.received ?? 0}, ghi ${r.written ?? 0}`;
}

/** Chạy lần lượt các bước tải tay (máy chủ tự chờ giới hạn gọi giữa các lần). */
export function useDataLoader() {
  const [running, setRunning] = useState(false);
  const [done, setDone] = useState(0);
  const [total, setTotal] = useState(0);
  const [current, setCurrent] = useState<string | null>(null);
  const [log, setLog] = useState<{ ok: boolean; text: string }[]>([]);
  const stopRef = useRef(false);

  const run = useCallback(
    async (
      steps: LoadStep[],
      onStepDone?: (step: LoadStep) => void | Promise<void>,
      hooks?: {
        onStepStart?: (step: LoadStep) => void;
        onStepError?: (step: LoadStep) => void;
        /** Trả true để bỏ qua bước (vd. lịch ngày đó lỗi thì không gọi chỉ số, đỡ tốn lượt). */
        shouldSkip?: (step: LoadStep) => boolean;
      },
    ) => {
    stopRef.current = false;
    setRunning(true);
    setDone(0);
    setTotal(steps.length);
    setLog([]);
    for (let i = 0; i < steps.length; i++) {
      if (stopRef.current) {
        setLog((l) => [...l, { ok: false, text: "Đã dừng." }]);
        break;
      }
      const s = steps[i];
      if (hooks?.shouldSkip?.(s)) {
        setLog((l) => [...l, { ok: false, text: `${KIND_LABEL[s.kind]} ${fmt(s.date)}: bỏ qua vì lịch ngày này lỗi` }]);
        setDone(i + 1);
        continue;
      }
      setCurrent(`Đang tải ${KIND_LABEL[s.kind]} ngày ${fmt(s.date)} (${i + 1}/${steps.length})…`);
      hooks?.onStepStart?.(s);
      try {
        const r = await api<LoadResult>("/api/data/load", { method: "POST", json: s });
        setLog((l) => [...l, { ok: true, text: describe(r) }]);
        await onStepDone?.(s);
      } catch (e) {
        const msg = e instanceof Error ? e.message : "lỗi";
        setLog((l) => [...l, { ok: false, text: `${KIND_LABEL[s.kind]} ${fmt(s.date)}: ${msg}` }]);
        setDone(i + 1);
        hooks?.onStepError?.(s);
        // Hết lượt gọi trong ngày thì dừng luôn, các bước sau cũng sẽ lỗi.
        if (msg.includes("hết lượt")) break;
        continue;
      }
      setDone(i + 1);
    }
    setCurrent(null);
    setRunning(false);
    },
    [],
  );

  const stop = useCallback(() => {
    stopRef.current = true;
  }, []);

  return { run, stop, running, done, total, current, log };
}
