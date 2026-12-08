import Link from "next/link";
import { isPro } from "@/lib/plans";
import { ProBadge } from "@/components/plan-ui";
import { and, eq, inArray, or } from "drizzle-orm";
import { db, deals } from "@/db";
import { requireUser, userTier } from "@/lib/auth";
import { BottomNav, SearchBox, TopLinks } from "@/components/nav";
import { Icons } from "@/components/icons";
import { Avatar, Medal } from "@/components/ui";
import { logoutAction, resendGuardianAction } from "@/app/actions";
import { awaitingGuardian } from "@/lib/minors";
import { ActionForm, SubmitButton } from "@/components/forms";
import { brl } from "@/lib/constants";
import { Bell } from "@/components/bell";
import { Dropdown } from "@/components/dropdown";
import { listNotifications, unreadCount } from "@/lib/notify";
import { redirect } from "next/navigation";
import { TERMS_VERSION } from "@/lib/legal";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  // Termos/Privacidade novos (ou conta antiga sem aceite): aceita uma vez e volta
  if (me.role !== "ADMIN" && me.termsVersion !== TERMS_VERSION) redirect("/aceitar-termos");
  // parcerias que estão esperando uma ação deste usuário (vira o número no sino/parcerias)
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
        <div className="mx-auto flex h-16 max-w-7xl items-center gap-3 px-4 sm:gap-5 lg:h-[72px]">
          <Link href={isAgency ? "/agencia" : "/painel"} className="display text-[1.75rem] font-extrabold tracking-tight text-brand">influ</Link>
          {isAgency ? (
            <nav aria-label="Agência" className="flex min-w-0 items-center gap-3 whitespace-nowrap text-[.9rem] font-semibold text-ink-soft sm:gap-4">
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

          <div className={`ml-auto flex items-center gap-1 ${isAgency ? "" : "md:ml-0"}`}>
            {me.city && (
              <span className="hidden items-center gap-1 px-2 text-sm font-semibold text-ink-soft xl:flex">
                <span className="text-pink">{Icons.pin}</span>{me.city}, {me.state}
              </span>
            )}
            {!isAgency && <Link href="/feed" title="Feed" className="grid size-10 place-items-center rounded-full text-ink-soft hover:bg-brand-soft lg:hidden">{Icons.feed}<span className="sr-only">Feed</span></Link>}
            <Bell initialUnread={unread} initialItems={bellItems} />
            {/* Parcerias em andamento + saldo (era "Carrinho"; serviço contratado não é produto) */}
            {!isAgency && <Link href="/parcerias" className="hidden items-center gap-2 rounded-xl px-2 py-1 hover:bg-brand-soft md:flex" title="Minhas parcerias">
              <span className="relative text-pink">{Icons.deals}</span>
              <span className="leading-tight">
                <span className="block text-[.82rem] font-bold">{brl(me.balance)}</span>
                <span className="block text-[.7rem] text-mute">{active.length} {active.length === 1 ? "parceria" : "parcerias"}</span>
              </span>
            </Link>}
            <Dropdown className="relative">
              <summary className="flex cursor-pointer list-none items-center gap-2 rounded-full p-1 hover:bg-brand-soft [&::-webkit-details-marker]:hidden">
                <Avatar name={displayName} size={36} src={me.avatarUrl} />
              </summary>
              <div className="absolute right-0 top-12 z-50 hidden w-64 max-w-[calc(100vw-1.5rem)] rounded-2xl [details[open]>&]:block border border-line bg-white p-2 shadow-xl">
                <div className="flex items-center gap-2 border-b border-line p-2 pb-3">
                  <Avatar name={displayName} size={40} src={me.avatarUrl} />
                  <div className="min-w-0">
                    <p className="truncate font-bold">{displayName}</p>
                    {(me.influencer || me.brand) && <span className="flex flex-wrap items-center gap-1">{me.influencer?.seed && <span className="badge bg-jade-soft text-jade">🌱 Semente</span>}<Medal tier={userTier(me)} />{isPro(me) && <ProBadge brand={!!me.brand} />}</span>}
                    {isAgency && <span className="badge bg-violet-soft text-violet">Agência</span>}
                  </div>
                </div>
                {(me.role === "ADMIN" ? [
                  ["/admin", "Painel da plataforma"],
                  ["/admin/usuarios", "Contas e moderação"],
                  ["/admin/lista", "Lista de espera"],
                  ["/admin/conferencias", "Conferência de redes (prints)"],
                  ["/admin/pagamentos", "Pagamentos"],
                  ["/admin/erros", "Erros do sistema"],
                  ["/admin/emails", "Mensagens enviadas"],
                  ["/conta", "Privacidade e dados"],
                ] : isAgency ? [
                  ["/agencia", "Meu time"],
                  [`/agencias/${me.id}`, "Página pública da agência"],
                  ["/carteira", `Carteira · ${brl(me.balance)}`],
                  ["/notificacoes", "Notificações"],
                  ["/conta", "Privacidade e dados"],
                ] : [
                  me.influencer ? [`/influenciadores/${me.id}`, "Meu perfil público"] : me.brand ? [`/marcas/${me.id}`, "Perfil da marca"] : null,
                  ["/perfil", "Meu painel"],
                  ["/anunciar", "Anunciar"],
                  ["/parcerias", "Minhas parcerias"],
                  ["/carteira", `Carteira · ${brl(me.balance)}`],
                  ["/planos", isPro(me) ? "⭐ Meu plano Pro" : "⭐ Planos · conheça o Pro"],
                  me.influencer ? ["/conversas", "Conversas com criadores"] : null,
                  me.brand ? ["/vagas", "👥 Campanhas com várias vagas"] : null,
                  ["/desafios", "🏆 Desafios das marcas"],
                  ["/afiliados", me.brand ? "🔗 Programa de afiliados" : "🔗 Cupom de afiliado"],
                  me.influencer?.seed ? null : ["/destaque", "Ficar em destaque"],
                  ["/favoritos", "Favoritos"],
                  ["/notificacoes", "Notificações"],
                  ["/indique", "🎁 Indique e ganhe"],
                  ["/conta", "Privacidade e dados"],
                ]).filter(Boolean).map((x) => (
                  <Link key={x![0]} href={x![0]} className="block rounded-lg px-3 py-2 text-sm font-semibold text-ink-soft hover:bg-brand-soft hover:text-ink">{x![1]}</Link>
                ))}
                <form action={logoutAction}>
                  <button className="w-full rounded-lg px-3 py-2 text-left text-sm font-semibold text-danger hover:bg-danger-soft">Sair</button>
                </form>
              </div>
            </Dropdown>
          </div>
        </div>
        {!isAgency && <div className="px-4 pb-3 md:hidden"><SearchBox /></div>}
      </header>
      {awaitingGuardian(me) && (
        <div className="mx-auto mt-4 max-w-7xl px-4">
          <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-violet-soft p-4 text-sm">
            <span className="text-2xl" aria-hidden>🛡️</span>
            <p className="min-w-0 flex-1 basis-60"><b>Falta a autorização do seu responsável.</b> Enviamos um e-mail para {me.guardianEmail?.replace(/^(.).*(@.*)$/, "$1***$2")}. Até ele confirmar, seu perfil não aparece para as marcas e você não consegue negociar.</p>
            <ActionForm action={resendGuardianAction}><SubmitButton className="btn btn-sm" pending="Enviando…">Reenviar e-mail</SubmitButton></ActionForm>
          </div>
        </div>
      )}
      <main className="mx-auto max-w-7xl px-4 pt-6">{children}</main>
      <footer className="mx-auto mt-12 flex max-w-7xl flex-wrap justify-center gap-x-5 gap-y-1 px-4 text-xs text-mute">
        <Link href="/termos" className="hover:text-ink">Termos de Uso</Link>
        <Link href="/privacidade" className="hover:text-ink">Privacidade</Link>
        <Link href="/conta" className="hover:text-ink">Meus dados</Link>
        <Link href="/planos" className="hover:text-ink">Planos</Link>
        <span>© {new Date().getFullYear()} Influ</span>
      </footer>
      {!isAgency && me.role !== "ADMIN" && <BottomNav role={me.role} pending={pending} avatar={<Avatar name={displayName} size={24} src={me.avatarUrl} />} />}
    </div>
  );
}
