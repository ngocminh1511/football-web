"use client";
import { useEffect, useRef, useState } from "react";
import type { Provider } from "@/shared/constants";
import type { AnalysisSummary, AnalyzeResponse, MatchDetail, PromptItem } from "@/shared/types";
import { api } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import { vnDateTime } from "../../lib/format";
import { Badge, Button, Card, ErrorBox, Field, inputCls } from "../../components";
import { ModelSelect } from "../settings";
import { choosePrompt } from "@/shared/prompts";
import { AnalysisResult } from "./result-table";
import { MyPicks } from "./my-picks";

export function AnalysisPanel({
  detail,
  runSignal,
  onChanged,
  onRunningChange,
}: {
  detail: MatchDetail;
  /** Tăng lên 1 khi bấm nút Phân tích ghim ở đáy màn hình. */
  runSignal: number;
  onChanged: () => void;
  onRunningChange?: (running: boolean) => void;
}) {
  const id = detail.match.id;
  const prompts = useApi<PromptItem[]>("/api/prompts");
  const [provider, setProvider] = useState<Provider | "">("");
  const [model, setModel] = useState("");
  const [promptId, setPromptId] = useState("");
  const [versionId, setVersionId] = useState("");
  const [preview, setPreview] = useState<AnalyzeResponse["preview"] | null>(null);
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [shown, setShown] = useState<AnalysisSummary | null>(detail.analyses[0] ?? null);
  const [cachedNote, setCachedNote] = useState(false);

  const prompt = prompts.data?.find((p) => p.id === promptId);
  // Prompt máy chủ sẽ tự chọn khi để "Tự chọn" (cùng luật với máy chủ).
  const auto = prompts.data ? choosePrompt(prompts.data, detail.match.league_id) : null;
  const usedNote = prompt
    ? `Sẽ dùng: ${prompt.name}, ${versionId ? `v${prompt.versions.find((v) => v.id === versionId)?.version} (bản cũ)` : `v${prompt.latest.version} (bản hiện tại)`}.`
    : auto
      ? `Sẽ dùng: ${auto.name}, v${auto.latest.version} — ${auto.league_id !== null && auto.league_id === detail.match.league_id ? "prompt riêng của giải này" : "prompt mặc định"}.`
      : null;
  const body = () => ({
    provider: provider || undefined,
    model: model.trim() || undefined,
    promptVersionId: versionId || prompt?.latest.id || undefined,
  });

  async function doPreview() {
    setError(null);
    try {
      const r = await api<AnalyzeResponse>(`/api/matches/${id}/analyze`, { method: "POST", json: { ...body(), preview: true } });
      setPreview(r.preview ?? null);
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi");
    }
  }

  async function run(force = false) {
    setRunning(true);
    onRunningChange?.(true);
    setError(null);
    setCachedNote(false);
    try {
      const r = await api<AnalyzeResponse>(`/api/matches/${id}/analyze`, { method: "POST", json: { ...body(), force } });
      if (r.analysis) setShown(r.analysis);
      setCachedNote(!!r.cached);
      onChanged();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Lỗi");
      onChanged();
    } finally {
      setRunning(false);
      onRunningChange?.(false);
    }
  }

  const lastSignal = useRef(runSignal);
  useEffect(() => {
    if (runSignal !== lastSignal.current) {
      lastSignal.current = runSignal;
      void run();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [runSignal]);

  return (
    <div className="space-y-4">
      <Card title="Phân tích bằng AI">
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Nhà cung cấp">
            <select className={inputCls} value={provider} onChange={(e) => {
                setProvider(e.target.value as Provider | "");
                setModel("");
              }}>
              <option value="">Mặc định (Cài đặt)</option>
              <option value="claude">Claude</option>
              <option value="gemini">Gemini</option>
            </select>
          </Field>
          <Field label="Model">
            {provider ? (
              <ModelSelect provider={provider} value={model} onChange={setModel} defaultLabel="Mặc định (Cài đặt)" />
            ) : (
              <select className={inputCls} disabled>
                <option>Theo Cài đặt</option>
              </select>
            )}
          </Field>
          <Field label="Prompt">
            <select
              className={inputCls}
              value={promptId}
              onChange={(e) => {
                setPromptId(e.target.value);
                setVersionId("");
              }}
            >
              <option value="">Tự chọn (prompt của giải hoặc mặc định)</option>
              {prompts.data?.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name}
                  {p.is_default ? " (mặc định)" : ""}
                </option>
              ))}
            </select>
            {usedNote && <p className="mt-1 text-[11px] text-mute">{usedNote}</p>}
          </Field>
          {prompt && (
            <Field label="Phiên bản">
              <select className={inputCls} value={versionId} onChange={(e) => setVersionId(e.target.value)}>
                {prompt.versions.map((v) => (
                  <option key={v.id} value={v.id === prompt.latest.id ? "" : v.id}>
                    v{v.version} · {vnDateTime(v.created_at)}
                    {v.id === prompt.latest.id ? " (mới nhất)" : ""}
                  </option>
                ))}
              </select>
            </Field>
          )}
        </div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Button onClick={doPreview}>Xem trước nội dung gửi</Button>
          <Button variant="primary" loading={running} onClick={() => run()} className="hidden lg:inline-flex">
            Chạy phân tích
          </Button>
          {shown && !shown.error && (
            <Button variant="ghost" disabled={running} onClick={() => run(true)}>
              Chạy lại mới
            </Button>
          )}
        </div>
        {running && <p className="mt-2 text-xs text-mute">Đang gọi model, có thể mất 1–2 phút…</p>}
        {error && (
          <div className="mt-3">
            <ErrorBox message={error} />
          </div>
        )}
        {preview && (
          <div className="mt-3 space-y-2">
            <div className="flex items-center justify-between text-xs text-mute">
              <span>
                {preview.provider} · {preview.model}
              </span>
              <button className="text-primary" onClick={() => setPreview(null)}>
                Đóng
              </button>
            </div>
            {preview.missing.length > 0 && (
              <div className="rounded-lg bg-warn/10 px-3 py-2 text-xs text-warn">
                <b>Phần thiếu:</b>
                <ul className="list-disc pl-4">
                  {preview.missing.map((m) => (
                    <li key={m}>{m}</li>
                  ))}
                </ul>
              </div>
            )}
            <pre className="max-h-96 overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-3 text-xs leading-relaxed">{preview.prompt}</pre>
          </div>
        )}
      </Card>

      {shown && (
        <Card title="Kết luận" actions={cachedNote ? <Badge>kết quả đã lưu (cùng dữ liệu)</Badge> : null}>
          <AnalysisResult a={shown} />
        </Card>
      )}

      <Card title="Nhận định của tôi" actions={detail.locked ? <Badge>Đã khóa khi bóng lăn</Badge> : null}>
        <MyPicks matchId={id} picks={detail.myPicks} odds={detail.odds.data ?? []} locked={detail.locked} onSaved={onChanged} />
      </Card>

      <Card title={`Lịch sử (${detail.analyses.length})`}>
        {detail.analyses.length === 0 ? (
          <p className="text-sm text-mute">Chưa chạy lần nào.</p>
        ) : (
          <ul className="divide-y divide-line text-sm">
            {detail.analyses.map((a) => (
              <li key={a.id}>
                <button
                  className={`flex w-full items-center gap-2 py-2 text-left ${shown?.id === a.id ? "text-primary" : ""}`}
                  onClick={() => setShown(a)}
                >
                  <span className="tabular w-20 shrink-0 text-xs text-mute">{vnDateTime(a.createdAt)}</span>
                  <span className="flex-1 truncate">
                    {a.provider} · {a.model}
                    {a.promptName ? ` · ${a.promptName} v${a.promptVersion}` : ""}
                  </span>
                  {a.error ? <Badge tone="bad">lỗi</Badge> : <Badge tone="good">ok</Badge>}
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </div>
  );
}
