import Link from "next/link";
import { and, eq, inArray, or } from "drizzle-orm";
import { db, deals } from "@/db";
import { requireUser, userTier } from "@/lib/auth";
import { BottomNav, SearchBox, TopLinks } from "@/components/nav";
import { Icons } from "@/components/icons";
import { Avatar, Medal } from "@/components/ui";
import { logoutAction } from "@/app/actions";
import { brl } from "@/lib/constants";
import { Bell } from "@/components/bell";
import { listNotifications, unreadCount } from "@/lib/notify";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  // parcerias que estão esperando uma ação deste usuário (vira o número no sino/carrinho)
  const active = await db.select().from(deals).where(and(
    or(eq(deals.brandId, me.id), eq(deals.influencerId, me.id)),
    inArray(deals.status, ["NEGOCIACAO", "CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO", "EM_EXECUCAO", "ENTREGUE"]),
  ));
  const isBrand = me.role === "BRAND";
  const pending = active.filter((d) =>
    (d.status === "CONTRATO_PENDENTE" && (isBrand ? !d.brandSignedAt : !d.influencerSignedAt)) ||
    (d.status === "AGUARDANDO_PAGAMENTO" && isBrand) ||
    (d.status === "EM_EXECUCAO" && !isBrand) ||
    (d.status === "ENTREGUE" && isBrand)).length;
  const isAgency = me.role === "AGENCY";
  const displayName = me.brand?.companyName ?? me.agency?.agencyName ?? me.name;
  const [unread, latest] = await Promise.all([unreadCount(me.id), listNotifications(me.id, 8)]);
  const bellItems = latest.map((n) => ({ id: n.id, kind: n.kind, title: n.title, body: n.body, count: n.count,
    readAt: n.readAt?.toISOString() ?? null, createdAt: n.createdAt.toISOString() }));

  return (
    <div className="min-h-dvh pb-24 lg:pb-12">
      <header className="sticky top-0 z-30 border-b border-line bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-5 px-4 lg:h-[72px]">
          <Link href={isAgency ? "/agencia" : "/painel"} className="display text-[1.75rem] font-extrabold tracking-tight text-brand">influ</Link>
          {isAgency ? (
            <nav aria-label="Agência" className="flex items-center gap-4 text-[.93rem] font-semibold text-ink-soft">
              <Link href="/agencia" className="hover:text-brand">Meu time</Link>
              <Link href={`/agencias/${me.id}`} className="hidden hover:text-brand sm:inline">Página da agência</Link>
              <Link href="/carteira" className="hover:text-brand">Carteira</Link>
            </nav>
          ) : (
            <>
              <TopLinks role={me.role} />
              <SearchBox className="hidden flex-1 md:block lg:max-w-md lg:ml-auto" />
            </>
          )}

          <div className="ml-auto flex items-center gap-1 md:ml-0">
            {me.city && (
              <span className="hidden items-center gap-1 px-2 text-sm font-semibold text-ink-soft xl:flex">
                <span className="text-pink">{Icons.pin}</span>{me.city}, {me.state}
              </span>
            )}
            {!isAgency && <Link href="/feed" title="Feed" className="grid size-10 place-items-center rounded-full text-ink-soft hover:bg-brand-soft lg:hidden">{Icons.feed}<span className="sr-only">Feed</span></Link>}
            <Bell initialUnread={unread} initialItems={bellItems} />
            {/* "Carrinho" = parcerias em andamento + saldo, como a sacola do iFood */}
            {!isAgency && <Link href="/parcerias" className="hidden items-center gap-2 rounded-xl px-2 py-1 hover:bg-brand-soft md:flex" title="Carrinho">
              <span className="relative text-pink">{Icons.cart}</span>
              <span className="leading-tight">
                <span className="block text-[.82rem] font-bold">{brl(me.balance)}</span>
                <span className="block text-[.7rem] text-mute">{active.length} {active.length === 1 ? "parceria" : "parcerias"}</span>
              </span>
            </Link>}
            <details className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full p-1 hover:bg-brand-soft [&::-webkit-details-marker]:hidden">
                <Avatar name={displayName} size={36} src={me.avatarUrl} />
              </summary>
              <div className="absolute right-0 top-12 z-50 w-64 rounded-2xl border border-line bg-white p-2 shadow-xl">
                <div className="flex items-center gap-2 border-b border-line p-2 pb-3">
                  <Avatar name={displayName} size={40} src={me.avatarUrl} />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{displayName}</p>
                    {(me.influencer || me.brand) && <Medal tier={userTier(me)} />}
                    {isAgency && <span className="badge bg-violet-soft text-violet">Agência</span>}
                  </div>
                </div>
                {(isAgency ? [
                  ["/agencia", "Meu time"],
                  [`/agencias/${me.id}`, "Página pública da agência"],
                  ["/carteira", `Carteira · ${brl(me.balance)}`],
                  ["/notificacoes", "Notificações"],
                ] : [
                  me.influencer ? [`/influenciadores/${me.id}`, "Meu perfil público"] : me.brand ? [`/marcas/${me.id}`, "Perfil da marca"] : null,
                  me.role !== "ADMIN" ? ["/perfil", "Meu painel"] : ["/admin", "Painel da plataforma"],
                  ["/anunciar", "Anunciar"],
                  ["/parcerias", "Minhas parcerias"],
                  ["/carteira", `Carteira · ${brl(me.balance)}`],
                  ["/destaque", "Ficar em destaque"],
                  ["/favoritos", "Favoritos"],
                  ["/notificacoes", "Notificações"],
                  ["/indique", "🎁 Indique e ganhe"],
                ]).filter(Boolean).map((x) => (
                  <Link key={x![0]} href={x![0]} className="block rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-brand-soft hover:text-ink">{x![1]}</Link>
                ))}
                <form action={logoutAction}>
                  <button className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-danger hover:bg-danger-soft">Sair</button>
                </form>
              </div>
            </details>
          </div>
        </div>
        <div className="px-4 pb-3 md:hidden"><SearchBox /></div>
      </header>
      <main className="mx-auto max-w-7xl px-4 pt-6">{children}</main>
      {!isAgency && <BottomNav role={me.role} pending={pending} avatar={<Avatar name={displayName} size={24} src={me.avatarUrl} />} />}
    </div>
  );
}
