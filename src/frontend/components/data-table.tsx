import type { GenericTable } from "@/shared/types";

/** Bảng chung cho dữ liệu chưa rõ cấu trúc (bảng xếp hạng...). */
export function DataTable({ table, highlight = [] }: { table: GenericTable; highlight?: string[] }) {
  const hl = highlight.map((h) => h.toLowerCase());
  return (
    <div className="overflow-x-auto" data-no-swipe>
      <table className="tabular-nums w-full text-xs">
        <thead>
          <tr className="text-left text-mute">
            {table.columns.map((c) => (
              <th key={c} className="whitespace-nowrap px-2 py-1.5 font-medium">
                {c}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((r, i) => {
            const on = r.some((v) => typeof v === "string" && hl.includes(v.toLowerCase()));
            return (
              <tr key={i} className={`border-t border-line ${on ? "bg-accent/10 text-ink" : ""}`}>
                {r.map((v, j) => (
                  <td key={j} className="whitespace-nowrap px-2 py-1.5">
                    {v ?? "—"}
                  </td>
                ))}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
