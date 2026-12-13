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

/** Prompt này được dùng tự động cho trận nào (cùng luật với choosePrompt ở máy chủ). */
function usageText(p: PromptItem, leagues: League[]): string {
  const league = p.league_id !== null ? (leagues.find((l) => l.id === p.league_id)?.name ?? `giải #${p.league_id}`) : null;
  if (league && p.is_default) return `Dùng cho trận ${league} và mọi trận của giải không có prompt riêng.`;
  if (league) return `Dùng tự động cho trận ${league}. Prompt riêng của giải được ưu tiên hơn prompt mặc định.`;
  if (p.is_default) return "Mặc định: dùng cho mọi trận của giải không có prompt riêng.";
  return "Không tự dùng: chỉ dùng khi chọn tay ở màn phân tích, hoặc khi đặt làm mặc định / gán cho giải.";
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
  const defaultContent = data?.find((p) => p.is_default)?.latest.content ?? "";

  // Giá trị đã lưu của prompt đang mở, để biết có thay đổi chưa lưu.
  const base =
    currentId === "new"
      ? { name: "Prompt mới", content: defaultContent, leagueId: "" }
      : current
        ? { name: current.name, content: current.latest.content, leagueId: current.league_id ? String(current.league_id) : "" }
        : null;
  const dirty = currentId === "new" || (!!base && (name !== base.name || content !== base.content || leagueId !== base.leagueId));
  const hasEdits = !!base && (name !== base.name || content !== base.content || leagueId !== base.leagueId);

  useEffect(() => {
    if (data && currentId === null && data.length) setCurrentId(data.find((p) => p.is_default)?.id ?? data[0].id);
  }, [data, currentId]);

  useEffect(() => {
    setOld(null);
    if (base) {
      setName(base.name);
      setContent(base.content);
      setLeagueId(base.leagueId);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [currentId, current?.latest.id]);

  // Đóng/tải lại trang khi còn thay đổi chưa lưu thì trình duyệt hỏi lại.
  useEffect(() => {
    if (!hasEdits) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [hasEdits]);

  /** Chuyển prompt; còn thay đổi chưa lưu thì hỏi trước. */
  function select(id: string | "new") {
    if (id === currentId) return;
    if (hasEdits && !confirm("Prompt đang sửa có thay đổi chưa lưu. Bỏ các thay đổi đó?")) return;
    setMsg(null);
    setErr(null);
    setCurrentId(id);
  }

  async function post(json: Record<string, unknown>) {
    return api<PromptItem[]>("/api/prompts", { method: "POST", json });
  }

  async function save(makeDefault = false) {
    setBusy(true);
    setMsg(null);
    setErr(null);
    const prevVersion = current?.latest.version ?? 0;
    try {
      const list = await post({
        id: currentId === "new" ? undefined : (currentId ?? undefined),
        name,
        content,
        leagueId: leagueId ? Number(leagueId) : null,
        isDefault: makeDefault || undefined,
      });
      setData(list);
      const saved = currentId === "new" ? list[list.length - 1] : list.find((p) => p.id === currentId);
      if (currentId === "new") setCurrentId(saved?.id ?? null);
      const v = saved?.latest.version ?? 0;
      const what = currentId === "new" ? `Đã tạo "${saved?.name}" (v${v})` : v > prevVersion ? `Đã lưu thành v${v}` : "Nội dung không đổi, đã lưu tên và giải";
      setMsg(makeDefault ? `${what}, và đặt làm mặc định.` : `${what}.`);
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Lỗi");
    } finally {
      setBusy(false);
    }
  }

  /** Đưa một bản cũ trở lại làm bản hiện tại (lưu thành phiên bản mới, giữ nguyên tên và giải đã lưu). */
  async function restore(v: PromptVersion) {
    if (!current) return;
    if (v.content === current.latest.content) {
      setMsg(`v${v.version} giống hệt bản hiện tại, không cần khôi phục.`);
      return;
    }
    if (hasEdits && !confirm("Khôi phục sẽ bỏ các thay đổi chưa lưu trong ô soạn. Tiếp tục?")) return;
    setBusy(true);
    setMsg(null);
    setErr(null);
    try {
      const list = await post({ id: current.id, name: current.name, content: v.content, leagueId: current.league_id });
      setData(list);
      const now = list.find((p) => p.id === current.id)?.latest.version;
      setMsg(`Đã khôi phục v${v.version} thành bản hiện tại (v${now}). Phân tích từ giờ dùng bản này.`);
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
    setErr(null);
    try {
      setOld(await api<PromptVersion>(`/api/prompts/versions/${id}`));
    } catch (e) {
      setErr(e instanceof Error ? e.message : "Không mở được bản cũ.");
    }
  }

  // Giải đã có prompt riêng khác thì không chọn được (mỗi giải một prompt).
  const takenBy = new Map((data ?? []).filter((p) => p.league_id !== null && p.id !== currentId).map((p) => [String(p.league_id), p.name]));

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
        <Button size="sm" onClick={() => select("new")}>
          + Mới
        </Button>
      }
    >
      {error && <ErrorBox message={error} />}
      <div className="mb-3 flex flex-wrap gap-1.5">
        {data?.map((p) => (
          <button
            key={p.id}
            onClick={() => select(p.id)}
            className={`rounded-full px-3 py-1 text-xs ${currentId === p.id ? "bg-accent font-semibold text-on-accent" : "bg-panel-2 text-mute"}`}
          >
            {p.name} {p.is_default && "★"}
          </button>
        ))}
        {currentId === "new" && <span className="rounded-full bg-accent px-3 py-1 text-xs font-semibold text-on-accent">Prompt mới</span>}
      </div>

      {current && (
        <p className="mb-3 rounded-lg bg-panel-2 px-3 py-2 text-xs text-mute">
          <b className="text-ink">Bản đang dùng: v{current.latest.version}.</b> {usageText(current, leagues)}
        </p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Field label="Tên">
          <input className={inputCls} value={name} onChange={(e) => setName(e.target.value)} />
        </Field>
        <Field label="Dùng riêng cho giải" hint="Để trống: dùng chung. Trận của giải này tự chọn prompt này. Mỗi giải chỉ một prompt riêng.">
          <select className={inputCls} value={leagueId} onChange={(e) => setLeagueId(e.target.value)}>
            <option value="">Dùng chung</option>
            {leagues
              .filter((l) => l.is_starred || String(l.id) === leagueId)
              .map((l) => (
                <option key={l.id} value={l.id} disabled={takenBy.has(String(l.id))}>
                  {l.name}
                  {takenBy.has(String(l.id)) ? ` (đã có prompt "${takenBy.get(String(l.id))}")` : ""}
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

      <div className="mt-3 flex flex-wrap items-center gap-2">
        <Button variant="primary" loading={busy} disabled={!dirty} onClick={() => save()}>
          Lưu
        </Button>
        {!current?.is_default && (
          <Button onClick={() => save(true)} disabled={busy}>
            {dirty ? "Lưu và đặt mặc định" : "Đặt làm mặc định"}
          </Button>
        )}
        <Button onClick={() => fileRef.current?.click()}>Tải .md lên</Button>
        <Button onClick={download}>Tải .md xuống</Button>
        {current && !current.is_default && (
          <Button variant="danger" onClick={remove}>
            Xóa
          </Button>
        )}
        {hasEdits && <span className="text-xs text-warn">● Có thay đổi chưa lưu</span>}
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
          <h3 className="mb-1 text-sm font-semibold">Bản cũ</h3>
          <p className="mb-2 text-xs text-mute">Phân tích luôn dùng bản hiện tại. Muốn dùng lại bản cũ thì mở bản đó và bấm "Khôi phục bản này".</p>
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
              <div className="flex flex-wrap items-center gap-2">
                <Badge>v{old.version}</Badge>
                {old.id !== current.latest.id && (
                  <Button size="sm" variant="primary" loading={busy} onClick={() => restore(old)}>
                    Khôi phục bản này
                  </Button>
                )}
                <Button size="sm" onClick={() => setContent(old.content)}>
                  Chép vào ô soạn để sửa tiếp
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
