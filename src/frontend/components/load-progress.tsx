"use client";

/** Thanh tiến độ và nhật ký của việc tải tay. */
export function LoadProgress({
  running,
  done,
  total,
  current,
  log,
  maxLog = 8,
}: {
  running: boolean;
  done: number;
  total: number;
  current: string | null;
  log: { ok: boolean; text: string }[];
  maxLog?: number;
}) {
  if (!running && log.length === 0) return null;
  return (
    <div className="space-y-1.5 rounded-lg border border-line bg-panel-2 p-2.5 text-xs">
      {total > 0 && (
        <div className="h-1.5 overflow-hidden rounded-full bg-bg">
          <div className="h-full bg-accent transition-all" style={{ width: `${(done / total) * 100}%` }} />
        </div>
      )}
      {current && <div className="text-ink">{current}</div>}
      {!running && total > 0 && <div className="text-mute">Xong {done}/{total} bước.</div>}
      <ul className="max-h-40 space-y-0.5 overflow-y-auto">
        {log.slice(-maxLog).map((l, i) => (
          <li key={i} className={l.ok ? "text-mute" : "text-bad"}>
            {l.ok ? "✓" : "✗"} {l.text}
          </li>
        ))}
      </ul>
    </div>
  );
}
