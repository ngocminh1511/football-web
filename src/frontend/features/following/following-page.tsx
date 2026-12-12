"use client";
import Link from "next/link";
import { statusGroup } from "@/shared/constants";
import type { FollowingResponse, MatchListItem } from "@/shared/types";
import { api } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import { vnDate, vnTime } from "../../lib/format";
import { ErrorBox, PageHeader, SettingsLink, Spinner, StarToggle } from "../../components";
import { longDate } from "../matches/date-strip";
import { StatusText } from "../matches/match-list";

function Row({ m, onUnfollow }: { m: MatchListItem; onUnfollow: (m: MatchListItem) => void }) {
  const g = statusGroup(m.status);
  const done = g === "finished" || g === "other";
  const score = m.home_score !== null && m.away_score !== null;
  return (
    <div className="flex items-center gap-3 border-t border-line px-4 py-2.5 text-[13px] first:border-t-0">
      <span className="tabular w-11 shrink-0 text-xs font-semibold">{g === "upcoming" ? vnTime(m.kickoff_utc) : <StatusText m={m} />}</span>
      <Link href={`/matches/${m.id}`} className={`min-w-0 flex-1 truncate hover:underline ${done ? "text-mute" : "font-semibold"}`}>
        {m.home_name}
        {m.home_rank && <span className="tabular font-normal text-mute"> [{m.home_rank}]</span>}{" "}
        <span className={`tabular ${g === "live" ? "text-good" : ""}`}>{score ? `${m.home_score} - ${m.away_score}` : "—"}</span> {m.away_name}
        {m.away_rank && <span className="tabular font-normal text-mute"> [{m.away_rank}]</span>}
      </Link>
      <span className="hidden truncate text-xs text-mute sm:block sm:max-w-40">{m.league_short ?? m.league_name}</span>
      <StarToggle on onClick={() => onUnfollow(m)} title="Bỏ theo dõi" />
    </div>
  );
}

function Group({ title, items, onUnfollow }: { title: string; items: MatchListItem[]; onUnfollow: (m: MatchListItem) => void }) {
  if (!items.length) return null;
  return (
    <section className="overflow-hidden rounded-xl border border-line bg-panel">
      <h2 className="border-b border-line bg-panel-mid px-4 py-2.5 text-[13px] font-semibold">{title}</h2>
      {items.map((m) => (
        <Row key={m.id} m={m} onUnfollow={onUnfollow} />
      ))}
    </section>
  );
}

const vnDay = (iso: string) => vnDate(new Date(iso));

export function FollowingPage() {
  const { data, setData, error, loading, reload } = useApi<FollowingResponse>("/api/following");

  async function unfollow(m: MatchListItem) {
    if (data) setData({ ...data, matches: data.matches.filter((x) => x.id !== m.id) });
    await api(`/api/matches/${m.id}/pin`, { method: "POST", json: { pinned: false } }).catch(() => reload());
  }
  async function unstar(id: number) {
    if (data) setData({ ...data, leagues: data.leagues.filter((l) => l.id !== id) });
    await api("/api/settings/leagues", { method: "PUT", json: { id, is_starred: false } }).catch(() => reload());
  }

  const today = vnDate();
  const ms = data?.matches ?? [];
  const live = ms.filter((m) => statusGroup(m.status) === "live");
  const upcoming = ms.filter((m) => statusGroup(m.status) === "upcoming");
  const finished = ms.filter((m) => !["live", "upcoming"].includes(statusGroup(m.status))).reverse();
  const upcomingDays = [...new Set(upcoming.map((m) => vnDay(m.kickoff_utc)))].sort();

  return (
    <div className="mx-auto grid max-w-6xl gap-5 p-3 lg:grid-cols-[minmax(0,1fr)_340px] lg:p-6">
      <div className="space-y-3">
        <PageHeader
          title={
            <span className="flex items-center gap-2">
              Trận đang theo dõi <span className="tabular text-mute">({ms.length})</span>
            </span>
          }
          sub="Trận gắn ☆ trong 7 ngày qua và 7 ngày tới. Kèo của các trận này được cập nhật thường xuyên hơn."
          actions={<SettingsLink />}
        />
        {error && <ErrorBox message={error} />}
        {loading && !data && (
          <div className="flex items-center gap-2 text-sm text-mute">
            <Spinner /> Đang tải…
          </div>
        )}
        {data && ms.length === 0 && (
          <p className="rounded-xl border border-dashed border-line p-6 text-center text-sm text-mute">Bấm ☆ ở một trận hoặc giải để theo dõi.</p>
        )}
        <Group title="Đang đá" items={live} onUnfollow={unfollow} />
        {upcomingDays.map((d) => (
          <Group
            key={d}
            title={`${d === today ? "Hôm nay · " : ""}${longDate(d)}`}
            items={upcoming.filter((m) => vnDay(m.kickoff_utc) === d)}
            onUnfollow={unfollow}
          />
        ))}
        <Group title="Đã kết thúc" items={finished} onUnfollow={unfollow} />
      </div>
      <aside className="space-y-3 lg:pt-1">
        <section className="overflow-hidden rounded-xl border border-line bg-panel">
          <h2 className="border-b border-line bg-panel-mid px-4 py-2.5 text-[13px] font-semibold">
            Giải đấu đã gắn sao <span className="tabular text-mute">({data?.leagues.length ?? 0})</span>
          </h2>
          {data?.leagues.length === 0 && <p className="px-4 py-3 text-xs text-mute">Chưa gắn sao giải nào. Bấm ☆ cạnh tên giải ở trang Trận.</p>}
          {data?.leagues.map((l) => (
            <div key={l.id} className="flex items-center gap-2 border-t border-line px-4 py-2.5 text-[13px] first:border-t-0">
              <span className="h-3.5 w-1 shrink-0 rounded" style={{ background: l.color ?? "var(--color-outline)" }} />
              <span className="min-w-0 flex-1 truncate">{l.name}</span>
              <button onClick={() => unstar(l.id)} className="rounded-full bg-panel-2 px-2.5 py-1 text-[11px] text-mute hover:bg-panel-3 hover:text-ink">
                Bỏ sao
              </button>
            </div>
          ))}
        </section>
      </aside>
    </div>
  );
}
