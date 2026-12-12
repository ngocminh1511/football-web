"use client";
import { useMemo, useState } from "react";
import type { League } from "@/shared/types";
import { api } from "../../lib/api";
import { Card, inputCls } from "../../components";

/** Gắn sao và xếp ưu tiên giải (ưu tiên cao hiện trước). */
export function LeaguesSection({ leagues: initial }: { leagues: League[] }) {
  const [leagues, setLeagues] = useState(initial);
  const [q, setQ] = useState("");
  const shown = useMemo(() => {
    const s = q.trim().toLowerCase();
    const list = s ? leagues.filter((l) => l.name.toLowerCase().includes(s) || (l.short_name ?? "").toLowerCase().includes(s)) : leagues.filter((l) => l.is_starred);
    return list.slice(0, 100);
  }, [leagues, q]);

  async function update(id: number, patch: Partial<Pick<League, "is_starred" | "priority">>) {
    setLeagues((ls) => ls.map((l) => (l.id === id ? { ...l, ...patch } : l)));
    await api("/api/settings/leagues", { method: "PUT", json: { id, ...patch } }).catch(() => {});
  }

  return (
    <Card title="Giải đấu">
      <input className={inputCls} placeholder={`Tìm trong ${leagues.length} giải để gắn sao…`} value={q} onChange={(e) => setQ(e.target.value)} />
      {!q && <p className="mt-2 text-xs text-mute">Đang hiện các giải gắn sao. Gõ để tìm giải khác.</p>}
      <ul className="mt-2 divide-y divide-line text-sm">
        {shown.map((l) => (
          <li key={l.id} className="flex items-center gap-2 py-2">
            <button onClick={() => update(l.id, { is_starred: !l.is_starred })} className={`text-lg ${l.is_starred ? "text-warn" : "text-line"}`} aria-label="Gắn sao">
              ★
            </button>
            <span className="min-w-0 flex-1 truncate">
              {l.name} {l.short_name && <span className="text-xs text-mute">({l.short_name})</span>}
            </span>
            {l.is_starred && (
              <input
                type="number"
                className={`${inputCls} h-8 w-20`}
                value={l.priority}
                onChange={(e) => setLeagues((ls) => ls.map((x) => (x.id === l.id ? { ...x, priority: Number(e.target.value) } : x)))}
                onBlur={(e) => update(l.id, { priority: Number(e.target.value) || 0 })}
                title="Ưu tiên"
              />
            )}
          </li>
        ))}
      </ul>
    </Card>
  );
}
