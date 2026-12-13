"use client";
import { useEffect, useRef, useState } from "react";
import { stepsForDays, useDataLoader } from "../../lib/use-data-loader";
import { JOB_LABELS, type JobName } from "@/shared/constants";
import type { AppSettings } from "@/shared/schemas";
import type { SettingsResponse } from "@/shared/types";
import { api } from "../../lib/api";
import { ago } from "../../lib/format";
import { Badge, Button, Card, ErrorBox, LoadProgress, Toggle } from "../../components";

type Backfill = SettingsResponse["backfill"];
const dm = (d: string) => `${d.slice(8, 10)}/${d.slice(5, 7)}`;

/**
 * Nạp bù chạy ngay trong trình duyệt (không phải đợi việc nền mỗi 2 phút), có tiến trình theo từng ngày.
 * Ngày nạp xong được đánh dấu trên máy chủ, đóng trang giữa chừng thì lần sau bấm "Tiếp tục".
 */
function BackfillPanel({ initial }: { initial: Backfill }) {
  const [bf, setBf] = useState<Backfill>(initial);
  useEffect(() => setBf(initial), [initial]);
  const [active, setActive] = useState<string | null>(null);
  const [failed, setFailed] = useState<Set<string>>(new Set());
  const [err, setErr] = useState<string | null>(null);
  const loader = useDataLoader();
  // Ngày có bước lỗi trong lần chạy này (ref để đọc ngay trong callback, không chờ render).
  const failedRef = useRef<Set<string>>(new Set());

  async function start(fresh: boolean) {
    setErr(null);
    setFailed(new Set());
    failedRef.current = new Set();
    let state = bf;
    try {
      // Đọc lại trạng thái mới nhất trên máy chủ: trang có thể đang giữ số liệu cũ (mở từ trước khi nạp).
      if (!fresh) state = (await api<SettingsResponse>("/api/settings")).backfill;
      setBf(state);
      if (!fresh && state.queue.length === 0) return; // đã nạp xong hết
      if (fresh) {
        state = await api<Backfill>("/api/settings/jobs", { method: "POST", json: { action: "backfill" } });
        setBf(state);
      }
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi");
      return;
    }
    await loader.run(
      stepsForDays(state.queue),
      async (s) => {
        // Xong phần chỉ số (bước cuối của một ngày) thì đánh dấu ngày đó.
        if (s.kind !== "stats" || failedRef.current.has(s.date)) return;
        setBf(await api<Backfill>("/api/settings/jobs", { method: "POST", json: { action: "backfill-done", date: s.date } }));
      },
      {
        onStepStart: (s) => setActive(s.date),
        onStepError: (s) => {
          failedRef.current.add(s.date);
          setFailed(new Set(failedRef.current));
        },
        shouldSkip: (s) => s.kind === "stats" && failedRef.current.has(s.date),
      },
    );
    setActive(null);
  }

  const days = [...bf.done, ...bf.queue].sort();
  const doneSet = new Set(bf.done);
  const totalDays = days.length;
  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        {loader.running ? (
          <Button variant="danger" onClick={loader.stop}>
            Dừng sau bước hiện tại
          </Button>
        ) : bf.queue.length > 0 ? (
          <>
            <Button variant="primary" onClick={() => start(false)}>
              Tiếp tục nạp ({bf.queue.length} ngày còn lại)
            </Button>
            <Button variant="ghost" size="sm" onClick={() => confirm("Nạp lại từ đầu 30 ngày?") && start(true)}>
              Nạp lại từ đầu
            </Button>
          </>
        ) : (
          <Button variant="primary" onClick={() => confirm("Nạp bù 30 ngày cũ? Tốn khoảng 60 lượt iSports, mất khoảng 30–40 phút.") && start(true)}>
            Nạp bù 30 ngày
          </Button>
        )}
        <span className="text-xs text-mute">
          {totalDays ? `Đã xong ${bf.done.length}/${totalDays} ngày.` : "Chưa nạp bù."} Mỗi ngày: lịch trận (kèm tỷ số, góc) rồi chỉ số (xG, sút). Giữ trang
          mở trong lúc nạp.
        </span>
      </div>
      {totalDays > 0 && (
        <div className="flex flex-wrap gap-1">
          {days.map((d) => {
            const cls =
              active === d && loader.running
                ? "animate-pulse border-accent bg-accent/20 text-ink"
                : doneSet.has(d)
                  ? "border-good/50 bg-good/15 text-good"
                  : failed.has(d)
                    ? "border-bad/60 bg-bad/10 text-bad"
                    : "border-line text-mute";
            return (
              <span
                key={d}
                title={doneSet.has(d) ? "Đã nạp" : failed.has(d) ? "Lỗi, sẽ thử lại khi bấm Tiếp tục" : "Chưa nạp"}
                className={`tabular rounded border px-1.5 py-0.5 text-[11px] ${cls}`}
              >
                {dm(d)}
              </span>
            );
          })}
        </div>
      )}
      <LoadProgress {...loader} maxLog={10} />
      {err && <ErrorBox message={err} />}
    </div>
  );
}

export function JobsSection({
  data,
  onSave,
  reload,
}: {
  data: SettingsResponse;
  onSave: (p: Partial<AppSettings>) => Promise<void>;
  reload: () => void;
}) {
  const [busy, setBusy] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  // Công tắc đổi ngay khi bấm; lưu xong (hoặc lỗi) thì bỏ giá trị tạm này.
  const [pending, setPending] = useState<Record<string, boolean>>({});

  async function toggle(key: string, v: boolean, patch: Partial<AppSettings>) {
    setErr(null);
    setPending((p) => ({ ...p, [key]: v }));
    try {
      await onSave(patch);
    } catch (e) {
      setErr(`Không lưu được: ${e instanceof Error ? e.message : "lỗi"}`);
    } finally {
      setPending(({ [key]: _, ...rest }) => rest);
    }
  }

  async function runJob(job: string) {
    setBusy(job);
    setErr(null);
    setNote(null);
    const name = JOB_LABELS[job as JobName] ?? job;
    const t0 = Date.now();
    try {
      const r = await api<{ ok?: boolean; idle?: boolean; skipped?: boolean; reason?: string }>("/api/settings/jobs", {
        method: "POST",
        json: { action: "run", job },
      });
      const secs = ((Date.now() - t0) / 1000).toFixed(0);
      setNote(r.idle ? `${name}: không có gì để chạy.` : r.skipped ? `${name}: bỏ qua (${r.reason ?? "đang tắt"}).` : `${name}: chạy xong sau ${secs} giây.`);
    } catch (e) {
      setErr(`${name} lỗi: ${e instanceof Error ? e.message : "lỗi"}`);
    } finally {
      setBusy(null);
      reload();
    }
  }

  return (
    <Card title="Việc nền">
      <ul className="divide-y divide-line text-sm">
        {data.jobs.map((j) => (
          <li key={j.job} className="flex flex-wrap items-center gap-2 py-2.5">
            <Toggle checked={pending[j.job] ?? j.enabled} onChange={(v) => toggle(j.job, v, { jobsEnabled: { [j.job]: v } })} />
            <span className="min-w-0 flex-1">
              {JOB_LABELS[j.job as JobName]}
              <span className="block text-xs text-mute">
                Lần cuối: {ago(j.lastRun)}{" "}
                {j.lastOk === true && <Badge tone="good">ok</Badge>}
                {j.lastOk === false && <Badge tone="bad">lỗi</Badge>}
                {j.consecutiveFailures >= 3 && <Badge tone="bad">lỗi {j.consecutiveFailures} lần liền</Badge>}
              </span>
              {j.lastError && <span className="block truncate text-xs text-bad">{j.lastError}</span>}
            </span>
            <Button size="sm" loading={busy === j.job} disabled={busy !== null && busy !== j.job} onClick={() => runJob(j.job)}>
              Chạy ngay
            </Button>
          </li>
        ))}
      </ul>
      <div className="mt-3 space-y-3 border-t border-line pt-3 text-sm">
        <BackfillPanel initial={data.backfill} />
        <Toggle
          checked={pending.cornerOdds ?? data.settings.cornerOddsForStarred}
          onChange={(v) => toggle("cornerOdds", v, { cornerOddsForStarred: v })}
          label="Ghi kèo góc cho trận giải gắn sao (24 giờ tới)"
        />
        <p className="text-xs text-mute">
          Dung lượng database: {data.dbSizeMb !== null ? `${data.dbSizeMb.toFixed(0)} MB / 500 MB` : "chưa đo (việc dọn dữ liệu chạy mỗi ngày)"}
        </p>
        <p className="text-xs text-mute">Nguồn thể thao: iSports. Thêm nguồn khác sau này qua một lớp chuyển đổi riêng.</p>
      </div>
      {note && <p className="mt-2 text-xs text-good">{note}</p>}
      {err && (
        <div className="mt-2">
          <ErrorBox message={err} />
        </div>
      )}
    </Card>
  );
}
