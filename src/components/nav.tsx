"use client";
// Navegação: cabeçalho estilo vitrine (computador) + barra inferior do Figma (celular).
import Link from "next/link";
import { usePathname, useSearchParams } from "next/navigation";
import { Suspense } from "react";
import { Icons } from "./icons";

function Badge({ n }: { n: number }) {
  if (!n) return null;
  return <span className="absolute -right-1.5 -top-1 grid h-[18px] min-w-[18px] place-items-center rounded-full bg-pink px-1 text-[.65rem] font-bold text-white" aria-label={`${n} pendências`}>{n}</span>;
}

type NavProps = { role: string; pending: number };

function TopLinksInner({ role }: { role: string }) {
  const path = usePathname();
  const tab = useSearchParams().get("tab");
  // cada tipo de conta vê só o que usa: a marca CONTRATA (serviços e criadores),
  // o criador PROCURA TRABALHO (campanhas e marcas), o admin ADMINISTRA.
  const ex = (t: string, isDefault = false) => path === "/explorar" && (tab === t || (!tab && isDefault));
  const links = role === "ADMIN" ? [
    { href: "/admin", label: "Painel", on: path === "/admin" },
    { href: "/admin/usuarios", label: "Contas", on: path.startsWith("/admin/usuarios") },
    { href: "/admin/lista", label: "Lista de espera", on: path.startsWith("/admin/lista") },
    { href: "/admin/pagamentos", label: "Pagamentos", on: path.startsWith("/admin/pagamentos") },
    { href: "/admin/erros", label: "Erros", on: path.startsWith("/admin/erros") },
    { href: "/admin/emails", label: "Mensagens", on: path.startsWith("/admin/emails") },
  ] : role === "BRAND" ? [
    { href: "/painel", label: "Início", on: path === "/painel" },
    { href: "/explorar?tab=servicos", label: "Serviços prontos", on: ex("servicos") },
    { href: "/explorar?tab=influenciadores", label: "Influenciadores", on: ex("influenciadores", true) },
    { href: "/perfil/campanhas", label: "Minhas campanhas", on: path.startsWith("/perfil/campanhas") },
    { href: "/feed", label: "Feed", on: path === "/feed" },
  ] : [
    { href: "/painel", label: "Início", on: path === "/painel" },
    { href: "/explorar?tab=campanhas", label: "Campanhas", on: ex("campanhas", true) },
    { href: "/explorar?tab=marcas", label: "Marcas", on: ex("marcas") },
    { href: "/vagas", label: "Vagas", on: ["/vagas", "/collabs", "/distribuidas"].some((x) => path.startsWith(x)) },
    { href: "/feed", label: "Feed", on: path === "/feed" },
  ];
  return (
    <nav aria-label="Principal" className="hidden items-center gap-5 lg:flex">
      {links.map((l) => (
        <Link key={l.href} href={l.href} aria-current={l.on ? "page" : undefined}
          className={`text-[.93rem] font-semibold transition-colors ${l.on ? "text-brand" : "text-ink-soft hover:text-brand"}`}>{l.label}</Link>
      ))}
    </nav>
  );
}
export function TopLinks({ role }: { role: string }) {
  return <Suspense fallback={null}><TopLinksInner role={role} /></Suspense>;
}

export function SearchBox({ className = "" }: { className?: string }) {
  return (
    <form action="/explorar" role="search" className={`relative ${className}`}>
      <span className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-pink">{Icons.search}</span>
      <label htmlFor="busca-topo" className="sr-only">Buscar</label>
      <input id="busca-topo" name="q" placeholder="Busque por influenciador, serviço ou marca"
        className="h-11 w-full rounded-xl bg-[#f2f4f5] pl-11 pr-3 text-[.93rem] text-ink placeholder:text-mute focus:bg-white focus:outline-none focus:ring-2 focus:ring-brand" />
    </form>
  );
}

/** Barra inferior do celular, igual ao Figma: Início · Explorar · (+) Anunciar · Parcerias · Perfil */
export function BottomNav({ pending, avatar }: NavProps & { avatar: React.ReactNode }) {
  const path = usePathname();
  const item = (href: string, label: string, icon: React.ReactNode, on: boolean, badge = 0) => (
    <Link href={href} aria-current={on ? "page" : undefined}
      className={`relative flex flex-col items-center gap-0.5 py-2 text-[.68rem] font-semibold ${on ? "text-brand-deep" : "text-mute"}`}>
      <span className="relative">{icon}<Badge n={badge} /></span>{label}
    </Link>
  );
  return (
    <nav aria-label="Principal" className="fixed inset-x-0 bottom-0 z-40 grid grid-cols-5 items-end border-t border-line bg-white pb-[env(safe-area-inset-bottom)] shadow-[0_-4px_16px_rgba(16,39,43,.06)] lg:hidden">
      {item("/painel", "Início", Icons.home, path === "/painel" || path === "/feed")}
      {item("/explorar", "Explorar", Icons.compass, path.startsWith("/explorar"))}
      <Link href="/anunciar" className="flex flex-col items-center pb-1.5 text-[.68rem] font-semibold text-brand-deep" aria-label="Anunciar">
        <span className="-mt-7 grid size-14 place-items-center rounded-full bg-brand text-white shadow-lg ring-4 ring-white">{Icons.plus}</span>
        Anunciar
      </Link>
      {item("/parcerias", "Parcerias", Icons.deals, path.startsWith("/parcerias"), pending)}
      <Link href="/perfil" aria-current={path.startsWith("/perfil") ? "page" : undefined}
        className={`flex flex-col items-center gap-0.5 py-2 text-[.68rem] font-semibold ${path.startsWith("/perfil") ? "text-brand-deep" : "text-mute"}`}>
        {avatar}Perfil
      </Link>
    </nav>
  );
}
