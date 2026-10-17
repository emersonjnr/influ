"use client";
// Sino de notificações: mostra quantas não lidas, abre uma lista rápida
// e consulta o servidor a cada 20 segundos (e quando você volta para a aba).
import Link from "next/link";
import { usePathname } from "next/navigation";
import { useCallback, useEffect, useRef, useState } from "react";
import { Icons } from "./icons";
import { useAutoClose } from "./dropdown";

export type BellItem = { id: string; kind: string; title: string; body: string; count: number; readAt: string | null; createdAt: string };

const ICON: Record<string, string> = {
  PROPOSTA: "🤝", MENSAGEM: "💬", CONTRATO: "📄", PAGAMENTO: "🔒", ENTREGA: "📦", RECEBIDO: "💰",
  DISPUTA: "⚖️", CANCELADA: "🚫", AVALIACAO: "⭐", CURTIDA: "❤️", COMENTARIO: "💭", SEGUIDOR: "👋", CONTA: "✨",
};

export function ago(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 60) return "agora";
  if (s < 3600) return `${Math.floor(s / 60)} min`;
  if (s < 86400) return `${Math.floor(s / 3600)} h`;
  return `${Math.floor(s / 86400)} d`;
}

export function NoticeRow({ n, compact }: { n: BellItem; compact?: boolean }) {
  return (
    <Link href={`/notificacoes/ir/${n.id}`} prefetch={false}
      className={`flex gap-3 rounded-xl p-2.5 transition-colors hover:bg-brand-soft ${n.readAt ? "" : "bg-pink-soft/60"}`}>
      <span className="grid size-10 shrink-0 place-items-center rounded-full bg-white text-lg shadow-sm ring-1 ring-line">{ICON[n.kind] ?? "🔔"}</span>
      <span className="min-w-0 flex-1">
        <span className={`block text-sm ${n.readAt ? "font-semibold text-ink-soft" : "font-bold text-ink"}`}>
          {n.title}{n.count > 1 && <span className="ml-1 rounded-full bg-pink px-1.5 text-[.68rem] font-bold text-white">+{n.count - 1}</span>}
        </span>
        {n.body && <span className={`block text-xs text-mute ${compact ? "truncate" : ""}`}>{n.body}</span>}
      </span>
      <span className="shrink-0 text-[.7rem] text-mute" suppressHydrationWarning>{ago(n.createdAt)}</span>
    </Link>
  );
}

export function Bell({ initialUnread, initialItems }: { initialUnread: number; initialItems: BellItem[] }) {
  const [unread, setUnread] = useState(initialUnread);
  const [items, setItems] = useState(initialItems);
  const ref = useRef<HTMLDetailsElement>(null);
  const path = usePathname();
  useAutoClose(ref); // fecha ao clicar fora / Esc

  const refresh = useCallback(async () => {
    try {
      const r = await fetch("/api/notificacoes", { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      setUnread(j.unread); setItems(j.items);
    } catch { /* sem internet: tenta de novo depois */ }
  }, []);

  useEffect(() => {
    const t = setInterval(refresh, 20_000);
    const onFocus = () => document.visibilityState === "visible" && refresh();
    document.addEventListener("visibilitychange", onFocus);
    return () => { clearInterval(t); document.removeEventListener("visibilitychange", onFocus); };
  }, [refresh]);
  // a cada troca de página: fecha o menu e atualiza
  useEffect(() => { if (ref.current) ref.current.open = false; refresh(); }, [path, refresh]);

  async function readAll() {
    await fetch("/api/notificacoes", { method: "POST" });
    setUnread(0); setItems((xs) => xs.map((x) => ({ ...x, readAt: x.readAt ?? new Date().toISOString() })));
  }

  return (
    <details ref={ref} className="relative" onToggle={(e) => (e.currentTarget as HTMLDetailsElement).open && refresh()}>
      <summary title="Notificações" className="relative grid size-10 cursor-pointer list-none place-items-center rounded-full text-pink hover:bg-pink-soft [&::-webkit-details-marker]:hidden">
        {Icons.bell}
        {unread > 0 && (
          <span className="absolute -right-0.5 -top-0.5 grid h-[19px] min-w-[19px] place-items-center rounded-full bg-pink px-1 text-[.66rem] font-bold text-white ring-2 ring-white">
            {unread > 9 ? "9+" : unread}
          </span>
        )}
        <span className="sr-only">{unread} notificações não lidas</span>
      </summary>
      <div className="fixed inset-x-3 top-16 z-50 hidden rounded-2xl [details[open]>&]:block border border-line bg-white p-2 shadow-xl sm:absolute sm:inset-x-auto sm:right-0 sm:top-12 sm:w-[380px]">
        <div className="flex items-center justify-between px-2 py-1.5">
          <p className="font-extrabold">Notificações</p>
          {unread > 0 && <button onClick={readAll} className="text-xs font-semibold text-brand-deep hover:underline">Marcar todas como lidas</button>}
        </div>
        <div className="max-h-[60vh] overflow-y-auto">
          {items.length ? items.map((n) => <NoticeRow key={n.id} n={n} compact />)
            : <p className="px-3 py-8 text-center text-sm text-mute">Nada por aqui ainda. Quando alguém te propuser uma parceria, você fica sabendo aqui. 🔔</p>}
        </div>
        <Link href="/notificacoes" className="mt-1 block rounded-xl py-2 text-center text-sm font-bold text-brand-deep hover:bg-brand-soft">Ver todas</Link>
      </div>
    </details>
  );
}
