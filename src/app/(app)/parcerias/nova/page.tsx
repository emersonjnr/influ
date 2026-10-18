import Link from "next/link";
import { notFound, redirect } from "next/navigation";
import { and, eq } from "drizzle-orm";
import { db, users, campaigns, offers, deals } from "@/db";
import { requireUser } from "@/lib/auth";
import { PLATFORMS, PLATFORM_LABEL, brl, canInteract, formatDuration } from "@/lib/constants";
import { Avatar, Medal, PageTitle } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { createDealAction } from "@/app/actions";
import { QuotaMeter } from "@/components/quota-meter";
import { PaymentFields } from "@/components/payment-fields";
import { DealOptionsFields } from "../[id]/extras";
import { quotaStatus } from "@/lib/quota";

export const metadata = { title: "Nova proposta" };

export default async function NovaParceria({ searchParams }: { searchParams: Promise<{ com?: string; campanha?: string; oferta?: string; repetir?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  // "Repetir parceria": copia os termos de uma parceria concluída
  const previous = sp.repetir ? await db.query.deals.findFirst({ where: eq(deals.id, sp.repetir) }) : null;
  if (previous && previous.brandId !== me.id && previous.influencerId !== me.id) notFound();
  if (previous) sp.com = previous.brandId === me.id ? previous.influencerId : previous.brandId;
  if (me.role === "ADMIN" || !sp.com) redirect("/explorar");
  const other = await db.query.users.findFirst({ where: eq(users.id, sp.com), with: { influencer: true, brand: true } });
  if (!other || other.role === me.role) notFound();
  const campaign0 = sp.campanha ? await db.query.campaigns.findFirst({ where: eq(campaigns.id, sp.campanha) }) : null;
  const campaign = campaign0 && (!campaign0.publishAt || campaign0.publishAt <= new Date()) ? campaign0 : null; // agendada ainda não aceita candidatos
  const offer = sp.oferta ? await db.query.offers.findFirst({ where: eq(offers.id, sp.oferta) }) : null;
  if (campaign) {
    const existing = await db.query.deals.findFirst({ where: and(eq(deals.campaignId, campaign.id), eq(deals.influencerId, me.id)) });
    if (existing) redirect(`/parcerias/${existing.id}`);
  }
  const myTier = me.influencer?.tier ?? me.brand!.tier;
  const otherTier = other.influencer?.tier ?? other.brand!.tier;
  const ok = canInteract(myTier, otherTier);
  const quota = previous ? null : await quotaStatus(me); // repetir parceria não gasta cota

  // produtos da campanha entram nas entregas; o catálogo da marca aparece para escolher a permuta
  const { productsByIds, listProducts, productLine } = await import("@/lib/products");
  const campProducts = campaign ? (await productsByIds(campaign.productIds)).filter((p) => p.active) : [];
  const catalog = me.brand ? await listProducts(me.brand.id, true) : [];
  const offerLine = offer && `- ${offer.format}${offer.durationSec ? ` de ${formatDuration(offer.durationSec)}` : ""} no ${PLATFORM_LABEL[offer.platform]}${offer.description ? `: ${offer.description}` : ""}`;
  const def = previous ? {
    title: previous.title, deliverables: previous.deliverables, platform: previous.platform, amount: previous.amount, days: null as number | null,
  } : {
    title: campaign?.title ?? offer?.title ?? "",
    deliverables: campaign ? [campaign.deliverables, ...(campProducts.length ? ["Produtos:", ...campProducts.map(productLine)] : [])].join("\n") : offerLine ?? "",
    platform: offer?.platform ?? campaign?.platforms[0] ?? other.influencer?.platforms[0] ?? me.influencer?.platforms[0] ?? "INSTAGRAM",
    amount: offer?.price ?? (me.influencer ? Math.max(me.influencer.priceFrom, Math.min(campaign?.budget ?? 0, me.influencer.priceFrom * 2)) : other.influencer?.priceFrom ?? 0),
    days: offer?.deliveryDays ?? null,
  };
  const deadlineDefault = def.days ? new Date(Date.now() + def.days * 86400_000).toISOString().slice(0, 10) : "";

  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title={previous ? "Repetir parceria" : campaign ? "Participar da campanha" : "Nova proposta"}
        sub={previous ? "Os termos da parceria anterior já vêm preenchidos. Ajuste o que precisar." : "A proposta abre um chat. Vocês ajustam tudo por lá antes do contrato."} />
      <div className="panel mb-4 flex items-center gap-3 p-4">
        <Avatar name={other.brand?.companyName ?? other.name} size={46} />
        <div className="flex-1"><p className="font-bold">{other.brand?.companyName ?? other.name}</p><p className="text-sm text-mute">{other.influencer?.handle ?? other.brand?.segment} · {other.city}/{other.state}</p></div>
        <Medal tier={otherTier} />
      </div>
      {!ok ? (
        <p className="rounded-2xl bg-alert-soft p-4 text-alert">Os níveis são incompatíveis. <Link href="/explorar" className="underline">Voltar para a busca</Link></p>
      ) : (
        <ActionForm action={createDealAction} hidden={{ otherUserId: other.id, campaignId: campaign?.id ?? "", repeatOfId: previous?.id ?? "" }} className="panel flex flex-col gap-4 p-5 sm:p-7">
          {quota && <QuotaMeter q={quota} role={me.role} />}
          <label className="field"><span>Título</span><input name="title" className="input" defaultValue={def.title} required /></label>
          <PaymentFields locked={me.role !== "BRAND"} defaultType={me.role === "BRAND" ? previous?.paymentType ?? "DINHEIRO" : "DINHEIRO"} defaultAmount={def.amount ? (def.amount / 100).toFixed(0) : ""}
            defaultBarter={previous?.barterDescription ?? ""} defaultBarterValue={previous?.barterValue ? (previous.barterValue / 100).toFixed(0) : ""}
            products={catalog.map((p) => ({ id: p.id, name: p.name, price: p.price }))} />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="field"><span>Rede</span>
              <select name="platform" className="input" defaultValue={def.platform}>{PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</select>
            </label>
            <label className="field"><span>Prazo (opcional)</span><input name="deadline" type="date" className="input" defaultValue={deadlineDefault} /></label>
          </div>
          {campaign && <p className="-mt-2 text-sm text-mute">Orçamento informado pela marca: {brl(campaign.budget)}</p>}
          {me.role === "BRAND" && <DealOptionsFields scriptRequired={previous?.scriptRequired ?? false} recurring={previous?.recurring ?? false} />}
          <label className="field"><span>Entregas</span><textarea name="deliverables" className="input min-h-28" defaultValue={def.deliverables} required /></label>
          <label className="field"><span>Mensagem</span><textarea name="message" className="input" placeholder={me.influencer ? "Conte por que você combina com a campanha e como faria o conteúdo." : "Apresente a marca e o que espera da parceria."} /></label>
          <SubmitButton pending="Enviando…">Enviar proposta</SubmitButton>
        </ActionForm>
      )}
    </div>
  );
}
