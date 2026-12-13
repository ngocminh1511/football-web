"use client";
import { useMemo, useState } from "react";
import type { League } from "@/shared/types";
import { api } from "../../lib/api";
import { Card, ErrorBox, inputCls } from "../../components";

type Patch = Partial<Pick<League, "is_starred" | "priority">>;

/**
 * Gắn sao và xếp ưu tiên giải (ưu tiên cao hiện trước).
 * Danh sách giải do trang Cài đặt giữ (onChange), để mục Prompt và số "giải gắn sao" luôn khớp.
 */
export function LeaguesSection({ leagues, onChange }: { leagues: League[]; onChange: (fn: (ls: League[]) => League[]) => void }) {
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? leagues.filter((l) => l.name.toLowerCase().includes(s) || (l.short_name ?? "").toLowerCase().includes(s)) : leagues.filter((l) => l.is_starred);
    return list.slice(0, 100);
  }, [leagues, q]);

  const patchLocal = (id: number, patch: Patch) => onChange((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));

  /** Đổi ngay trên giao diện; máy chủ báo lỗi thì trả lại giá trị cũ và hiện lỗi. */
  async function update(id: number, patch: Patch, before: Patch) {
    setErr(null);
    patchLocal(id, patch);
    try {
      await api("/api/settings/leagues", { method: "PUT", json: { id, ...patch } });
    } catch (e) {
      patchLocal(id, before);
      setErr(`Không lưu được: ${e instanceof Error ? e.message : "lỗi"}`);
    }
  }

  return (
    <Card title="Giải đấu">
      <input className={inputCls} placeholder={`Tìm trong ${leagues.length} giải để gắn sao…`} value={q} onChange={(e) => setQ(e.target.value)} />
      {!q && <p className="mt-2 text-xs text-mute">Đang hiện các giải gắn sao. Gõ để tìm giải khác.</p>}
      {err && (
        <div className="mt-2">
          <ErrorBox message={err} />
        </div>
      )}
      <ul className="mt-2 divide-y divide-line text-sm">
        {shown.map((l) => (
          <li key={l.id} className="flex items-center gap-2 py-2">
            <button
              onClick={() => update(l.id, { is_starred: !l.is_starred }, { is_starred: l.is_starred })}
              className={`text-lg ${l.is_starred ? "text-warn" : "text-line"}`}
              aria-label="Gắn sao"
            >
              ★
            </button>
            <span className="min-w-0 flex-1 truncate">
              {l.name} {l.short_name && <span className="text-xs text-mute">({l.short_name})</span>}
            </span>
            {l.is_starred && <PriorityInput value={l.priority} onCommit={(v) => update(l.id, { priority: v }, { priority: l.priority })} />}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** Ô ưu tiên: gõ tự do, rời ô mới lưu. */
function PriorityInput({ value, onCommit }: { value: number; onCommit: (v: number) => void }) {
  const [text, setText] = useState(String(value));
  const [last, setLast] = useState(value);
  if (value !== last) {
    setLast(value);
    setText(String(value));
  }
  return (
    <input
      type="number"
      className={`${inputCls} h-8 w-20`}
      value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        const v = Number(text) || 0;
        setText(String(v));
        if (v !== value) onCommit(v);
      }}
      title="Ưu tiên"
    />
  );
}
