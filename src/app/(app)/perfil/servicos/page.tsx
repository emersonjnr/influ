import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, offers } from "@/db";
import { requireUser } from "@/lib/auth";
import { PLATFORM_LABEL, brl, formatDuration } from "@/lib/constants";
import { OfferForm } from "@/components/offer-form";
import { toggleOfferAction } from "@/app/actions";
import { ActionForm } from "@/components/forms";
import { planLimits, isPro } from "@/lib/plans";

export const metadata = { title: "Serviços" };

export default async function Servicos() {
  const me = await requireUser();
  if (!me.influencer) redirect("/perfil");
  const list = await db.select().from(offers).where(eq(offers.influencerId, me.influencer.id)).orderBy(asc(offers.platform), asc(offers.price));
  const platforms = me.influencer.platforms.length ? me.influencer.platforms : ["INSTAGRAM"];
  const byPlatform = Object.groupBy(list, (o) => o.platform);

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <p className="text-mute">Cada divulgação que você faz vira um item da vitrine, com foto, formato, duração e preço.{" "}
          <span className="font-semibold text-ink-soft">{list.filter((o) => o.active).length} de {planLimits(me).activeOffers} ativos no seu plano.</span>
          {!isPro(me) && <> <a href="/planos" className="font-semibold text-violet underline">Pro: até 20</a></>}
        </p>
        <a href="/anunciar" className="btn btn-hot">Anunciar novo serviço</a>
      </div>

      {Object.entries(byPlatform).map(([platform, items]) => (
        <section key={platform}>
          <h2 className="mb-2 text-lg font-bold">{PLATFORM_LABEL[platform] ?? platform}</h2>
          <ul className="flex flex-col gap-2">
            {items!.map((o) => (
              <li key={o.id} className={`panel p-4 ${o.active ? "" : "opacity-60"}`}>
                <div className="flex flex-wrap items-center gap-3">
                  {o.imageUrl ? <img src={o.imageUrl} alt="" className="size-16 rounded-xl object-cover" /> : <span className="grid size-16 place-items-center rounded-xl bg-brand-soft text-xs font-bold text-brand-deep">{o.format}</span>}
                  <div className="min-w-0 flex-1">
                    <p className="font-bold">{o.title} {!o.active && <span className="tag ml-1">pausado</span>}</p>
                    <p className="text-sm text-mute">
                      {[o.format, formatDuration(o.durationSec), `publica em até ${o.deliveryDays} dias`].filter(Boolean).join(" · ")}
                    </p>
                    {o.description && <p className="mt-1 text-sm text-ink-soft">{o.description}</p>}
                  </div>
                  <b className="display text-lg text-jade">{brl(o.price)}</b>
                  <ActionForm action={toggleOfferAction} hidden={{ id: o.id }} className="flex flex-col items-end gap-1">
                    <button className="btn btn-ghost btn-sm">{o.active ? "Pausar" : "Reativar"}</button>
                  </ActionForm>
                </div>
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-semibold text-plum">Editar</summary>
                  <div className="mt-3"><OfferForm offer={o} platforms={platforms} /></div>
                </details>
              </li>
            ))}
          </ul>
        </section>
      ))}

      <section className="panel p-5">
        <h2 className="display mb-3 text-lg font-bold">Novo serviço</h2>
        <OfferForm platforms={platforms} />
      </section>
    </div>
  );
}
