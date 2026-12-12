"use client";
import type { FormMatch, InjuryItem, MatchDetail, TeamForm, TeamStatsSummary } from "@/shared/types";
import { NA } from "@/shared/constants";
import { num, vnDateTime } from "../../lib/format";
import { Badge, DataTable, Missing } from "../../components";

// ------------------------------------------------------------------ Phong độ

function Outcome({ o }: { o: FormMatch["outcome"] }) {
  if (!o) return <Badge>?</Badge>;
  return <Badge tone={o === "W" ? "good" : o === "L" ? "bad" : "warn"}>{o === "W" ? "T" : o === "L" ? "B" : "H"}</Badge>;
}

function FormList({ list }: { list: FormMatch[] }) {
  if (!list.length) return <p className="text-xs text-mute">{NA}</p>;
  return (
    <ul className="divide-y divide-line text-sm">
      {list.map((m, i) => (
        <li key={m.matchId ?? i} className="flex items-center gap-2 py-1.5">
          <Outcome o={m.outcome} />
          <span className="w-12 shrink-0 text-xs text-mute">{m.time ? vnDateTime(m.time).slice(0, 5) : ""}</span>
          <span className="w-14 shrink-0 truncate text-xs text-mute">{m.league}</span>
          <span className="min-w-0 flex-1 truncate">
            {m.homeName} <b className="tabular">{m.homeScore ?? "?"}-{m.awayScore ?? "?"}</b> {m.awayName}
          </span>
        </li>
      ))}
    </ul>
  );
}

function TeamFormCard({ f }: { f: TeamForm }) {
  return (
    <div className="space-y-2">
      <h3 className="font-semibold">{f.teamName}</h3>
      <div>
        <div className="mb-1 text-xs text-mute">Cùng giải (5 trận gần nhất)</div>
        <FormList list={f.league} />
      </div>
      <div>
        <div className="mb-1 text-xs text-mute">Cúp / giải khác</div>
        <FormList list={f.other} />
      </div>
    </div>
  );
}

export function FormTab({ d }: { d: MatchDetail }) {
  if (!d.form.data) return <Missing reason={d.form.missing} />;
  return (
    <div className="grid gap-5 lg:grid-cols-2">
      <TeamFormCard f={d.form.data.home} />
      <TeamFormCard f={d.form.data.away} />
      <p className="text-[11px] text-mute lg:col-span-2">Tỷ số đọc từ các số không nhãn của iSports (hai số đầu), cần đối chiếu thêm.</p>
    </div>
  );
}

// ------------------------------------------------------------------ Chỉ số

const ROWS: [keyof TeamStatsSummary, string, number][] = [
  ["xg", "xG", 2],
  ["xga", "xGA", 2],
  ["xgot", "xGOT", 2],
  ["shots", "Sút", 1],
  ["shotsOn", "Sút trúng đích", 1],
  ["corners", "Phạt góc", 1],
  ["cornersAgainst", "Góc bị đá", 1],
  ["goals", "Bàn thắng", 2],
  ["goalsAgainst", "Bàn thua", 2],
];

export function StatsTab({ d }: { d: MatchDetail }) {
  if (!d.stats.data) return <Missing reason={d.stats.missing} />;
  const { home, away, league, thisMatch } = d.stats.data;
  const cell = (s: TeamStatsSummary, k: keyof TeamStatsSummary, dg: number) =>
    s.matches === 0 ? NA : num(s[k] as number | null, dg);
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-1.5 text-sm font-semibold">Trung bình 5 trận gần nhất cùng giải</h3>
        <table className="tabular-nums w-full text-sm">
          <thead className="text-xs text-mute">
            <tr>
              <th className="py-1 text-left font-medium">Chỉ số</th>
              <th className="py-1 text-right font-medium">{d.match.home_name}</th>
              <th className="py-1 text-right font-medium">{d.match.away_name}</th>
            </tr>
          </thead>
          <tbody>
            {ROWS.map(([k, label, dg]) => (
              <tr key={k} className="border-t border-line">
                <td className="py-1.5 text-mute">{label}</td>
                <td className="py-1.5 text-right">{cell(home, k, dg)}</td>
                <td className="py-1.5 text-right">{cell(away, k, dg)}</td>
              </tr>
            ))}
            <tr className="border-t border-line text-xs text-mute">
              <td className="py-1.5">Số trận</td>
              <td className="py-1.5 text-right">{home.matches}</td>
              <td className="py-1.5 text-right">{away.matches}</td>
            </tr>
          </tbody>
        </table>
        {(home.usedGoalsFallback || away.usedGoalsFallback) && (
          <p className="mt-1 text-xs text-warn">Cảnh báo: dưới 3 trận có xG, mô hình dùng bàn thắng thay xG.</p>
        )}
      </div>
      <div>
        <h3 className="mb-1.5 text-sm font-semibold">Trung bình giải ({league.matches} trận đã lưu)</h3>
        <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
          <Stat label="Bàn chủ / trận" v={num(league.goalsHome)} />
          <Stat label="Bàn khách / trận" v={num(league.goalsAway)} />
          <Stat label="xG mỗi đội" v={num(league.xgPerTeam)} />
          <Stat label="Góc chủ" v={num(league.cornersHome, 1)} />
          <Stat label="Góc khách" v={num(league.cornersAway, 1)} />
        </div>
      </div>
      {thisMatch && (
        <div>
          <h3 className="mb-1.5 text-sm font-semibold">Chỉ số trận này</h3>
          <table className="tabular-nums w-full text-sm">
            <tbody>
              {[
                ["xG", "home_xg", "away_xg"],
                ["xGOT", "home_xgot", "away_xgot"],
                ["Sút", "home_shots", "away_shots"],
                ["Sút trúng", "home_shots_on", "away_shots_on"],
                ["Phạt góc", "home_corners", "away_corners"],
                ["Kiểm soát bóng %", "home_possession", "away_possession"],
                ["Cơ hội lớn", "home_big_chances", "away_big_chances"],
              ].map(([label, h, a]) => (
                <tr key={label} className="border-t border-line">
                  <td className="py-1.5 text-right">{String(thisMatch[h] ?? "—")}</td>
                  <td className="py-1.5 text-center text-xs text-mute">{label}</td>
                  <td className="py-1.5">{String(thisMatch[a] ?? "—")}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}

function Stat({ label, v }: { label: string; v: string }) {
  return (
    <div className="rounded-lg bg-panel-2 px-3 py-2">
      <div className="text-[11px] text-mute">{label}</div>
      <div className="tabular font-semibold">{v}</div>
    </div>
  );
}

// ------------------------------------------------------------------ Đội hình

type Player = { name?: string; number?: number; position?: number; isCaptain?: number | boolean };

function PlayerList({ title, list }: { title: string; list: Player[] | undefined }) {
  if (!Array.isArray(list) || !list.length) return null;
  return (
    <div>
      <div className="mb-1 text-xs text-mute">{title}</div>
      <ul className="space-y-0.5 text-sm">
        {list.map((p, i) => (
          <li key={i} className="flex gap-2">
            <span className="tabular w-6 text-right text-mute">{p.number ?? ""}</span>
            <span>
              {p.name ?? "?"} {p.isCaptain === true || p.isCaptain === 1 ? <Badge tone="accent">C</Badge> : null}
            </span>
          </li>
        ))}
      </ul>
    </div>
  );
}

/** Hiển thị dữ liệu chưa rõ cấu trúc: mảng đối tượng thành bảng, còn lại in JSON gọn. */
export function GenericData({ data }: { data: unknown }) {
  const rows = Array.isArray(data) ? data : data && typeof data === "object" ? Object.values(data).find(Array.isArray) : null;
  if (Array.isArray(rows) && rows.length && typeof rows[0] === "object") {
    const objs = rows as Record<string, unknown>[];
    const columns = [...new Set(objs.flatMap((r) => Object.keys(r).filter((k) => typeof r[k] !== "object")))].slice(0, 10);
    return (
      <DataTable
        table={{ columns, rows: objs.slice(0, 80).map((r) => columns.map((c) => (r[c] === undefined || r[c] === null ? null : String(r[c])))) }}
      />
    );
  }
  return <pre className="max-h-80 overflow-auto rounded-lg bg-panel-2 p-2 text-[11px] text-mute">{JSON.stringify(data, null, 2)}</pre>;
}

export function LineupTab({ d }: { d: MatchDetail }) {
  const raw = d.lineups.data;
  const l = (Array.isArray(raw) ? raw[0] : raw) as Record<string, unknown> | null;
  return (
    <div className="space-y-5">
      <div>
        <h3 className="mb-2 text-sm font-semibold">Đội hình</h3>
        {!l ? (
          <Missing reason={d.lineups.missing} />
        ) : l.homeLineup || l.awayLineup ? (
          <div className="grid gap-4 sm:grid-cols-2">
            <div className="space-y-2">
              <div className="font-semibold">
                {d.match.home_name} <span className="text-xs text-mute">{String(l.homeFormation ?? "")}</span>
              </div>
              <PlayerList title="Đá chính" list={l.homeLineup as Player[]} />
              <PlayerList title="Dự bị" list={l.homeBackup as Player[]} />
            </div>
            <div className="space-y-2">
              <div className="font-semibold">
                {d.match.away_name} <span className="text-xs text-mute">{String(l.awayFormation ?? "")}</span>
              </div>
              <PlayerList title="Đá chính" list={l.awayLineup as Player[]} />
              <PlayerList title="Dự bị" list={l.awayBackup as Player[]} />
            </div>
          </div>
        ) : (
          <GenericData data={raw} />
        )}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Chấn thương, treo giò</h3>
        {d.injuries.data ? <InjuryList list={d.injuries.data} home={d.match.home_name} away={d.match.away_name} /> : <Missing reason={d.injuries.missing} />}
      </div>
    </div>
  );
}

// ------------------------------------------------------------------ Bối cảnh

export function ContextTab({ d }: { d: MatchDetail }) {
  const m = d.match;
  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-2 text-sm sm:grid-cols-3">
        <Stat label="Thứ hạng chủ" v={m.home_rank ?? NA} />
        <Stat label="Thứ hạng khách" v={m.away_rank ?? NA} />
        <Stat label="Thời tiết" v={m.weather ?? NA} />
        <Stat label="Nhiệt độ" v={m.temperature ?? NA} />
        <Stat label="Sân" v={m.neutral ? "Trung lập" : m.location ?? "Sân nhà"} />
        <Stat label="Vòng" v={m.round ?? NA} />
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Bảng xếp hạng</h3>
        {d.standings.data ? <DataTable table={d.standings.data} highlight={[m.home_name, m.away_name]} /> : <Missing reason={d.standings.missing} />}
      </div>
      <div>
        <h3 className="mb-2 text-sm font-semibold">Đối đầu</h3>
        {d.h2h.data ? <FormList list={d.h2h.data} /> : <Missing reason={d.h2h.missing} />}
      </div>
    </div>
  );
}

const INJURY_KIND = {
  injury: { label: "Chấn thương", tone: "bad" },
  suspension: { label: "Treo giò", tone: "warn" },
  other: { label: "Vắng", tone: "mute" },
} as const;

function InjuryList({ list, home, away }: { list: InjuryItem[]; home: string; away: string }) {
  if (list.length === 0) return <p className="text-sm text-mute">Không có cầu thủ nào được ghi nhận chấn thương hay treo giò.</p>;
  const side = (s: "home" | "away", name: string) => {
    const xs = list.filter((x) => x.side === s);
    return (
      <div>
        <div className="mb-1 font-semibold">
          {name} <span className="text-xs text-mute">{xs.length} người</span>
        </div>
        {xs.length === 0 ? (
          <p className="text-sm text-mute">Không có.</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {xs.map((x, i) => (
              <li key={i} className="flex flex-wrap items-center gap-2">
                <Badge tone={INJURY_KIND[x.kind].tone}>{INJURY_KIND[x.kind].label}</Badge>
                <span>{x.name}</span>
                <span className="text-xs text-mute">{x.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </div>
    );
  };
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {side("home", home)}
      {side("away", away)}
    </div>
  );
}
