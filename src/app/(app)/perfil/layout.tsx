// "Meu painel": área onde influenciador e marca gerenciam o que aparece para os outros.
import Link from "next/link";
import { redirect } from "next/navigation";
import { and, eq, sql } from "drizzle-orm";
import { db, offers, portfolioItems, socialAccounts, campaigns, brandProducts } from "@/db";
import { requireUser } from "@/lib/auth";
import { Medal } from "@/components/ui";
import { Tabs } from "@/components/tabs";

export default async function PerfilLayout({ children }: { children: React.ReactNode }) {
  const me = await requireUser();
  if (me.role === "ADMIN") redirect("/admin");
  const inf = me.influencer, br = me.brand;
  const count = async (q: Promise<{ n: number }[]>) => (await q)[0].n;
  const n = sql<number>`count(*)::int`;
  const [nOffers, nPortfolio, nSocial, nCampaigns, nProducts] = await Promise.all([
    inf ? count(db.select({ n }).from(offers).where(and(eq(offers.influencerId, inf.id), eq(offers.active, true)))) : 0,
    count(db.select({ n }).from(portfolioItems).where(eq(portfolioItems.userId, me.id))),
    inf ? count(db.select({ n }).from(socialAccounts).where(eq(socialAccounts.userId, me.id))) : 0,
    br ? count(db.select({ n }).from(campaigns).where(eq(campaigns.brandId, br.id))) : 0,
    br ? count(db.select({ n }).from(brandProducts).where(eq(brandProducts.brandId, br.id))) : 0,
  ]);

  // Completude: perfis completos passam confiança e fecham mais parcerias
  const checks: [boolean, string][] = inf ? [
    [!!me.avatarUrl, "foto"], [!!me.coverUrl, "capa"], [inf.bio.length > 40, "bio"],
    [nSocial > 0, "redes sociais"], [!!(inf.audienceGender && inf.audienceAge), "dados do público"],
    [nOffers > 0, "um serviço"], [nPortfolio > 0, "um trabalho no portfólio"],
  ] : [
    [!!me.avatarUrl, "logo"], [!!me.coverUrl, "capa"], [br!.description.length > 40, "descrição"],
    [Object.keys(br!.socialLinks).length > 0 || !!br!.website, "site ou redes"], [!!br!.lookingFor, "que influenciador procura"],
    [nCampaigns > 0, "uma campanha"], [nPortfolio > 0, "um case"],
  ];
  const pct = Math.round((checks.filter(([ok]) => ok).length / checks.length) * 100);
  const missing = checks.filter(([ok]) => !ok).map(([, l]) => l);

  const tabs = inf ? [
    { href: "/perfil", label: "Dados e imagens" },
    { href: "/perfil/redes", label: "Redes sociais", count: nSocial },
    { href: "/perfil/servicos", label: "Serviços", count: nOffers },
    { href: "/perfil/portfolio", label: "Portfólio", count: nPortfolio },
    { href: "/perfil/agencia", label: "Agência" },
  ] : [
    { href: "/perfil", label: "Dados e imagens" },
    { href: "/perfil/campanhas", label: "Campanhas", count: nCampaigns },
    { href: "/perfil/produtos", label: "Produtos", count: nProducts },
    { href: "/perfil/portfolio", label: "Cases", count: nPortfolio },
    { href: "/perfil/integracao", label: "Cupons e integração" },
  ];

  return (
    <div className="mx-auto max-w-4xl">
      <div className="mb-5 flex flex-wrap items-end justify-between gap-3">
        <div>
          <h1 className="text-[1.9rem] font-bold sm:text-[2.3rem]">Meu painel</h1>
          <p className="mt-1 text-mute">Tudo o que {inf ? "as marcas" : "os influenciadores"} veem sobre você, em um só lugar.</p>
        </div>
        <div className="flex items-center gap-2">
          <Medal tier={(inf?.tier ?? br?.tier)!} />
          <Link href={inf ? `/influenciadores/${me.id}` : `/marcas/${me.id}`} className="btn btn-ghost btn-sm">Ver perfil público</Link>
        </div>
      </div>

      <section className="panel mb-6 flex flex-wrap items-center gap-4 p-4">
        <div className="relative size-14 shrink-0">
          <svg viewBox="0 0 36 36" className="size-full -rotate-90" aria-hidden>
            <circle cx="18" cy="18" r="15.5" fill="none" stroke="var(--color-line)" strokeWidth="3.5" />
            <circle cx="18" cy="18" r="15.5" fill="none" stroke={pct === 100 ? "var(--color-jade)" : "var(--color-plum)"} strokeWidth="3.5" strokeLinecap="round" strokeDasharray={`${pct * 0.974} 97.4`} />
          </svg>
          <span className="absolute inset-0 grid place-items-center text-sm font-bold">{pct}%</span>
        </div>
        <div className="min-w-0 flex-1 basis-48">
          <p className="font-bold">{pct === 100 ? "Perfil completo" : "Complete seu perfil"}</p>
          <p className="text-sm text-mute">{missing.length ? `Falta: ${missing.join(", ")}.` : "Perfis completos passam mais confiança e fecham mais parcerias."}</p>
        </div>
        <Link href="/destaque" className="btn btn-sm w-full sm:w-auto">Ficar em destaque</Link>
      </section>

      <Tabs items={tabs} />
      {children}
    </div>
  );
}
