import Link from "next/link";
import { LEGAL } from "@/lib/legal";
import { waitlistOpen } from "@/lib/waitlist";
import { sql } from "drizzle-orm";
import { db } from "@/db";
import { getSession } from "@/lib/auth";
import { TIERS, TIER_INFO, PROMO_FREE_DEALS, PROMO_UNTIL, promoActive } from "@/lib/constants";
import { HeroBackdrop, HeroCards } from "@/components/hero";
import { SuccessCases } from "@/components/success-cases";
import { successCases } from "@/lib/cases";

export const dynamic = "force-dynamic";

const PAIRS: Record<string, [string, string]> = {
  BRONZE: ["Lari, 8 mil seguidores em Joinville", "Padaria do Seu Zé"],
  PRATA: ["Juliana, 48 mil, fitness em Floripa", "Moda Vale, Blumenau"],
  OURO: ["Carol, 420 mil, moda em SP", "Glow Cosméticos"],
  DIAMANTE: ["Duda, 3,2 milhões", "Banco Aurora"],
};

const TIER_EMOJI: Record<string, string> = { BRONZE: "🥉", PRATA: "🥈", OURO: "🥇", DIAMANTE: "💎" };
const NICHES = [["🍔", "Gastronomia"], ["💪", "Fitness"], ["👗", "Moda"], ["💄", "Beleza"], ["🎮", "Games"], ["✈️", "Viagem"],
  ["🐶", "Pets"], ["💻", "Tecnologia"], ["👶", "Maternidade"], ["⚽", "Esportes"], ["🎵", "Música"], ["🏡", "Casa e decoração"]];

const MENU = [["#niveis", "Níveis"], ["#como-funciona", "Como funciona"], ["#recursos", "Recursos"], ["#precos", "Preços"], ["/como-funciona", "Demonstração"]];

const STEPS = [
  ["Encontre", "Marca busca influenciador por nicho, cidade e nota. Influenciador busca campanhas abertas."],
  ["Negocie no chat", "Valor, prazo e entregas combinados num só lugar, com histórico completo."],
  ["Assine o contrato", "Gerado a partir da conversa e assinado pelas duas partes dentro do app."],
  ["Pagamento retido", "A marca deposita na hora. O dinheiro fica guardado até a publicação sair."],
  ["Entregue e receba", "Publicou, a marca aprova e o valor é liberado. Se ela sumir, libera sozinho em 3 dias."],
];

export default async function Home({ searchParams }: { searchParams: Promise<{ conta?: string }> }) {
  const deleted = (await searchParams).conta === "excluida";
  const session = await getSession();
  const cases = await successCases(8);
  const [stats] = await db.execute<{ inf: number; brands: number; camps: number }>(sql`
    select (select count(*)::int from influencer_profiles) as inf,
           (select count(*)::int from brand_profiles) as brands,
           (select count(*)::int from campaigns where open) as camps`).then((r) => r.rows);

  const demoUrl = process.env.DEMO_MODE === "1" ? "/login" : process.env.DEMO_URL || "/como-funciona"; // site de verdade: a demo mora em outro endereço
  const busy = stats.inf >= 30; // só mostra os números quando eles impressionam
  const pre = waitlistOpen(); // pré-lançamento: tudo leva para a lista de espera
  return (
    <div className="min-h-dvh">
      {/* ===== 1ª dobra: imagem colorida ocupando a tela toda ===== */}
      <HeroBackdrop className="flex min-h-svh flex-col">
        <header className="relative z-10 mx-auto flex h-16 w-full max-w-6xl items-center justify-between px-4">
          <span className="display text-[2rem] font-extrabold tracking-tight text-white drop-shadow">influ</span>
          <nav aria-label="Seções da página" className="hidden items-center gap-1 text-[.95rem] font-semibold text-white/90 lg:flex">
            {MENU.map(([href, label]) => (
              <a key={href} href={href} className="rounded-full px-3 py-1.5 hover:bg-white/15 hover:text-white">{label}</a>
            ))}
          </nav>
          <div className="flex gap-2">
            {session ? (
              <Link href="/painel" className="btn btn-white">Abrir o painel</Link>
            ) : (
              <>
                <Link href="/login" className="btn btn-glass">Entrar</Link>
                <Link href={pre ? "/lista-de-espera" : "/cadastro"} className="btn btn-white">{pre ? "Lista de espera" : "Criar conta"}</Link>
              </>
            )}
          </div>
        </header>

        <div className="mx-auto grid w-full max-w-6xl flex-1 grid-cols-1 items-center gap-6 px-4 pb-6 pt-4 md:grid-cols-[1.15fr_1fr] md:gap-10">
          <div>
            <span className="inline-flex items-center gap-2 rounded-full bg-white/18 px-3 py-1 text-sm font-semibold backdrop-blur ring-1 ring-white/40">
              <span className="size-2 rounded-full bg-[#7CFFB2] shadow-[0_0_10px_#7CFFB2]" /> {pre ? "Pré-lançamento · garanta seu lugar" : (promoActive() ? `Lançamento: suas ${PROMO_FREE_DEALS} primeiras parcerias sem comissão` : busy ? `${stats.camps} campanhas abertas agora` : "Cadastro grátis · comissão só quando a parceria dá certo")}
            </span>
            <h1 className="hero-title mt-5">
              Parceria<br />do seu <span className="hero-word">tamanho.</span>
            </h1>
            <p className="mt-5 max-w-[40ch] text-lg text-white/90 sm:text-xl">
              Influenciadores e marcas do mesmo nível — da padaria do bairro ao banco nacional — com contrato e
              pagamento protegido até a publicação ir ao ar.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row">
              {session ? (
                <Link href="/painel" className="btn btn-white h-13 px-7 text-base">Ir para a vitrine →</Link>
              ) : (
                <>
                  <Link href={pre ? "/lista-de-espera?tipo=marca" : "/cadastro?tipo=BRAND"} className="btn btn-white h-13 px-7 text-base">Sou marca</Link>
                  <Link href={pre ? "/lista-de-espera?tipo=criador" : "/cadastro?tipo=INFLUENCER"} className="btn btn-glass h-13 px-7 text-base">Sou influenciador</Link>
                </>
              )}
            </div>
            {pre ? (
              <p className="mt-5 text-sm text-white/85" data-testid="pre-launch">
                Entre na lista de espera: sua conta é criada automaticamente no lançamento.{" "}
                <Link href="/como-funciona" className="font-bold underline underline-offset-4">Veja como funciona</Link>
              </p>
            ) : (
            <p className="mt-5 text-sm text-white/85">
              {busy && <><b>{stats.inf}</b> influenciadores · <b>{stats.brands}</b> marcas</>}
              {!session && <>{busy ? " · j" : "J"}á tem conta? <Link href="/login" className="font-bold underline underline-offset-4">Entrar</Link></>}
              {!session && <><br />É agência? <Link href="/cadastro?tipo=AGENCY" className="font-bold underline underline-offset-4">Gerencie seu time aqui</Link></>}
            </p>
            )}
          </div>
          <div className="hidden sm:block"><HeroCards /></div>
        </div>

        <a href="#niveis" className="scroll-cue mx-auto mb-5 flex flex-col items-center text-sm font-semibold text-white/90">
          Arraste para ver mais
          <svg width="26" height="26" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" strokeLinejoin="round" aria-hidden><path d="m6 9 6 6 6-6" /></svg>
        </a>
      </HeroBackdrop>

      {/* ===== faixa de nichos rolando ===== */}
      <div className="overflow-hidden bg-ink py-3 text-white" aria-hidden>
        <div className="marquee gap-8 whitespace-nowrap text-lg font-extrabold">
          {[0, 1].map((k) => (
            <div key={k} className="flex gap-8 pr-8">
              {NICHES.map(([e, n]) => <span key={n}>{e} {n}</span>)}
            </div>
          ))}
        </div>
      </div>

      {/* ===== escada de níveis, colorida ===== */}
      <section id="niveis" className="mx-auto max-w-6xl scroll-mt-4 px-4 py-16">
        <h2 className="max-w-[22ch] text-[2rem] font-extrabold sm:text-[2.6rem]">Cada um no seu nível. <span className="text-brand">Todo mundo cresce.</span></h2>
        <p className="mt-2 max-w-[52ch] text-ink-soft">Ninguém fica perdido entre gigantes: a vitrine mostra quem combina com você — o mesmo nível e os vizinhos.</p>
        <ol className="mt-8 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {TIERS.map((t) => (
            <li key={t} className={`tier-card tier-card-${t} rounded-3xl p-5 text-white`}>
              <span className="text-4xl">{TIER_EMOJI[t]}</span>
              <p className="display mt-3 text-2xl font-extrabold">{TIER_INFO[t].label}</p>
              <p className="text-sm text-white/85">{TIER_INFO[t].influencer}</p>
              <p className="mt-4 rounded-2xl bg-white/18 p-3 text-[.92rem] backdrop-blur">
                <b>{PAIRS[t][0]}</b> <span className="text-white/80">fecha com</span> <b>{PAIRS[t][1]}</b>
              </p>
            </li>
          ))}
        </ol>
        <Link href="/como-funciona" className="btn btn-ghost mt-6" data-testid="home-tour">👀 Ver a demonstração passo a passo</Link>
      </section>

      <section id="como-funciona" className="scroll-mt-4 bg-gradient-to-br from-violet via-pink to-hot py-16 text-white">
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
          {!session && (
            <div className="mt-10 flex flex-col gap-3 sm:flex-row">
              <Link href={pre ? "/lista-de-espera?tipo=marca" : "/cadastro?tipo=BRAND"} className="btn btn-white h-12 px-6">Encontrar criadores para minha marca</Link>
              <Link href={pre ? "/lista-de-espera?tipo=criador" : "/cadastro?tipo=INFLUENCER"} className="btn btn-glass h-12 px-6">Criar meu perfil de criador</Link>
            </div>
          )}
        </div>
      </section>

      {cases.length > 0 && (
        <div className="mx-auto max-w-6xl px-4 pt-14"><SuccessCases items={cases} title="Parcerias que deram certo na Influ" linkProfiles={false} /></div>
      )}

      <section id="recursos" className="mx-auto grid max-w-6xl scroll-mt-4 grid-cols-1 gap-8 px-4 py-16 md:grid-cols-2 lg:grid-cols-4">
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
        <div className="md:col-span-2 lg:col-span-4">
          <Link href={session ? "/painel" : demoUrl} className="btn btn-hot h-12 px-6">{session ? "Ir para a vitrine →" : "Testar agora, sem cadastro →"}</Link>
          {!session && <span className="ml-3 text-sm text-mute">Na tela de login da demonstração, entre como Marca, Criador ou Agência.</span>}
        </div>
      </section>

      <section id="precos" className="scroll-mt-4 border-t border-line">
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

      {/* ===== fechamento ===== */}
      <section className="bg-gradient-to-br from-brand-deep via-violet to-pink px-4 py-20 text-center text-white">
        <h2 className="mx-auto max-w-[22ch] text-[2.2rem] font-extrabold sm:text-[2.8rem]">Sua próxima parceria está do seu tamanho.</h2>
        <p className="mx-auto mt-3 max-w-[48ch] text-lg text-white/90">
          Crie o perfil em poucos minutos, encontre quem combina com você e feche com contrato e pagamento protegido.
        </p>
        {promoActive() && (
          <p className="mx-auto mt-4 w-fit rounded-full bg-white/20 px-4 py-1.5 text-sm font-bold ring-1 ring-white/40" data-testid="promo">
            🎁 Suas {PROMO_FREE_DEALS} primeiras parcerias sem comissão, até {PROMO_UNTIL.split("-").reverse().join("/")}
          </p>
        )}
        <div className="mt-8 flex flex-col justify-center gap-3 sm:flex-row">
          {session ? (
            <Link href="/painel" className="btn btn-white h-13 px-7 text-base">Abrir o painel →</Link>
          ) : (
            <>
              <Link href={pre ? "/lista-de-espera?tipo=marca" : "/cadastro?tipo=BRAND"} className="btn btn-white h-13 px-7 text-base">Conectar com criadores</Link>
              <Link href={pre ? "/lista-de-espera?tipo=criador" : "/cadastro?tipo=INFLUENCER"} className="btn btn-glass h-13 px-7 text-base">Criar meu perfil</Link>
            </>
          )}
        </div>
        {!session && !pre && (
          <p className="mt-5 text-sm text-white/85">
            Agência? <Link href="/cadastro?tipo=AGENCY" className="font-bold underline underline-offset-4">Cadastre seu time</Link>
            {" "}· Só quer ver? <Link href={demoUrl} className="font-bold underline underline-offset-4">Teste a demonstração</Link>
          </p>
        )}
      </section>

      <footer className="border-t border-line py-8 text-center text-sm text-mute">
        <nav className="mb-2 flex justify-center gap-5 font-semibold">
          <Link href="/termos" className="hover:text-ink">Termos de Uso</Link>
          <Link href="/privacidade" className="hover:text-ink">Política de Privacidade</Link>
        </nav>
        {process.env.DEMO_MODE === "1" ? "Influ · MVP de demonstração · pagamentos simulados" : `© ${new Date().getFullYear()} Influ · ${LEGAL.company} · CNPJ ${LEGAL.cnpj}`}
      </footer>
      {deleted && (
        <div role="status" className="fixed inset-x-4 bottom-4 z-50 mx-auto max-w-md rounded-2xl bg-ink p-4 text-sm text-white shadow-xl">
          Sua conta foi excluída e seus dados pessoais foram apagados. Obrigado por ter usado a Influ.
        </div>
      )}
    </div>
  );
}
