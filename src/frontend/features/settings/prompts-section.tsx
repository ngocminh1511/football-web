"use client";
import { useEffect, useRef, useState } from "react";
import { PROMPT_PLACEHOLDERS } from "@/shared/constants";
import type { League, PromptItem, PromptVersion } from "@/shared/types";
import { api } from "../../lib/api";
import { useApi } from "../../lib/use-api";
import { useIsDesktop } from "../../lib/use-media";
import { vnDateTime } from "../../lib/format";
import { Badge, Button, Card, ErrorBox, Field, inputCls } from "../../components";

/** Xem trước: tô sáng các chỗ trống {{...}}, chỗ trống lạ tô đỏ. */
function Preview({ text }: { text: string }) {
  const known = new Set<string>(PROMPT_PLACEHOLDERS.map(([k]) => k));
  const parts = text.split(/(\{\{\s*[a-z_]+\s*\}\})/g);
  return (
    <div className="h-full overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-3 text-xs leading-relaxed">
      {parts.map((p, i) =>
        /^\{\{/.test(p) ? (
          <mark key={i} className={`rounded px-0.5 ${known.has(p.replace(/\s/g, "")) ? "bg-accent/25 text-primary" : "bg-bad/25 text-bad"}`}>
            {p}
          </mark>
        ) : (
          <span key={i}>{p}</span>
        ),
      )}
    </div>
  );
}

export function PromptsSection({ leagues }: { leagues: League[] }) {
  const desktop = useIsDesktop();
  const { data, setData, error } = useApi<PromptItem[]>("/api/prompts");
  const [currentId, setCurrentId] = useState<string | "new" | null>(null);
  const [name, setName] = useState("");
  const [content, setContent] = useState("");
  const [leagueId, setLeagueId] = useState<string>("");
  const [old, setOld] = useState<PromptVersion | null>(null);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const fileRef = useRef<HTMLInputElement>(null);

  const current = data?.find((p) => p.id === currentId) ?? null;

  useEffect(() => {
    if (data && currentId === null && data.length) setCurrentId(data.find((p) => p.is_default)?.id ?? data[0].id);
  }, [data, currentId]);

  useEffect(() => {
    setOld(null);
    if (currentId === "new") {
      setName("Prompt mới");
      setContent(data?.find((p) => p.is_default)?.latest.content ?? "");
      setLeagueId("");
    } else if (current) {
      setName(current.name);
      setContent(current.latest.content);
      setLeagueId(current.league_id ? String(current.league_id) : "");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, current?.latest.id]);

  async function save(makeDefault = false) {
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const list = await api<PromptItem[]>("/api/prompts", {
        method: "POST",
        json: {
          id: currentId === "new" ? undefined : currentId ?? undefined,
          name,
          content,
          leagueId: leagueId ? Number(leagueId) : null,
          isDefault: makeDefault || undefined,
        },
      });
      setData(list);
      if (currentId === "new") setCurrentId(list[list.length - 1]?.id ?? null);
      setMsg(makeDefault ? "Đã lưu và đặt mặc định." : "Đã lưu (tạo phiên bản mới nếu nội dung đổi).");
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!current || !confirm(`Xóa prompt "${current.name}" và mọi phiên bản?`)) return;
    try {
      setData(await api<PromptItem[]>(`/api/prompts?id=${current.id}`, { method: "DELETE" }));
      setCurrentId(null);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi");
    }
  }

  function download() {
    const blob = new Blob([content], { type: "text/markdown;charset=utf-8" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = `${name.replace(/[^\p{L}\p{N}_-]+/gu, "-") || "prompt"}.md`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function upload(f: File) {
    setContent(await f.text());
    setMsg(`Đã nạp ${f.name}. Bấm Lưu để tạo phiên bản mới.`);
  }

  async function viewVersion(id: string) {
    setOld(await api<PromptVersion>(`/api/prompts/versions/${id}`));
  }

  const editor = (
    <textarea
      className="h-full min-h-[320px] w-full resize-y rounded-lg border border-line bg-bg p-3 font-mono text-xs leading-relaxed focus:border-accent focus:outline-none"
      value={content}
      onChange={(e) => setContent(e.target.value)}
      spellCheck={false}
    />
  );

  return (
    <Card
      title="Prompt"
      actions={
        <Button size="sm" onClick={() => setCurrentId("new")}>
          + Mới
        </Button>
      }
    >
      {error && <ErrorBox message={error} />}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {data?.map((p) => (
          <button
            key={p.id}
            onClick={() => setCurrentId(p.id)}
            className={`rounded-full px-3 py-1 text-xs ${currentId === p.id ? "bg-accent font-semibold text-on-accent" : "bg-panel-2 text-mute"}`}
          >
            {p.name} {p.is_default && "★"}
          </button>
        ))}
        {currentId === "new" && <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-on-accent">Prompt mới</span>}
      </div>

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tên">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Dùng riêng cho giải" hint="Để trống: dùng chung. Trận của giải này tự chọn prompt này.">
          <select className={inputCls} value={leagueId} onChange={(e) => setLeagueId(e.target.value)}>
            <option value="">Dùng chung</option>
            {leagues
              .filter((l) => l.is_starred || String(l.id) === leagueId)
              .map((l) => (
                <option key={l.id} value={l.id}>
                  {l.name}
                </option>
              ))}
          </select>
        </Field>
      </div>

      <div className="mt-3">
        {desktop ? (
          // Máy tính: soạn đầy đủ, xem trước hai cột.
          <div className="grid h-[480px] grid-cols-2 gap-3">
            {editor}
            <Preview text={content} />
          </div>
        ) : (
          // Điện thoại: sửa nhanh, tải file lên/xuống.
          editor
        )}
      </div>

      <details className="mt-2 text-xs text-mute">
        <summary className="cursor-pointer">Chỗ trống có thể dùng</summary>
        <ul className="mt-1 grid gap-0.5 sm:grid-cols-2">
          {PROMPT_PLACEHOLDERS.map(([k, d]) => (
            <li key={k}>
              <code className="text-primary">{k}</code> — {d}
            </li>
          ))}
        </ul>
      </details>

      <div className="mt-3 flex flex-wrap gap-2">
        <Button variant="primary" loading={busy} onClick={() => save()}>
          Lưu
        </Button>
        {current && !current.is_default && (
          <Button onClick={() => save(true)} disabled={busy}>
            Lưu và đặt mặc định
          </Button>
        )}
        <Button onClick={() => fileRef.current?.click()}>Tải .md lên</Button>
        <Button onClick={download}>Tải .md xuống</Button>
        {current && !current.is_default && (
          <Button variant="danger" onClick={remove}>
            Xóa
          </Button>
        )}
        <input
          ref={fileRef}
          type="file"
          accept=".md,.txt,text/markdown,text/plain"
          hidden
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) void upload(f);
            e.target.value = "";
          }}
        />
      </div>
      {msg && <p className="mt-2 text-xs text-good">{msg}</p>}
      {err && (
        <div className="mt-2">
          <ErrorBox message={err} />
        </div>
      )}

      {current && current.versions.length > 1 && (
        <div className="mt-4 border-t border-line pt-3">
          <h3 className="mb-2 text-sm font-semibold">Bản cũ</h3>
          <ul className="flex flex-wrap gap-1.5 text-xs">
            {current.versions.map((v) => (
              <li key={v.id}>
                <button onClick={() => viewVersion(v.id)} className={`rounded px-2 py-1 ${old?.id === v.id ? "bg-accent text-on-accent" : "bg-panel-2 text-mute"}`}>
                  v{v.version} · {vnDateTime(v.created_at)}
                  {v.id === current.latest.id && " (hiện tại)"}
                </button>
              </li>
            ))}
          </ul>
          {old && (
            <div className="mt-2 space-y-2">
              <div className="flex items-center gap-2">
                <Badge>v{old.version}</Badge>
                <Button size="sm" onClick={() => setContent(old.content)}>
                  Đưa vào trình soạn
                </Button>
                <Button size="sm" variant="ghost" onClick={() => setOld(null)}>
                  Đóng
                </Button>
              </div>
              <pre className="max-h-64 overflow-auto whitespace-pre-wrap rounded-lg bg-panel-2 p-3 text-xs">{old.content}</pre>
            </div>
          )}
        </div>
      )}
    </Card>
  );
}
