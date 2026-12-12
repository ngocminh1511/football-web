"use client";
import { useState } from "react";
import type { AppSettings } from "@/shared/schemas";
import type { SettingsResponse } from "@/shared/types";
import { Button, Card, Field, inputCls } from "../../components";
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
  // Đổi khóa đang dùng thì tải lại danh sách model.
  const keyVersion = (provider: string) => {
    const k = keys.find((x) => x.provider === provider && x.isActive);
    return `${k?.id ?? ""}:${k?.updatedAt ?? ""}`;
  };

  return (
    <Card title="Model">
      <div className="grid gap-3 sm:grid-cols-3">
        <Field label="Nhà cung cấp mặc định">
          <select className={inputCls} value={provider} onChange={(e) => setProvider(e.target.value as AppSettings["defaultProvider"])}>
            <option value="claude">Claude</option>
            <option value="gemini">Gemini</option>
          </select>
        </Field>
        <Field label="Model Claude">
          <ModelSelect provider="claude" value={claude} onChange={setClaude} refreshKey={keyVersion("claude")} />
        </Field>
        <Field label="Model Gemini">
          <ModelSelect provider="gemini" value={gemini} onChange={setGemini} refreshKey={keyVersion("gemini")} />
        </Field>
      </div>
      <div className="mt-3 flex items-center gap-3">
        <Button
          variant="primary"
          loading={saving}
          onClick={async () => {
            setSaving(true);
            setSaved(false);
            try {
              await onSave({ defaultProvider: provider, claudeModel: claude.trim() || settings.claudeModel, geminiModel: gemini.trim() });
              setSaved(true);
            } finally {
              setSaving(false);
            }
          }}
        >
          Lưu
        </Button>
        {saved && <span className="text-xs text-good">Đã lưu.</span>}
      </div>
    </Card>
  );
}
