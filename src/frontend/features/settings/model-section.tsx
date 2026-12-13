"use client";
import { useState } from "react";
import type { AppSettings } from "@/shared/schemas";
import type { SettingsResponse } from "@/shared/types";
import { Button, Card, ErrorBox, Field, inputCls } from "../../components";
import { ModelSelect } from "./model-select";

export function ModelSection({
  settings,
  keys,
  onSave,
}: {
  settings: AppSettings;
  keys: SettingsResponse["keys"];
  onSave: (p: Partial<AppSettings>) => Promise<void>;
}) {
  const [provider, setProvider] = useState(settings.defaultProvider);
  const [claude, setClaude] = useState(settings.claudeModel);
  const [gemini, setGemini] = useState(settings.geminiModel);
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  // Đổi lựa chọn thì bỏ chữ "Đã lưu." để không hiểu nhầm là đã lưu lựa chọn mới.
  const edit = <T,>(set: (v: T) => void) => (v: T) => {
    set(v);
    setSaved(false);
  };
  const missing = provider === "claude" ? !claude.trim() : !gemini.trim();
  // Đổi khóa đang dùng thì tải lại danh sách model.
  const keyVersion = (provider: string) => {
    const k = keys.find((x) => x.provider === provider && x.isActive);
    return `${k?.id ?? ""}:${k?.updatedAt ?? ""}`;
  };

  return (
    <Card title="Model">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Nhà cung cấp mặc định">
          <select className={inputCls} value={provider} onChange={(e) => edit(setProvider)(e.target.value as AppSettings["defaultProvider"])}>
            <option value="claude">Claude</option>
            <option value="gemini">Gemini</option>
          </select>
        </Field>
        <Field label="Model Claude">
          <ModelSelect provider="claude" value={claude} onChange={edit(setClaude)} refreshKey={keyVersion("claude")} />
        </Field>
        <Field label="Model Gemini">
          <ModelSelect provider="gemini" value={gemini} onChange={edit(setGemini)} refreshKey={keyVersion("gemini")} />
        </Field>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button
          variant="primary"
          loading={saving}
          disabled={missing}
          onClick={async () => {
            setSaving(true);
            setSaved(false);
            setErr(null);
            try {
              await onSave({ defaultProvider: provider, claudeModel: claude.trim() || settings.claudeModel, geminiModel: gemini.trim() });
              setSaved(true);
            } catch (e) {
              setErr(e instanceof Error ? e.message : "Không lưu được.");
            } finally {
              setSaving(false);
            }
          }}
        >
          Lưu
        </Button>
        {saved && <span className="text-xs text-good">Đã lưu.</span>}
      </div>
      {missing && <p className="mt-2 text-xs text-warn">Chọn model cho nhà cung cấp mặc định ({provider === "claude" ? "Claude" : "Gemini"}) trước khi lưu.</p>}
      {!missing && provider === "claude" && !gemini.trim() && (
        <p className="mt-2 text-xs text-mute">Chưa chọn model Gemini: phân tích bằng Gemini sẽ báo thiếu model.</p>
      )}
      {err && (
        <div className="mt-2">
          <ErrorBox message={err} />
        </div>
      )}
    </Card>
  );
}
