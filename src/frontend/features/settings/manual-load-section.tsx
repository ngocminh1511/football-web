"use client";
import { useState } from "react";
import { addDays, vnDate } from "../../lib/format";
import { stepsForRange, useDataLoader } from "../../lib/use-data-loader";
import { Button, Card, Field, LoadProgress, inputCls } from "../../components";

/**
 * Tải dữ liệu bằng tay theo khoảng ngày (thay cho việc nền tự động khi web chưa đưa lên mạng).
 * Lịch: 1 lần/60 giây mỗi ngày; chỉ số: 1 lần/10 giây mỗi ngày, lấy lại được tối đa 30 ngày.
 */
export function ManualLoadSection() {
  const today = vnDate();
  const [from, setFrom] = useState(addDays(today, -7));
  const [to, setTo] = useState(addDays(today, 1));
  const [schedule, setSchedule] = useState(true);
  const [stats, setStats] = useState(true);
  const loader = useDataLoader();
  const steps = from <= to ? stepsForRange(from, to, { schedule, stats }) : [];
  const minutes = Math.ceil(steps.filter((s) => s.kind === "schedule").length * 1 + steps.filter((s) => s.kind === "stats").length * 0.2);

  const preset = (back: number, ahead: number) => {
    setFrom(addDays(today, -back));
    setTo(addDays(today, ahead));
  };

  return (
    <Card title="Tải dữ liệu thủ công">
      <p className="mb-3 text-xs text-mute">
        Lấy lịch trận (kèm tỷ số, phạt góc) và chỉ số (xG, sút) từ iSports cho khoảng ngày đã chọn. Cần dữ liệu cũ thì tab Chỉ số và Xác suất mới có số.
        Giữ trang này mở trong lúc tải.
      </p>
      <div className="mb-2 flex flex-wrap gap-1.5">
        {[
          ["Hôm nay", 0, 0],
          ["7 ngày qua", 7, 0],
          ["30 ngày qua", 30, 0],
          ["7 ngày tới", 0, 6],
        ].map(([label, b, a]) => (
          <button
            key={label as string}
            disabled={loader.running}
            onClick={() => preset(b as number, a as number)}
            className="rounded-full bg-panel-2 px-3 py-1 text-xs text-mute hover:text-ink disabled:opacity-50"
          >
            {label}
          </button>
        ))}
      </div>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Field label="Từ ngày (giờ VN)">
          <input type="date" className={inputCls} value={from} max={to} onChange={(e) => setFrom(e.target.value)} disabled={loader.running} />
        </Field>
        <Field label="Đến ngày (giờ VN)">
          <input type="date" className={inputCls} value={to} min={from} onChange={(e) => setTo(e.target.value)} disabled={loader.running} />
        </Field>
        <label className="flex items-center gap-2 text-sm sm:mt-5">
          <input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} disabled={loader.running} />
          Lịch trận
        </label>
        <label className="flex items-center gap-2 text-sm sm:mt-5">
          <input type="checkbox" checked={stats} onChange={(e) => setStats(e.target.checked)} disabled={loader.running} />
          Chỉ số
        </label>
      </div>
      <div className="mt-3 flex flex-wrap items-center gap-3">
        {loader.running ? (
          <Button variant="danger" onClick={loader.stop}>
            Dừng sau bước hiện tại
          </Button>
        ) : (
          <Button variant="primary" disabled={steps.length === 0} onClick={() => loader.run(steps)}>
            ⬇ Bắt đầu tải ({steps.length} bước)
          </Button>
        )}
        <span className="text-xs text-mute">Ước tính khoảng {Math.max(1, minutes)} phút (iSports giới hạn lịch 1 lần/phút).</span>
      </div>
      <div className="mt-3">
        <LoadProgress {...loader} maxLog={12} />
      </div>
    </Card>
  );
}
