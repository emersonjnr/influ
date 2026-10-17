"use client";
// Menu suspenso que fecha sozinho: clique fora, tecla Esc ou troca de página.
import { usePathname } from "next/navigation";
import { useEffect, useRef } from "react";

export function useAutoClose(ref: React.RefObject<HTMLDetailsElement | null>) {
  const path = usePathname();
  useEffect(() => { if (ref.current) ref.current.open = false; }, [path, ref]);
  useEffect(() => {
    const onDown = (e: MouseEvent | TouchEvent) => {
      const el = ref.current;
      if (el?.open && !el.contains(e.target as Node)) el.open = false;
    };
    const onKey = (e: KeyboardEvent) => {
      const el = ref.current;
      if (e.key === "Escape" && el?.open) { el.open = false; el.querySelector("summary")?.focus(); }
    };
    document.addEventListener("mousedown", onDown);
    document.addEventListener("touchstart", onDown, { passive: true });
    document.addEventListener("keydown", onKey);
    return () => { document.removeEventListener("mousedown", onDown); document.removeEventListener("touchstart", onDown); document.removeEventListener("keydown", onKey); };
  }, [ref]);
}

export function Dropdown({ className = "", children }: { className?: string; children: React.ReactNode }) {
  const ref = useRef<HTMLDetailsElement>(null);
  useAutoClose(ref);
  return <details ref={ref} className={className}>{children}</details>;
}
