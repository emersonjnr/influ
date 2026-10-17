// SERVIÇO (tela "Serviço (info)" do Figma): foto, tipo, plataforma, tags, sobre, adicionais, prazo e preço.
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, eq, ne } from "drizzle-orm";
import { db, offers } from "@/db";
import { requireUser } from "@/lib/auth";
import { canInteract, formatDuration, formatHours, TIER_INFO } from "@/lib/constants";
import { Avatar, Medal } from "@/components/ui";
import { GenCover, ServiceCard, Stars } from "@/components/cards";
import { HireForm } from "@/components/hire-form";
import { QuotaMeter } from "@/components/quota-meter";
import { quotaStatus } from "@/lib/quota";

export default async function Servico({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireUser();
  const o = await db.query.offers.findFirst({ where: eq(offers.id, id), with: { influencer: { with: { user: true } } } });
  if (!o) notFound();
  const inf = o.influencer, u = inf.user;
  const others = await db.select().from(offers).where(and(eq(offers.influencerId, inf.id), eq(offers.active, true), ne(offers.id, o.id))).limit(6);
  const mine = me.id === u.id;
  const tierOk = !me.brand || canInteract(me.brand.tier, inf.tier);
  const reason = mine ? "Este é o seu serviço." : me.role !== "BRAND" ? "Apenas marcas contratam serviços." : !tierOk ? `Nível ${TIER_INFO[inf.tier].label} fora do alcance da sua marca (${TIER_INFO[me.brand!.tier].label}).` : !o.active ? "Serviço pausado." : undefined;
  const dur = formatDuration(o.durationSec);
  const platforms = [...new Set([o.platform, ...inf.platforms])];
  const quota = !reason ? await quotaStatus(me) : null;

  return (
    <div className="mx-auto max-w-5xl">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1.1fr_1fr]">
        <div className="lg:sticky lg:top-24 lg:self-start">
          {o.imageUrl
            ? <img src={o.imageUrl} alt="" className="aspect-[4/3] w-full rounded-3xl object-cover shadow-lg" />
            : <GenCover seed={o.id} title={`${o.format}${dur ? ` · ${dur}` : ""}`} sub={o.title} platform={o.platform} className="!rounded-3xl text-2xl" />}
          {o.tags.length > 0 && (
            <ul className="mt-4 flex flex-wrap gap-2">{o.tags.map((t) => <li key={t} className="rounded-full border-[1.5px] border-brand px-3 py-1 text-sm font-semibold text-brand-deep">#{t}</li>)}</ul>
          )}
        </div>

        <div className="rounded-3xl border border-line bg-white p-5 sm:p-7">
          <h1 className="text-[1.7rem] leading-tight sm:text-[2rem]">{o.title}</h1>
          <Link href={`/influenciadores/${u.id}`} className="mt-3 flex items-center gap-3 rounded-2xl p-1 hover:bg-bg">
            <Avatar name={u.name} size={44} src={u.avatarUrl} />
            <span className="min-w-0 flex-1">
              <span className="block truncate font-bold">{u.name} <span className="font-normal text-mute">{inf.handle}</span></span>
              <span className="flex items-center gap-2"><Stars rating={inf.rating} count={inf.reviewsCount} /><Medal tier={inf.tier} /></span>
            </span>
          </Link>

          <dl className="mt-5 grid grid-cols-2 gap-4 rounded-2xl bg-bg p-4">
            <div><dt className="text-xs text-mute">Tipo de serviço</dt><dd className="font-bold">{o.format}{dur ? ` · ${dur}` : ""}</dd></div>
            <div><dt className="text-xs text-mute">Prazo de conclusão</dt><dd className="font-bold">⏱ {formatHours(o.deliveryHours ?? o.deliveryDays * 24)}</dd></div>
          </dl>

          {o.description && (
            <section className="mt-5">
              <h2 className="mb-1.5 font-bold">Sobre</h2>
              <p className="whitespace-pre-line rounded-2xl bg-brand-soft/60 p-4 text-[.95rem] text-ink-soft">{o.description}</p>
            </section>
          )}

          <div className="mt-6 flex flex-col gap-3">
            {quota && <QuotaMeter q={quota} role={me.role} />}
            <HireForm offerId={o.id} price={o.price} platforms={platforms} defaultPlatform={o.platform} addons={o.addons}
              canHire={!reason} reason={reason} />
          </div>
          {mine && <Link href="/perfil/servicos" className="btn btn-ghost mt-3 w-full">Editar meus serviços</Link>}
          <p className="mt-3 text-xs text-mute">Pagamento protegido: o valor fica retido pela Influ e só é liberado quando a publicação sair.</p>
        </div>
      </div>

      {others.length > 0 && (
        <section className="mt-12">
          <h2 className="section-title mb-4">Mais serviços de {u.name.split(" ")[0]}</h2>
          <div className="rail">
            {others.map((s) => <ServiceCard key={s.id} s={{ ...s, userId: u.id, name: u.name, avatarUrl: u.avatarUrl, handle: inf.handle, rating: inf.rating, reviewsCount: inf.reviewsCount }} />)}
          </div>
        </section>
      )}
    </div>
  );
}
