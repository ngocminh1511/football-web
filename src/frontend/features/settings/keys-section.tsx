"use client";
import { useState } from "react";
import type { ApiKeyItem } from "@/shared/types";
import { api } from "../../lib/api";
import { vnDateTime } from "../../lib/format";
import { Badge, Button, Card, ErrorBox, inputCls } from "../../components";

type Provider = ApiKeyItem["provider"];
const PROVIDERS: { id: Provider; name: string; hint: string }[] = [
  { id: "isports", name: "iSports", hint: "Dữ liệu trận, kèo, chỉ số. Mỗi khóa dùng thử có 200 lượt/ngày; hết lượt thì chọn khóa khác." },
  { id: "claude", name: "Claude (Anthropic)", hint: "Dùng cho nút Phân tích AI khi chọn Claude." },
  { id: "gemini", name: "Gemini (Google)", hint: "Dùng cho nút Phân tích AI khi chọn Gemini." },
];

const errMsg = (e: unknown) => (e instanceof Error ? e.message : "Lỗi");

function KeyRow({ k, others, onChanged }: { k: ApiKeyItem; others: number; onChanged: () => void }) {
  const [busy, setBusy] = useState<string | null>(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [editing, setEditing] = useState(false);
  const [label, setLabel] = useState(k.label);
  const [value, setValue] = useState("");
  // Giữ dòng khi dữ liệu tải lại (để không mất thông báo), nhưng ô tên theo tên mới khi không sửa.
  const [lastLabel, setLastLabel] = useState(k.label);
  if (k.label !== lastLabel) {
    setLastLabel(k.label);
    if (!editing) setLabel(k.label);
  }

  async function run(kind: string, fn: () => Promise<string | void>) {
    setBusy(kind);
    setMsg(null);
    try {
      const text = await fn();
      if (text) setMsg({ ok: true, text });
    } catch (e) {
      setMsg({ ok: false, text: errMsg(e) });
    } finally {
      setBusy(null);
    }
  }

  const url = `/api/settings/keys/${k.id}`;
  return (
    <div className={`rounded-lg border px-3 py-2.5 ${k.isActive ? "border-accent/60 bg-accent/5" : "border-line"}`}>
      <div className="flex flex-wrap items-center gap-2">
        <button
          title={k.isActive ? "Đang dùng khóa này" : "Dùng khóa này"}
          disabled={k.isActive || busy !== null}
          onClick={() =>
            run("use", async () => {
              await api(url, { method: "PATCH", json: { activate: true } });
              onChanged();
            })
          }
          className={`grid h-5 w-5 shrink-0 place-items-center rounded-full border-2 ${k.isActive ? "border-accent" : "border-line hover:border-accent"}`}
        >
          {k.isActive && <span className="h-2.5 w-2.5 rounded-full bg-accent" />}
        </button>
        <span className="min-w-0 flex-1 truncate text-sm font-medium">{k.label || "Không tên"}</span>
        {k.isActive && <Badge tone="accent">Đang dùng</Badge>}
        <span className="tabular text-xs text-mute">••••{k.last4}</span>
      </div>
      <div className="mt-1 pl-7 text-[11px] text-mute">Cập nhật {vnDateTime(k.updatedAt)}</div>

      {editing ? (
        <div className="mt-2 flex flex-wrap gap-2 pl-7">
          <input className={`${inputCls} w-40`} placeholder="Tên gợi nhớ" value={label} onChange={(e) => setLabel(e.target.value)} />
          <input
            className={`${inputCls} min-w-0 flex-1`}
            type="password"
            autoComplete="off"
            placeholder="Dán khóa mới để thay (để trống nếu chỉ đổi tên)"
            value={value}
            onChange={(e) => setValue(e.target.value)}
          />
          <Button
            variant="primary"
            size="sm"
            className="h-10"
            loading={busy === "save"}
            disabled={value.trim().length > 0 && value.trim().length < 8}
            onClick={() =>
              run("save", async () => {
                await api(url, { method: "PATCH", json: { label, ...(value.trim() ? { value } : {}) } });
                setValue("");
                setEditing(false);
                onChanged();
                return "Đã lưu.";
              })
            }
          >
            Lưu
          </Button>
          <Button
            variant="ghost"
            size="sm"
            className="h-10"
            onClick={() => {
              setEditing(false);
              setLabel(k.label);
              setValue("");
            }}
          >
            Hủy
          </Button>
        </div>
      ) : (
        <div className="mt-2 flex flex-wrap gap-1.5 pl-7">
          {!k.isActive && (
            <Button
              size="sm"
              loading={busy === "use"}
              onClick={() =>
                run("use", async () => {
                  await api(url, { method: "PATCH", json: { activate: true } });
                  onChanged();
                })
              }
            >
              Dùng khóa này
            </Button>
          )}
          <Button
            size="sm"
            loading={busy === "test"}
            onClick={() => run("test", async () => (await api<{ message: string }>(`${url}/test`, { method: "POST" })).message)}
          >
            Kiểm tra
          </Button>
          <Button size="sm" variant="ghost" onClick={() => setEditing(true)}>
            Sửa
          </Button>
          <Button
            size="sm"
            variant="ghost"
            className="text-bad"
            loading={busy === "del"}
            onClick={() =>
              confirm(
                k.isActive
                  ? others > 0
                    ? `"${k.label || "Khóa này"}" là khóa đang dùng. Xóa thì sẽ tự chuyển sang khóa thêm gần nhất còn lại. Tiếp tục?`
                    : `"${k.label || "Khóa này"}" là khóa duy nhất đang dùng. Xóa thì mọi chức năng cần khóa này sẽ ngừng chạy cho tới khi thêm khóa mới. Tiếp tục?`
                  : `Xóa khóa "${k.label || "không tên"}"?`,
              ) &&
              run("del", async () => {
                await api(url, { method: "DELETE" });
                onChanged();
              })
            }
          >
            Xóa
          </Button>
        </div>
      )}
      {msg && (msg.ok ? <p className="mt-1.5 pl-7 text-xs text-good">{msg.text}</p> : <div className="mt-1.5 pl-7"><ErrorBox message={msg.text} /></div>)}
    </div>
  );
}

function AddKey({ provider, count, onAdded }: { provider: Provider; count: number; onAdded: () => void }) {
  const [label, setLabel] = useState("");
  const [value, setValue] = useState("");
  const [activate, setActivate] = useState(true);
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  async function add() {
    setBusy(true);
    setErr(null);
    try {
      await api("/api/settings/keys", { method: "POST", json: { provider, label, value, activate } });
      setLabel("");
      setValue("");
      onAdded();
    } catch (e) {
      setErr(errMsg(e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-2 rounded-lg border border-dashed border-line p-3">
      <div className="text-xs font-medium text-mute">Thêm khóa mới</div>
      <div className="flex flex-wrap gap-2">
        <input className={`${inputCls} w-40`} placeholder={`Tên (vd. Khóa ${count + 1})`} value={label} onChange={(e) => setLabel(e.target.value)} />
        <input
          className={`${inputCls} min-w-0 flex-1`}
          type="password"
          autoComplete="off"
          placeholder="Dán khóa"
          value={value}
          onChange={(e) => setValue(e.target.value)}
        />
        <Button variant="primary" loading={busy} disabled={value.trim().length < 8} onClick={add}>
          Thêm
        </Button>
      </div>
      {count > 0 && (
        <label className="flex items-center gap-2 text-xs text-mute">
          <input type="checkbox" checked={activate} onChange={(e) => setActivate(e.target.checked)} />
          Dùng khóa này ngay sau khi thêm
        </label>
      )}
      {err && <ErrorBox message={err} />}
    </div>
  );
}

export function KeysSection({ keys, onChanged }: { keys: ApiKeyItem[]; onChanged: () => void }) {
  const [provider, setProvider] = useState<Provider>("isports");
  const p = PROVIDERS.find((x) => x.id === provider)!;
  const list = keys.filter((k) => k.provider === provider);

  return (
    <Card title="Khóa API">
      <p className="mb-3 text-xs text-mute">
        Mỗi nhà cung cấp lưu được nhiều khóa; chấm tròn đánh dấu khóa đang dùng. Khóa được mã hóa AES-256-GCM, trình duyệt chỉ thấy 4 ký tự cuối.
      </p>
      <div className="mb-3 flex flex-wrap gap-1.5">
        {PROVIDERS.map((x) => {
          const n = keys.filter((k) => k.provider === x.id).length;
          const active = keys.some((k) => k.provider === x.id && k.isActive);
          return (
            <button
              key={x.id}
              onClick={() => setProvider(x.id)}
              className={`flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm transition ${
                x.id === provider ? "border-accent bg-accent/10 text-ink" : "border-line text-mute hover:text-ink"
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${active ? "bg-good" : "bg-bad"}`} />
              {x.name}
              <span className="text-xs text-mute">{n}</span>
            </button>
          );
        })}
      </div>
      <p className="mb-3 text-xs text-mute">{p.hint}</p>
      <div className="space-y-2">
        {list.length === 0 && <p className="text-sm text-mute">Chưa có khóa {p.name}.</p>}
        {list.map((k) => (
          <KeyRow key={k.id} k={k} others={list.length - 1} onChanged={onChanged} />
        ))}
        <AddKey provider={provider} count={list.length} onAdded={onChanged} />
      </div>
    </Card>
  );
}
