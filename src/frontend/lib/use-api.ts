"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

/** Tải dữ liệu theo đường dẫn; đổi đường dẫn thì tải lại. Giữ dữ liệu cũ trong lúc tải. */
export function useApi<T>(path: string | null) {
  const [data, setData] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const seq = useRef(0);

  const load = useCallback(
    async (override?: string) => {
      const p = override ?? path;
      if (!p) return;
      const my = ++seq.current;
      setLoading(true);
      setError(null);
      try {
        const d = await api<T>(p);
        if (my === seq.current) setData(d);
      } catch (e) {
        if (my === seq.current) setError(e instanceof Error ? e.message : "Lỗi không rõ.");
      } finally {
        if (my === seq.current) setLoading(false);
      }
    },
    [path],
  );

  useEffect(() => {
    void load();
  }, [load]);

  return { data, setData, error, loading, reload: load };
}
