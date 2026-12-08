// MINHAS PARCERIAS (as telas "Carrinho" do Figma): parcerias em curso, finalizadas e canceladas.
import Link from "next/link";
import { desc, eq, inArray, or } from "drizzle-orm";
import { db, deals, offers, campaigns } from "@/db";
import { requireUser } from "@/lib/auth";
import { processAutoReleases } from "@/lib/deals";
import { brl, dateBR, STATUS_INFO, dealPrice } from "@/lib/constants";
import { Avatar, Empty, StatusPill } from "@/components/ui";
import { GenCover, PlatformIcon } from "@/components/cards";

export const metadata = { title: "Minhas parcerias" };
const TABS = [["curso", "Em curso"], ["finalizado", "Finalizado"], ["cancelado", "Cancelado"]] as const;

export default async function Carrinho({ searchParams }: { searchParams: Promise<{ aba?: string; q?: string }> }) {
  const { aba = "curso", q } = await searchParams;
  const me = await requireUser();
  await processAutoReleases();
  const all = await db.query.deals.findMany({
    where: me.role === "ADMIN" ? undefined : or(eq(deals.brandId, me.id), eq(deals.influencerId, me.id)),
    orderBy: desc(deals.updatedAt),
    with: { influencer: true, brand: { with: { brand: true } } },
  });
  // imagem do card: foto do serviço contratado ou da campanha
  const offerIds = all.map((d) => d.offerId).filter(Boolean) as string[];
  const campIds = all.map((d) => d.campaignId).filter(Boolean) as string[];
  const imgs = new Map<string, string | null>([
    ...(offerIds.length ? await db.select({ id: offers.id, img: offers.imageUrl }).from(offers).where(inArray(offers.id, offerIds)) : []).map((o) => [o.id, o.img] as const),
    ...(campIds.length ? await db.select({ id: campaigns.id, img: campaigns.imageUrl }).from(campaigns).where(inArray(campaigns.id, campIds)) : []).map((c) => [c.id, c.img] as const),
  ]);
  const groups = {
    curso: all.filter((d) => !["CONCLUIDA", "CANCELADA"].includes(d.status)),
    finalizado: all.filter((d) => d.status === "CONCLUIDA"),
    cancelado: all.filter((d) => d.status === "CANCELADA"),
  };
  let list = groups[aba as keyof typeof groups] ?? groups.curso;
  if (q) list = list.filter((d) => `${d.title} ${d.influencer.name} ${d.brand.brand?.companyName}`.toLowerCase().includes(q.toLowerCase()));

  return (
    <div className="mx-auto max-w-4xl">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <h1 className="text-[1.8rem] text-brand-deep sm:text-[2.2rem]">Minhas parcerias</h1>
        <Link href="/carteira" className="text-sm font-semibold text-pink">Saldo {brl(me.balance)} · Carteira ›</Link>
      </div>
      <p className="text-sm text-mute">Cada parceria guarda a conversa, o contrato, o pagamento e a entrega.</p>

      <form className="mt-5" role="search"><input type="hidden" name="aba" value={aba} />
        <label className="sr-only" htmlFor="busca-carrinho">Buscar</label>
        <input id="busca-carrinho" name="q" defaultValue={q} placeholder="buscar…" className="input rounded-2xl" />
      </form>

      <nav className="mt-4 flex gap-2" aria-label="Situação">
        {TABS.map(([k, l]) => (
          <Link key={k} href={`/parcerias?aba=${k}`} aria-current={aba === k ? "page" : undefined}
            className={`rounded-full px-4 py-2 text-sm font-bold ${aba === k ? "bg-brand-deep text-white" : "bg-white text-ink-soft ring-1 ring-line"}`}>
            {l} <span className="opacity-70">{groups[k].length}</span>
          </Link>
        ))}
      </nav>

      <div className="mt-5 rounded-3xl border border-line bg-white p-4 sm:p-6">
        {!list.length && <Empty title={aba === "curso" ? "Nada em curso" : aba === "finalizado" ? "Nenhuma parceria finalizada" : "Nenhuma cancelada"}
          text={me.role === "BRAND" ? "Encontre um serviço na vitrine e contrate." : "Veja as campanhas abertas e diga que quer participar."} href="/explorar" cta="Explorar" />}
        <ul className="flex flex-col gap-5">
          {list.map((d) => {
            const iAmBrand = d.brandId === me.id;
            const other = iAmBrand ? d.influencer.name : d.brand.brand?.companyName ?? d.brand.name;
            const otherAvatar = iAmBrand ? d.influencer.avatarUrl : d.brand.avatarUrl;
            const img = (d.offerId && imgs.get(d.offerId)) || (d.campaignId && imgs.get(d.campaignId)) || null;
            return (
              <li key={d.id}>
                <Link href={`/parcerias/${d.id}`} className="group flex items-stretch gap-3 rounded-2xl p-2 ring-1 ring-line group-hover:ring-brand hover:ring-brand" data-testid="cart-row">
                  {/* faixa de status + miniatura quadrada (a imagem não estica nem pixela) */}
                  <span className={`w-1.5 shrink-0 rounded-full ${d.status === "CONCLUIDA" ? "bg-jade" : d.status === "CANCELADA" ? "bg-danger" : "bg-sun"}`} aria-hidden />
                  <span className="relative size-20 shrink-0 overflow-hidden rounded-xl bg-bg sm:size-24">
                    {img ? <img src={img} alt="" className="size-full object-cover" loading="lazy" /> : <GenCover seed={d.id} title={d.title} className="!aspect-auto h-full !rounded-none" />}
                    <span className="absolute bottom-1 right-1 rounded-full bg-white p-1 shadow"><PlatformIcon p={d.platform} size={16} /></span>
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col justify-between gap-1 py-0.5">
                    <span className="line-clamp-2 font-semibold leading-snug group-hover:text-brand-deep">{d.title}</span>
                    <span className="flex min-w-0 items-center gap-2 text-sm text-ink-soft"><Avatar name={other} size={22} src={otherAvatar} /><span className="truncate">{other}</span></span>
                    <span className="flex flex-wrap items-center gap-2"><StatusPill status={d.status} /><span className="text-xs text-mute">{dateBR(d.updatedAt)}</span></span>
                  </span>
                  <span className="shrink-0 self-start rounded-lg bg-[#fff59d] px-2 py-1 text-sm font-bold">{dealPrice(d)}</span>
                </Link>
                {d.status === "CONCLUIDA" && (
                  <div className="mt-2 flex gap-2">
                    <Link href={`/parcerias/nova?repetir=${d.id}`} className="btn btn-ghost btn-sm">Repetir parceria</Link>
                    <Link href={`/parcerias/${d.id}/historico`} className="btn btn-ghost btn-sm">Histórico</Link>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      </div>
      <p className="mt-3 text-xs text-mute">Etapas: {Object.values(STATUS_INFO).filter((s) => s.step > 0).map((s) => s.label).slice(0, 6).join(" → ")}</p>
    </div>
  );
}
