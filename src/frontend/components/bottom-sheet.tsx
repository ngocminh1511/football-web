"use client";
import { useEffect, type ReactNode } from "react";

/** Ngăn kéo từ dưới lên (điện thoại); máy tính hiện thành hộp thoại giữa màn hình. */
export function BottomSheet({ open, onClose, title, children }: { open: boolean; onClose: () => void; title: string; children: ReactNode }) {
  useEffect(() => {
    if (!open) return;
    const esc = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", esc);
    document.body.style.overflow = "hidden";
    return () => {
      window.removeEventListener("keydown", esc);
      document.body.style.overflow = "";
    };
  }, [open, onClose]);
  if (!open) return null;
  return (
    <div className="fixed inset-0 z-50">
      <div className="absolute inset-0 bg-black/70" onClick={onClose} />
      <div className="pb-safe absolute inset-x-0 bottom-0 max-h-[85dvh] overflow-y-auto rounded-t-2xl border-t border-line bg-panel-mid shadow-2xl lg:inset-x-auto lg:bottom-auto lg:top-1/2 lg:left-1/2 lg:w-[460px] lg:-translate-x-1/2 lg:-translate-y-1/2 lg:rounded-2xl lg:border">
        <div className="sticky top-0 flex items-center justify-between border-b border-line bg-panel-mid px-4 py-3">
          <span className="mx-auto h-1 w-10 rounded-full bg-panel-3 absolute left-1/2 top-1.5 -translate-x-1/2" />
          <h3 className="font-semibold">{title}</h3>
          <button onClick={onClose} className="text-sm text-primary">
            Xong
          </button>
        </div>
        <div className="p-4">{children}</div>
      </div>
    </div>
  );
}
