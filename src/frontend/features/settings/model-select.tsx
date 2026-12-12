"use client";
import type { Provider } from "@/shared/constants";
import type { ModelListResponse } from "@/shared/types";
import { useApi } from "../../lib/use-api";
import { inputCls } from "../../components";

const NAME: Record<Provider, string> = { claude: "Claude", gemini: "Gemini" };

/**
 * Chọn model từ danh sách nhà cung cấp trả về (lấy bằng khóa đã lưu).
 * Chưa có khóa thì khóa ô chọn. refreshKey đổi (ví dụ vừa lưu khóa mới) thì tải lại danh sách.
 */
export function ModelSelect({
  provider,
  value,
  onChange,
  refreshKey = "",
  defaultLabel,
}: {
  provider: Provider;
  value: string;
  onChange: (v: string) => void;
  refreshKey?: string;
  /** Có thì thêm lựa chọn rỗng mang nhãn này (vd. "Mặc định (Cài đặt)"). */
  defaultLabel?: string;
}) {
  const { data, error, loading, reload } = useApi<ModelListResponse>(
    `/api/settings/models?provider=${provider}&k=${encodeURIComponent(refreshKey)}`,
  );

  if (!data) {
    return (
      <div className="space-y-1">
        <select className={inputCls} disabled>
          <option>{loading ? "Đang tải danh sách model…" : "Không tải được danh sách"}</option>
        </select>
        {error && (
          <p className="text-[11px] text-bad">
            {error}{" "}
            <button type="button" className="text-primary" onClick={() => reload()}>
              Thử lại
            </button>
          </p>
        )}
      </div>
    );
  }

  if (!data.hasKey) {
    return (
      <div className="space-y-1">
        <select className={inputCls} disabled>
          <option>Chưa có khóa {NAME[provider]}</option>
        </select>
        <p className="text-[11px] text-mute">Lưu khóa {NAME[provider]} ở mục Khóa API để hiện danh sách model.</p>
      </div>
    );
  }

  const known = data.models.some((m) => m.id === value);
  return (
    <div className="space-y-1">
      <div className="flex gap-1.5">
        <select className={inputCls} value={value} onChange={(e) => onChange(e.target.value)}>
          {defaultLabel !== undefined ? <option value="">{defaultLabel}</option> : !value && <option value="">— Chọn model —</option>}
          {value && !known && <option value={value}>{value} (không có trong danh sách)</option>}
          {data.models.map((m) => (
            <option key={m.id} value={m.id}>
              {m.label}
            </option>
          ))}
        </select>
        <button
          type="button"
          title="Tải lại danh sách"
          onClick={() => reload()}
          className="h-10 shrink-0 rounded-lg border border-line px-2.5 text-sm text-mute hover:text-ink"
        >
          {loading ? "…" : "↻"}
        </button>
      </div>
      <p className="text-[11px] text-mute">{data.models.length} model khả dụng với khóa này.</p>
    </div>
  );
}
