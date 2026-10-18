// PLANOS — página pública (serve para quem vai assinar E para mostrar a investidores)
// Mostra: o que cada plano faz, o que cada tipo de conta enxerga e como a Influ ganha dinheiro.
import type { Metadata } from "next";
import Link from "next/link";
import { getCurrentUser } from "@/lib/auth";
import { LIMITS, PLAN_PRICE, TIER_VS_PLAN, activePlan, comparison, type PlanRole, type Row } from "@/lib/plans";
import { BOOST_PLANS, FEE_PERCENT, brl, dateBR } from "@/lib/constants";
import { CREDIT_PACK } from "@/lib/quota";
import { ActionForm, SubmitButton } from "@/components/forms";
import { autoRenewAction, subscribeProAction } from "@/app/actions";

export const metadata: Metadata = { title: "Planos", description: "Grátis para começar. Pro para quem fecha muitas parcerias. A comissão é igual para todos." };

export default async function PlanosPage() {
  const me = await getCurrentUser();
  const myRole = me && (me.role === "INFLUENCER" || me.role === "BRAND") ? (me.role as PlanRole) : null;
  const roles: PlanRole[] = myRole === "BRAND" ? ["BRAND", "INFLUENCER"] : ["INFLUENCER", "BRAND"];

  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-5xl items-center justify-between gap-3 px-4">
          <Link href="/" className="display text-[1.75rem] font-extrabold tracking-tight text-brand">influ</Link>
          <nav className="flex gap-4 text-sm font-semibold text-ink-soft">
            <a href="#acesso" className="hover:text-brand">Quem vê o quê</a>
            <a href="#receita" className="hidden hover:text-brand sm:inline">Como a Influ ganha</a>
            <Link href={me ? "/painel" : "/login"} className="text-brand-deep">{me ? "Voltar ao app" : "Entrar"}</Link>
          </nav>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-4 py-8">
        <h1 className="text-[clamp(1.8rem,6vw,2.6rem)] font-extrabold leading-tight">Grátis para começar.<br className="sm:hidden" /> Pro para quem fecha muito.</h1>
        <p className="mt-2 max-w-[60ch] text-ink-soft">
          Dá para fechar parcerias e receber sem pagar mensalidade. O Pro tira os limites e libera ferramentas.
          <b className="text-ink"> A comissão é a mesma ({FEE_PERCENT}%) para todo mundo</b>: o plano compra ferramentas, nunca vantagem na negociação.
        </p>

        {roles.map((role) => <PlanSection key={role} role={role} me={myRole === role ? me : null} anon={!me} />)}

        <section className="mt-12" id="nivel">
          <h2 className="text-2xl font-extrabold">Nível não é plano</h2>
          <p className="mt-2 max-w-[70ch] text-ink-soft">{TIER_VS_PLAN}</p>
        </section>

        <AccessMatrix />
        <RevenueModel />

        <p className="mt-10 text-center text-sm text-mute">
          Preços em reais, por mês, debitados do saldo da carteira. Cancele a renovação quando quiser; o Pro vale até o fim do período pago.{" "}
          <Link href="/termos#taxas" className="underline">Termos de Uso</Link>
        </p>
      </main>
    </div>
  );
}

function PlanSection({ role, me, anon }: { role: PlanRole; me: Awaited<ReturnType<typeof getCurrentUser>>; anon: boolean }) {
  const rows = comparison(role);
  const isBrand = role === "BRAND";
  const pro = me ? activePlan(me) === "PRO" : false;
  const L = LIMITS[role];
  return (
    <section className="mt-10" id={isBrand ? "marcas" : "criadores"} data-testid={`plans-${role}`}>
      <h2 className="text-2xl font-extrabold">{isBrand ? "Para marcas" : "Para criadores de conteúdo"}</h2>
      <div className="mt-4 grid grid-cols-1 gap-4 md:grid-cols-2">
        <article className={`panel flex flex-col p-5 ${me && !pro ? "ring-2 ring-brand" : ""}`}>
          <p className="font-bold text-ink-soft">Grátis</p>
          <p className="display mt-1 text-4xl font-extrabold">R$ 0</p>
          <p className="mt-2 text-sm text-mute">{isBrand
            ? `${L.GRATIS.dailyStarts} propostas por dia, ${L.GRATIS.openCampaigns} campanhas abertas, contrato e pagamento protegido.`
            : `${L.GRATIS.dailyStarts} candidaturas por dia, ${L.GRATIS.activeOffers} serviços na vitrine, contrato e pagamento protegido.`}</p>
          {me && !pro && <p className="mt-auto pt-4 text-sm font-bold text-brand-deep">✓ Seu plano atual</p>}
          {anon && <Link href="/cadastro" className="btn btn-ghost mt-auto w-full">Criar conta grátis</Link>}
        </article>
        <article className={`panel relative flex flex-col p-5 ${pro ? "ring-2 ring-violet" : ""}`}>
          <span className="absolute right-4 top-4 rounded-full bg-violet px-2 py-0.5 text-xs font-bold text-white">{isBrand ? "Marca Pro" : "Criador Pro"}</span>
          <p className="font-bold text-ink-soft">Pro</p>
          <p className="display mt-1 text-4xl font-extrabold">{brl(PLAN_PRICE[role])}<span className="text-base font-semibold text-mute">/mês</span></p>
          <p className="mt-2 text-sm text-mute">{isBrand
            ? `${L.PRO.dailyStarts} propostas por dia, ${L.PRO.openCampaigns} campanhas, agendamento, público completo dos criadores e ${L.PRO.boostDiscount * 100}% off no destaque.`
            : `${L.PRO.dailyStarts} candidaturas por dia, ${L.PRO.activeOffers} serviços, portfólio maior, quem salvou seu perfil e ${L.PRO.boostDiscount * 100}% off no destaque.`}</p>
          <div className="mt-auto pt-4">
            {me ? (pro ? (
              <div className="flex flex-col gap-2 text-sm">
                <p className="font-bold text-violet">⭐ Você é Pro até {dateBR(me.planUntil)}</p>
                <ActionForm action={autoRenewAction} hidden={{ on: me.planAutoRenew ? "0" : "1" }}>
                  <p className="text-mute">Renovação automática: <b>{me.planAutoRenew ? "ligada" : "desligada"}</b>.</p>
                  <button className="mt-1 text-sm font-semibold text-brand-deep underline">{me.planAutoRenew ? "Desligar renovação" : "Ligar renovação"}</button>
                </ActionForm>
              </div>
            ) : (
              <ActionForm action={subscribeProAction} className="flex flex-col gap-1">
                <SubmitButton className="btn w-full btn-pro" pending="Assinando…">Assinar o Pro</SubmitButton>
                <p className="text-center text-xs text-mute">Sai do saldo da carteira (você tem {brl(me.balance)}). <Link href="/carteira" className="underline">Adicionar saldo</Link></p>
              </ActionForm>
            )) : anon ? <Link href="/cadastro" className="btn w-full btn-pro">Começar grátis e virar Pro depois</Link> : null}
          </div>
        </article>
      </div>

      <div className="panel mt-4 overflow-x-auto">
        <table className="w-full min-w-[30rem] text-sm">
          <caption className="sr-only">Comparação dos planos {isBrand ? "para marcas" : "para criadores"}</caption>
          <thead><tr className="border-b border-line text-left text-mute">
            <th scope="col" className="p-3 font-semibold">Recurso</th><th scope="col" className="p-3 text-center font-semibold">Grátis</th><th scope="col" className="p-3 text-center font-semibold text-violet">Pro</th>
          </tr></thead>
          <tbody>{rows.map((r) => <CompareRow key={r.label} r={r} />)}</tbody>
        </table>
      </div>
    </section>
  );
}

function Cell({ v }: { v: string | boolean }) {
  if (v === true) return <span className="font-bold text-jade" aria-label="Sim">✓</span>;
  if (v === false) return <span className="text-mute" aria-label="Não">—</span>;
  return <span className="font-semibold">{v}</span>;
}
function CompareRow({ r }: { r: Row }) {
  return (
    <tr className="border-b border-line last:border-0">
      <th scope="row" className="p-3 text-left font-medium">{r.label}{r.hint && <span className="block text-xs font-normal text-mute">{r.hint}</span>}</th>
      <td className="p-3 text-center"><Cell v={r.free} /></td>
      <td className="p-3 text-center"><Cell v={r.pro} /></td>
    </tr>
  );
}

// ------------------------------------------------------------
// Quem vê o quê: divisão de acesso aos dados (pergunta clássica de investidor e de LGPD)
// ------------------------------------------------------------
const ACCESS: { what: string; brandFree: string; brandPro: string; creatorFree: string; creatorPro: string }[] = [
  { what: "Perfis de quem é do seu nível ou vizinho", brandFree: "✓", brandPro: "✓", creatorFree: "✓", creatorPro: "✓" },
  { what: "Perfis de níveis distantes (ex.: Bronze ↔ Diamante)", brandFree: "—", brandPro: "—", creatorFree: "—", creatorPro: "—" },
  { what: "Seguidores, nichos, redes, preços e serviços", brandFree: "✓", brandPro: "✓", creatorFree: "✓", creatorPro: "✓" },
  { what: "Números comprovados na Influ (entregas, prazos, avaliações)", brandFree: "✓", brandPro: "✓", creatorFree: "✓", creatorPro: "✓" },
  { what: "Público do criador: resumo (sexo e faixa principal)", brandFree: "✓", brandPro: "✓", creatorFree: "Só o seu", creatorPro: "Só o seu" },
  { what: "Público do criador: completo (faixas etárias, cidade, engajamento)", brandFree: "—", brandPro: "✓", creatorFree: "Só o seu", creatorPro: "Só o seu" },
  { what: "Quem salvou seu perfil nos favoritos", brandFree: "Só o número", brandPro: "Nomes", creatorFree: "Só o número", creatorPro: "Nomes" },
  { what: "Chat de uma parceria", brandFree: "Só as partes", brandPro: "Só as partes", creatorFree: "Só as partes", creatorPro: "Só as partes" },
  { what: "E-mail, telefone, CPF, saldo e chave Pix de outra pessoa", brandFree: "Nunca", brandPro: "Nunca", creatorFree: "Nunca", creatorPro: "Nunca" },
];
function AccessMatrix() {
  return (
    <section className="mt-12" id="acesso">
      <h2 className="text-2xl font-extrabold">Quem vê o quê</h2>
      <p className="mt-2 max-w-[70ch] text-ink-soft">Os dados de contato e de pagamento nunca aparecem para outra conta: toda negociação passa pelo chat protegido. O Pro libera mais <b className="text-ink">análise</b>, não mais dados pessoais.</p>
      <div className="panel mt-4 overflow-x-auto">
        <table className="w-full min-w-[40rem] text-sm">
          <caption className="sr-only">O que cada tipo de conta e plano consegue ver</caption>
          <thead>
            <tr className="border-b border-line text-mute">
              <th scope="col" rowSpan={2} className="p-3 text-left font-semibold">Informação</th>
              <th scope="colgroup" colSpan={2} className="p-2 text-center font-semibold">Marca</th>
              <th scope="colgroup" colSpan={2} className="p-2 text-center font-semibold">Criador</th>
            </tr>
            <tr className="border-b border-line text-xs text-mute">
              <th scope="col" className="p-2">Grátis</th><th scope="col" className="p-2 text-violet">Pro</th>
              <th scope="col" className="p-2">Grátis</th><th scope="col" className="p-2 text-violet">Pro</th>
            </tr>
          </thead>
          <tbody>
            {ACCESS.map((r) => (
              <tr key={r.what} className="border-b border-line last:border-0">
                <th scope="row" className="p-3 text-left font-medium">{r.what}</th>
                {[r.brandFree, r.brandPro, r.creatorFree, r.creatorPro].map((v, i) => (
                  <td key={i} className={`p-2 text-center ${v === "✓" ? "font-bold text-jade" : v === "—" || v === "Nunca" ? "text-mute" : "font-semibold"}`}>{v}</td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  );
}

// ------------------------------------------------------------
// Como a Influ ganha dinheiro (para o pitch)
// ------------------------------------------------------------
function RevenueModel() {
  const lines = [
    { t: `Comissão de ${FEE_PERCENT}%`, d: "Sobre cada parceria paga e concluída (mínimo de R$ 5). Cresce junto com o volume transacionado.", k: "Transacional" },
    { t: "Planos Pro", d: `${brl(PLAN_PRICE.INFLUENCER)}/mês para criadores e ${brl(PLAN_PRICE.BRAND)}/mês para marcas. Receita recorrente e previsível.`, k: "Recorrente" },
    { t: "Destaque e patrocinados", d: `A partir de ${brl(BOOST_PLANS[0].base)} por ${BOOST_PLANS[0].days} dias. Aparece no topo e em cards “Patrocinado” entre os resultados, sempre identificado.`, k: "Mídia" },
    { t: "Pacotes extras", d: `+${CREDIT_PACK.size} por ${brl(CREDIT_PACK.price)} para quem precisa de mais candidaturas ou propostas no dia, sem assinar.`, k: "Avulso" },
  ];
  return (
    <section className="mt-12" id="receita">
      <h2 className="text-2xl font-extrabold">Como a Influ ganha dinheiro</h2>
      <p className="mt-2 max-w-[70ch] text-ink-soft">Quatro fontes que se reforçam: o Grátis traz volume, o volume gera comissão, quem usa muito vira Pro e quem quer aparecer mais compra destaque. A popularidade da comunidade (hype) é igual para todos e não se compra.</p>
      <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
        {lines.map((l) => (
          <li key={l.t} className="panel p-4">
            <span className="tag">{l.k}</span>
            <p className="mt-2 font-extrabold">{l.t}</p>
            <p className="text-sm text-ink-soft">{l.d}</p>
          </li>
        ))}
      </ul>
    </section>
  );
}
