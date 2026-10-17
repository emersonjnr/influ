import Link from "next/link";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getSession } from "@/lib/auth";
import { TIERS, TIER_INFO } from "@/lib/constants";
import { Medal } from "@/components/ui";
import { SuccessCases } from "@/components/success-cases";
import { successCases } from "@/lib/cases";

export const dynamic = "force-dynamic";

const PAIRS: Record<string, [string, string]> = {
  BRONZE: ["Lari, 8 mil seguidores em Joinville", "Padaria do Seu Zé"],
  PRATA: ["Juliana, 48 mil, fitness em Floripa", "Moda Vale, Blumenau"],
  OURO: ["Carol, 420 mil, moda em SP", "Glow Cosméticos"],
  DIAMANTE: ["Duda, 3,2 milhões", "Banco Aurora"],
};

const STEPS = [
  ["Encontre", "Marca busca influenciador por nicho, cidade e nota. Influenciador busca campanhas abertas."],
  ["Negocie no chat", "Valor, prazo e entregas combinados num só lugar, com histórico completo."],
  ["Assine o contrato", "Gerado a partir da conversa e assinado pelas duas partes dentro do app."],
  ["Pagamento retido", "A marca deposita na hora. O dinheiro fica guardado até a publicação sair."],
  ["Entregue e receba", "Publicou, a marca aprova e o valor é liberado. Se ela sumir, libera sozinho em 3 dias."],
];

export default async function Home() {
  const session = await getSession();
  const cases = await successCases(8);
  const [stats] = await db.execute<{ inf: number; brands: number; camps: number }>(sql`
    select (select count(*)::int from influencer_profiles) as inf,
           (select count(*)::int from brand_profiles) as brands,
           (select count(*)::int from campaigns where open) as camps`).then((r) => r.rows);

  return (
    <div className="min-h-dvh">
      <header className="mx-auto flex h-16 max-w-6xl items-center justify-between px-4">
        <span className="display text-[1.8rem] font-extrabold tracking-tight text-brand">influ</span>
        <div className="flex gap-2">
          {session ? (
            <Link href="/painel" className="btn">Abrir o painel</Link>
          ) : (
            <>
              <Link href="/login" className="btn btn-ghost">Entrar</Link>
              <Link href="/cadastro" className="btn">Criar conta</Link>
            </>
          )}
        </div>
      </header>

      <section className="mx-auto grid grid-cols-1 max-w-6xl items-center gap-10 px-4 pb-16 pt-8 md:grid-cols-[1.05fr_1fr] md:pt-16">
        <div>
          <h1 className="text-[2.7rem] font-extrabold leading-[1.02] sm:text-[3.8rem]">
            Parceria do seu tamanho.
          </h1>
          <p className="mt-5 max-w-[46ch] text-lg text-ink-soft">
            A Influ conecta influenciadores e marcas do mesmo nível — da padaria do bairro ao banco nacional — e cuida do
            contrato e do pagamento até a publicação ir ao ar.
          </p>
          <div className="mt-8 flex flex-wrap gap-3">
            <Link href="/cadastro?tipo=BRAND" className="btn btn-hot h-12 px-6 text-base">Sou marca</Link>
            <Link href="/cadastro?tipo=INFLUENCER" className="btn btn-ghost h-12 px-6 text-base">Sou influenciador</Link>
          </div>
          <p className="mt-6 text-sm text-mute">
            {stats.inf} influenciadores · {stats.brands} marcas · {stats.camps} campanhas abertas agora
          </p>
        </div>

        {/* A escada de níveis: o conceito central do produto */}
        <ol className="flex flex-col-reverse gap-2.5" aria-label="Níveis da Influ">
          {TIERS.map((t, i) => (
            <li key={t} className={`tierline-${t} panel relative overflow-hidden p-4`}
              style={{ marginLeft: `${(3 - i) * 0}rem`, marginRight: `${i * 1.4}rem` }}>
              <span className="absolute inset-y-0 left-0 w-1.5" style={{ background: "var(--tier)" }} />
              <div className="flex items-center justify-between gap-3 pl-2">
                <Medal tier={t} />
                <span className="text-right text-xs text-mute">{TIER_INFO[t].influencer}</span>
              </div>
              <p className="mt-2 pl-2 text-[.95rem]">
                <b>{PAIRS[t][0]}</b> <span className="text-mute">fecha com</span> <b>{PAIRS[t][1]}</b>
              </p>
            </li>
          ))}
        </ol>
      </section>

      <section className="bg-gradient-to-br from-brand-deep via-brand to-[#0a8fb0] py-16 text-white">
        <div className="mx-auto max-w-6xl px-4">
          <h2 className="max-w-[24ch] text-[2rem] font-bold sm:text-[2.4rem]">Do primeiro “oi” ao dinheiro na conta, tudo dentro do app.</h2>
          <ol className="mt-10 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-5">
            {STEPS.map(([t, d], i) => (
              <li key={t} className="border-t border-white/20 pt-4">
                <span className="display text-3xl font-extrabold text-white/60">{i + 1}</span>
                <p className="mt-1 font-semibold">{t}</p>
                <p className="mt-1 text-sm text-white/85">{d}</p>
              </li>
            ))}
          </ol>
        </div>
      </section>

      {cases.length > 0 && (
        <div className="mx-auto max-w-6xl px-4 pt-14"><SuccessCases items={cases} title="Parcerias que deram certo na Influ" linkProfiles={false} /></div>
      )}

      <section className="mx-auto grid grid-cols-1 max-w-6xl gap-8 px-4 py-16 md:grid-cols-2 lg:grid-cols-4">
        <div>
          <h3 className="text-xl font-bold">Vitrine como um cardápio</h3>
          <p className="mt-2 text-ink-soft">Serviços com foto, preço e prazo; influenciadores e marcas com nota, selos e seguidores por rede. Escolheu, contratou.</p>
        </div>
        <div>
          <h3 className="text-xl font-bold">Busca que entende português</h3>
          <p className="mt-2 text-ink-soft">Escreva “influenciadora fitness de Joinville que faz Reels até R$ 500” e a IA monta os filtros.</p>
        </div>
        <div>
          <h3 className="text-xl font-bold">Chat que protege os dois lados</h3>
          <p className="mt-2 text-ink-soft">Telefone, e-mail ou “me chama no zap” são ocultados antes de chegar ao outro lado. Quem insiste tem o chat bloqueado.</p>
        </div>
        <div>
          <h3 className="text-xl font-bold">Briefing e contrato em segundos</h3>
          <p className="mt-2 text-ink-soft">A marca descreve a ideia em uma frase; a IA escreve o briefing. O contrato sai da própria negociação.</p>
        </div>
      </section>

      <section className="border-t border-line">
        <div className="mx-auto grid max-w-6xl grid-cols-1 gap-8 px-4 py-16 md:grid-cols-[1fr_1.2fr]">
          <div>
            <h2 className="text-[2rem] font-bold">Como a Influ ganha dinheiro</h2>
            <p className="mt-2 max-w-[44ch] text-ink-soft">Duas receitas que crescem juntas: quanto mais parcerias acontecem, mais gente quer aparecer primeiro.</p>
          </div>
          <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="panel p-5">
              <dt className="font-semibold">Comissão por parceria</dt>
              <dd className="display mt-1 text-[2.2rem] font-extrabold text-jade">10%</dd>
              <dd className="text-sm text-mute">Descontada do valor retido quando a entrega é aprovada. A marca paga o preço combinado, sem taxa extra.</dd>
            </div>
            <div className="panel p-5">
              <dt className="font-semibold">Destaque no feed</dt>
              <dd className="display mt-1 text-[2.2rem] font-extrabold text-jade">a partir de R$ 29</dd>
              <dd className="text-sm text-mute">Perfis e campanhas pagam para aparecer no topo das buscas do seu nível. O preço sobe com o nível.</dd>
            </div>
          </dl>
        </div>
      </section>

      <footer className="border-t border-line py-8 text-center text-sm text-mute">
        Influ · MVP de demonstração · pagamentos simulados
      </footer>
    </div>
  );
}
