"use client";
import { useEffect, useState } from "react";
import { SCHEDULE_DEADLINE_MIN, SCHEDULE_MODE_LABELS, type ScheduleMode } from "@/shared/constants";
import type { MatchDetail, ScheduledAnalysis } from "@/shared/types";
import { api } from "../../lib/api";
import { vnTime } from "../../lib/format";
import { disablePush, enablePush, getPushState, sendTestPush, type PushState } from "../../lib/push";
import { BottomSheet, Button, ErrorBox, Icon } from "../../components";

/** Còn đủ thời gian để hẹn (trận sắp đá, cách giờ bóng lăn hơn 30 phút). */
export function canSchedule(d: MatchDetail, now = Date.now()): boolean {
  return d.match.status === 0 && Date.parse(d.match.kickoff_utc) - now > SCHEDULE_DEADLINE_MIN * 60_000;
}

const PUSH_TEXT: Record<PushState, string> = {
  on: "Đang bật trên máy này",
  off: "Chưa bật trên máy này",
  denied: "Trình duyệt đang chặn thông báo của trang này. Mở cài đặt trang (biểu tượng ổ khóa) để cho phép.",
  unsupported: "Trình duyệt này không nhận được thông báo (cần mở bằng địa chỉ https, ví dụ bản đã deploy).",
};

function PushRow() {
  const [state, setState] = useState<PushState | null>(null);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  useEffect(() => {
    getPushState().then(setState, () => setState("unsupported"));
  }, []);
  if (state === null) return null;

  async function act(fn: () => Promise<PushState | void>) {
    setBusy(true);
    setNote(null);
    try {
      const s = await fn();
      if (s) setState(s);
    } catch (e) {
      setNote(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="rounded-xl border border-line bg-panel px-3 py-2.5 text-xs">
      <div className="flex items-center gap-2">
        <Icon name="bell" size={16} className={state === "on" ? "text-good" : "text-mute"} />
        <span className={`flex-1 ${state === "on" ? "" : "text-mute"}`}>Thông báo: {PUSH_TEXT[state]}</span>
        {state === "off" && (
          <Button size="sm" variant="soft" loading={busy} onClick={() => act(enablePush)}>
            Bật
          </Button>
        )}
        {state === "on" && (
          <>
            <Button
              size="sm"
              variant="ghost"
              loading={busy}
              onClick={() =>
                act(async () => {
                  const r = await sendTestPush();
                  setNote(r.sent ? "Đã gửi thử, kiểm tra thông báo trên máy." : "Không gửi được tới thiết bị nào.");
                })
              }
            >
              Gửi thử
            </Button>
            <Button size="sm" variant="ghost" disabled={busy} onClick={() => act(disablePush)}>
              Tắt
            </Button>
          </>
        )}
      </div>
      {note && <p className="mt-1.5 text-mute">{note}</p>}
    </div>
  );
}

function Option({
  title,
  desc,
  icon,
  disabled,
  loading,
  onClick,
}: {
  title: string;
  desc: string;
  icon: "sparkle" | "clock" | "bell";
  disabled?: boolean;
  loading?: boolean;
  onClick: () => void;
}) {
  return (
    <button
      onClick={onClick}
      disabled={disabled || loading}
      className="flex w-full items-start gap-3 rounded-xl border border-line bg-panel px-3 py-3 text-left transition-colors duration-100 hover:border-primary/60 hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-45"
    >
      <span className="mt-0.5 inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-accent/15 text-primary">
        <Icon name={icon} size={16} />
      </span>
      <span className="min-w-0 flex-1">
        <span className="block text-sm font-semibold">{loading ? "Đang lưu…" : title}</span>
        <span className="mt-0.5 block text-xs leading-relaxed text-mute">{desc}</span>
      </span>
    </button>
  );
}

/** Chọn lúc phân tích: ngay bây giờ, khi có đội hình, hoặc 30 phút trước trận (có thông báo). */
export function AnalyzeSheet({
  open,
  onClose,
  detail,
  onRunNow,
  onScheduled,
}: {
  open: boolean;
  onClose: () => void;
  detail: MatchDetail;
  onRunNow: () => void;
  onScheduled: (s: ScheduledAnalysis | null) => void;
}) {
  const [saving, setSaving] = useState<ScheduleMode | "cancel" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const m = detail.match;
  const deadline = vnTime(new Date(Date.parse(m.kickoff_utc) - SCHEDULE_DEADLINE_MIN * 60_000).toISOString());
  const schedulable = canSchedule(detail);
  const pending = detail.schedule && (detail.schedule.status === "pending" || detail.schedule.status === "running") ? detail.schedule : null;
  const hasLineup = detail.lineups.data !== null;

  async function schedule(mode: ScheduleMode) {
    setSaving(mode);
    setError(null);
    // Hỏi quyền thông báo ngay trong lúc bấm (trình duyệt chỉ cho hỏi khi người dùng bấm).
    const push = await getPushState().catch(() => "unsupported" as const);
    if (push === "off") await enablePush().catch(() => null);
    try {
      const s = await api<ScheduledAnalysis>(`/api/matches/${m.id}/schedule`, { method: "POST", json: { mode } });
      onScheduled(s);
      onClose();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setSaving(null);
    }
  }

  async function cancel() {
    setSaving("cancel");
    setError(null);
    try {
      await api(`/api/matches/${m.id}/schedule`, { method: "DELETE" });
      onScheduled(detail.schedule ? { ...detail.schedule, status: "cancelled" } : null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setSaving(null);
    }
  }

  return (
    <BottomSheet open={open} onClose={onClose} title="Phân tích trận">
      <div className="space-y-2.5">
        {pending && (
          <div className="flex items-center gap-2 rounded-xl bg-accent/15 px-3 py-2.5 text-xs text-primary">
            <Icon name="clock" size={16} />
            <span className="flex-1">
              Đang hẹn: <b>{SCHEDULE_MODE_LABELS[pending.mode].toLowerCase()}</b>
              {pending.status === "running" ? " · đang chạy" : ""}
            </span>
            <Button size="sm" variant="ghost" loading={saving === "cancel"} onClick={cancel}>
              Hủy hẹn
            </Button>
          </div>
        )}
        <Option
          icon="sparkle"
          title="Ngay bây giờ"
          desc={hasLineup ? "Phân tích với dữ liệu hiện có (đã có đội hình)." : "Phân tích với dữ liệu hiện có. Chưa có đội hình nên kết luận có thể chưa sát."}
          onClick={() => {
            onClose();
            onRunNow();
          }}
        />
        <Option
          icon="clock"
          title="Khi có đội hình"
          desc={`Tự chạy khi iSports có đội hình chính thức (thường khoảng 60 phút trước trận), muộn nhất ${deadline}. Có kết quả sẽ gửi thông báo.`}
          disabled={!schedulable}
          loading={saving === "lineup"}
          onClick={() => schedule("lineup")}
        />
        <Option
          icon="bell"
          title={`${SCHEDULE_MODE_LABELS.before30} (${deadline})`}
          desc="Chạy với kèo và đội hình mới nhất lúc đó rồi gửi thông báo kết quả."
          disabled={!schedulable}
          loading={saving === "before30"}
          onClick={() => schedule("before30")}
        />
        {!schedulable && (
          <p className="text-xs text-mute">
            {m.status === 0 ? `Còn dưới ${SCHEDULE_DEADLINE_MIN} phút tới giờ bóng lăn nên không hẹn được nữa.` : "Trận đã bắt đầu hoặc kết thúc: không hẹn được."}
          </p>
        )}
        {error && <ErrorBox message={error} />}
        <PushRow />
        <p className="text-[11px] leading-relaxed text-mute">
          Hẹn giờ dùng nhà cung cấp, model và prompt mặc định trong Cài đặt. Việc hẹn chạy bằng lịch nền (Supabase Cron), chỉ hoạt động khi web đã deploy.
        </p>
      </div>
    </BottomSheet>
  );
}

/** Dải trạng thái lịch hẹn dưới phần đầu trận. */
export function ScheduleBanner({ s, onOpen }: { s: ScheduledAnalysis | null; onOpen: () => void }) {
  if (!s || s.status === "cancelled" || s.status === "done") return null;
  const deadline = vnTime(s.deadlineUtc);
  const text =
    s.status === "pending"
      ? s.mode === "lineup"
        ? `Đã hẹn phân tích khi có đội hình (muộn nhất ${deadline}), sẽ gửi thông báo.`
        : `Đã hẹn phân tích lúc ${deadline}, sẽ gửi thông báo.`
      : s.status === "running"
        ? "Đang chạy phân tích đã hẹn…"
        : s.status === "failed"
          ? `Phân tích đã hẹn bị lỗi: ${s.error ?? "không rõ"}`
          : "Lỡ hẹn phân tích: trận đã bắt đầu trước khi tới lượt chạy.";
  const tone = s.status === "failed" || s.status === "missed" ? "bg-bad/10 text-bad" : "bg-accent/15 text-primary";
  return (
    <button onClick={onOpen} className={`mt-3 flex w-full items-center gap-2 rounded-xl px-3 py-2 text-left text-xs ${tone}`}>
      <Icon name={s.status === "pending" || s.status === "running" ? "clock" : "bell"} size={16} />
      <span className="flex-1">{text}</span>
      <Icon name="chevronRight" size={16} />
    </button>
  );
}
