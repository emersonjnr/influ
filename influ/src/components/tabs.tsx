"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";

export function Tabs({ items }: { items: { href: string; label: string; count?: number }[] }) {
  const path = usePathname();
  return (
    <nav aria-label="Seções" className="-mx-4 mb-6 overflow-x-auto px-4">
      <ul className="flex min-w-max gap-1 border-b border-line">
        {items.map((it) => {
          const active = path === it.href;
          return (
            <li key={it.href}>
              <Link href={it.href} aria-current={active ? "page" : undefined}
                className={`-mb-px flex items-center gap-1.5 border-b-[2.5px] px-3.5 py-2.5 text-[.92rem] font-semibold ${active ? "border-ink text-ink" : "border-transparent text-mute hover:text-ink"}`}>
                {it.label}
                {it.count !== undefined && <span className="rounded-full bg-bg px-1.5 text-xs">{it.count}</span>}
              </Link>
            </li>
          );
        })}
      </ul>
    </nav>
  );
}
