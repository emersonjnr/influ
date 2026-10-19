"use client";
// Demonstração guiada (sem conta, sem banco): telas de exemplo que mostram a jornada de cada lado.
import { useState } from "react";
import Link from "next/link";

type Kind = "INFLUENCER" | "BRAND";
type Step = { title: string; text: string; screen: React.ReactNode };

const Pill = ({ children, tone = "bg-bg text-ink-soft ring-1 ring-line" }: { children: React.ReactNode; tone?: string }) =>
  <span className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-bold ${tone}`}>{children}</span>;
const Row = ({ children }: { children: React.ReactNode }) => <div className="flex items-center justify-between gap-2 rounded-xl bg-bg px-3 py-2 text-sm">{children}</div>;
const Btn = ({ children, hot }: { children: React.ReactNode; hot?: boolean }) =>
  <span className={`mt-1 inline-flex w-full justify-center rounded-full px-4 py-2 text-sm font-bold text-white ${hot ? "bg-hot" : "bg-brand-deep"}`}>{children}</span>;

function Escrow({ at }: { at: number }) {
  const steps = ["Contrato assinado", "Depósito protegido", "Publicação entregue", "Aprovado", "Pago ao criador"];
  return (
    <ol className="flex flex-col gap-2">
      {steps.map((s, i) => (
        <li key={s} className={`flex items-center gap-2 text-sm ${i <= at ? "font-bold" : "text-mute"}`}>
          <span className={`grid size-6 place-items-center rounded-full text-xs ${i <= at ? "bg-jade text-white" : "bg-bg ring-1 ring-line"}`}>{i <= at ? "✓" : i + 1}</span>{s}
        </li>
      ))}
    </ol>
  );
}

const CREATOR: Step[] = [
  { title: "Seu perfil, seu nível", text: "Você informa suas redes (ou conecta a conta oficial e ganha o selo ✓). O nível é calculado pelos seguidores: assim você só recebe propostas de marcas do seu tamanho, nem pequenas demais, nem fora da realidade.",
    screen: <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3"><div className="grid size-14 place-items-center rounded-full bg-gradient-to-br from-brand to-violet text-xl font-extrabold text-white">MS</div>
        <div><p className="font-bold">Marina Souza <span className="text-jade">✓</span></p><p className="text-sm text-mute">@marinacozinha · Santos/SP</p></div></div>
      <div className="flex flex-wrap gap-1.5"><Pill tone="bg-prata-soft text-prata">Nível Prata</Pill><Pill>gastronomia</Pill><Pill>lifestyle</Pill></div>
      <Row><span>Instagram</span><b>38 mil ✓</b></Row><Row><span>TikTok</span><b>12 mil</b></Row>
      <p className="text-xs text-mute">Nível Prata: 10 mil a 100 mil seguidores.</p>
    </div> },
  { title: "Monte sua vitrine de serviços", text: "Diga o que você faz e quanto cobra, como um cardápio. As marcas encontram você na busca e contratam direto, sem ficar negociando do zero no direct.",
    screen: <div className="flex flex-col gap-2">
      {[["🎬 Reels de receita", "1 Reels de até 60s + 2 stories", "R$ 450"], ["📸 Stories do dia", "4 stories com link", "R$ 180"], ["🤝 Permuta", "Visita + 1 post no feed", "Produto"]].map(([t, d, p]) => (
        <div key={t} className="rounded-2xl border border-line bg-white p-3 shadow-sm"><div className="flex justify-between gap-2"><b>{t}</b><b className="text-brand-deep">{p}</b></div><p className="text-sm text-mute">{d}</p></div>
      ))}
    </div> },
  { title: "Receba propostas e candidate-se", text: "No Início aparecem as campanhas abertas para o seu nível e nicho. Você se candidata com um clique ou recebe uma proposta direta da marca.",
    screen: <div className="flex flex-col gap-2">
      <div className="rounded-2xl border border-line bg-white p-3 shadow-sm">
        <p className="text-xs font-bold uppercase tracking-wide text-mute">Campanha · Prata</p>
        <p className="font-bold">Cafeteria Grão de Ouro: novo menu de outono</p>
        <p className="text-sm text-mute">Gastronomia · Santos e região · 1 Reels + stories</p>
        <div className="mt-2 flex items-center justify-between"><b className="text-brand-deep">R$ 400 a R$ 600</b><Pill tone="bg-jade-soft text-jade">combina com você</Pill></div>
        <Btn>Quero participar</Btn>
      </div>
      <div className="rounded-2xl border-2 border-hot/40 bg-hot-soft p-3 text-sm"><b>📩 Nova proposta</b> · Vitta Pilates quer contratar seu &ldquo;Reels de receita&rdquo;</div>
    </div> },
  { title: "Converse e assine o contrato", text: "Tudo combinado no chat da parceria. O contrato é gerado automaticamente com o que foi acertado (entrega, prazo, valor) e os dois assinam no próprio app.",
    screen: <div className="flex flex-col gap-2 text-sm">
      <p className="max-w-[80%] self-start rounded-2xl rounded-bl-sm bg-bg px-3 py-2">Oi Marina! Pode gravar na loja do Gonzaga no sábado?</p>
      <p className="max-w-[80%] self-end rounded-2xl rounded-br-sm bg-brand-deep px-3 py-2 text-white">Posso sim! Publico até terça 😊</p>
      <div className="rounded-2xl border border-line bg-white p-3"><p className="font-bold">📄 Contrato de divulgação</p><p className="text-mute">1 Reels + 2 stories · prazo 22/11 · R$ 500</p>
        <div className="mt-2 flex gap-2"><Pill tone="bg-jade-soft text-jade">✓ Marca assinou</Pill><Pill tone="bg-jade-soft text-jade">✓ Você assinou</Pill></div></div>
    </div> },
  { title: "Pagamento garantido antes de você gravar", text: "A marca deposita o valor antes de você começar. O dinheiro fica protegido na Influ e só é liberado quando a publicação vai ao ar. Nada de calote ou de &ldquo;pago semana que vem&rdquo;.",
    screen: <div className="flex flex-col gap-3"><div className="rounded-2xl bg-jade-soft p-3 text-sm text-jade"><b>🔒 R$ 500,00 depositados</b><br />Pode produzir com tranquilidade.</div><Escrow at={2} /></div> },
  { title: "Receba e cresça", text: "Aprovada a entrega, o valor cai na sua carteira e você saca por Pix. Cada parceria gera avaliação e resultados comprovados, que aparecem no seu perfil e atraem marcas maiores.",
    screen: <div className="flex flex-col gap-3">
      <div className="rounded-2xl bg-ink p-4 text-white"><p className="text-sm text-white/70">Disponível para saque</p><p className="display text-3xl font-extrabold">R$ 450,00</p><p className="text-xs text-white/70">R$ 500 − 10% de taxa da plataforma</p></div>
      <Btn hot>Sacar por Pix</Btn>
      <Row><span>Avaliação da Grão de Ouro</span><b className="text-sun">★★★★★</b></Row>
    </div> },
];

const BRAND: Step[] = [
  { title: "Perfil da marca e nível", text: "Você conta o que a empresa faz e quanto investe por mês. O nível da marca define com quais criadores você conversa: a padaria do bairro encontra microcriadores locais, o banco nacional encontra grandes nomes.",
    screen: <div className="flex flex-col gap-3">
      <div className="flex items-center gap-3"><div className="grid size-14 place-items-center rounded-2xl bg-gradient-to-br from-hot to-pink text-xl font-extrabold text-white">GO</div>
        <div><p className="font-bold">Cafeteria Grão de Ouro</p><p className="text-sm text-mute">Gastronomia · Santos/SP</p></div></div>
      <div className="flex flex-wrap gap-1.5"><Pill tone="bg-prata-soft text-prata">Nível Prata</Pill><Pill>verba de R$ 2 mil/mês</Pill></div>
      <Row><span>Fala com criadores</span><b>Bronze, Prata e Ouro</b></Row>
    </div> },
  { title: "Encontre criadores do seu tamanho", text: "Filtre por nicho, cidade, rede e preço. Os seguidores aparecem por rede, com selo ✓ quando a conta foi conectada oficialmente, e você vê avaliações de outras marcas.",
    screen: <div className="grid grid-cols-2 gap-2">
      {[["Marina S.", "gastronomia", "50 mil", "R$ 450"], ["Léo Fit", "fitness", "22 mil", "R$ 300"], ["Bia Viaja", "viagem", "81 mil", "R$ 700"], ["Caio Games", "games", "15 mil", "R$ 250"]].map(([n, ni, f, p]) => (
        <div key={n} className="rounded-2xl border border-line bg-white p-3 text-sm shadow-sm"><p className="font-bold">{n} <span className="text-jade">✓</span></p><p className="text-mute">{ni} · {f}</p><p className="mt-1 font-bold text-brand-deep">a partir de {p}</p></div>
      ))}
    </div> },
  { title: "Abra uma campanha ou contrate direto", text: "Três jeitos: contratar um serviço pronto da vitrine do criador, abrir uma campanha e escolher entre os candidatos, ou abrir várias vagas de uma vez (evento em grupo ou divulgação em escala).",
    screen: <div className="flex flex-col gap-2">
      {[["🛒", "Contratar serviço", "Escolhe na vitrine e paga"], ["📢", "Abrir campanha", "Recebe candidatos e escolhe"], ["👥", "Várias vagas", "Evento em grupo ou divulgação em escala"]].map(([i, t, d]) => (
        <div key={t} className="flex items-center gap-3 rounded-2xl border border-line bg-white p-3 shadow-sm"><span className="text-2xl">{i}</span><span><b className="block">{t}</b><span className="text-sm text-mute">{d}</span></span></div>
      ))}
    </div> },
  { title: "Contrato automático", text: "Combinou no chat? O contrato sai pronto com entregas, prazo, valor e uso de imagem. Os dois assinam no app, e tudo fica registrado. Sem planilha e sem PDF por e-mail.",
    screen: <div className="flex flex-col gap-2 text-sm">
      <div className="rounded-2xl border border-line bg-white p-3"><p className="font-bold">📄 Contrato de divulgação · Marina Souza</p>
        <ul className="mt-1 list-disc pl-5 text-mute"><li>1 Reels + 2 stories</li><li>Publicação até 22/11</li><li>Uso de imagem por 30 dias</li><li>Valor: R$ 500,00</li></ul>
        <Btn>Assinar contrato</Btn></div>
    </div> },
  { title: "Pagamento protegido", text: "Você deposita, mas o dinheiro fica guardado na Influ. O criador só recebe depois que a publicação vai ao ar e você aprova. Se ele não entregar, o valor volta para você.",
    screen: <div className="flex flex-col gap-3"><div className="rounded-2xl bg-brand-soft p-3 text-sm text-brand-deep"><b>🔒 R$ 500,00 protegidos</b><br />Liberados só após a sua aprovação.</div><Escrow at={1} /></div> },
  { title: "Aprove e veja os resultados", text: "O criador envia o link da publicação. Você confere, aprova e avalia. Os números ficam no painel da marca para comparar campanhas e decidir onde investir de novo.",
    screen: <div className="flex flex-col gap-2">
      <div className="rounded-2xl border border-line bg-white p-3 text-sm"><p className="font-bold">🎬 Entrega recebida</p><p className="text-plum underline">instagram.com/reel/…</p><Btn>Aprovar e liberar pagamento</Btn></div>
      <div className="grid grid-cols-3 gap-2 text-center text-sm">{[["18,4 mil", "views"], ["1,2 mil", "curtidas"], ["96", "cliques"]].map(([v, l]) => <div key={l} className="rounded-xl bg-bg p-2"><b className="block">{v}</b><span className="text-mute">{l}</span></div>)}</div>
    </div> },
];

export function Tour({ initial, cta, ctaLabel }: { initial: Kind; cta: string; ctaLabel: string }) {
  const [kind, setKind] = useState<Kind>(initial);
  const [i, setI] = useState(0);
  const steps = kind === "BRAND" ? BRAND : CREATOR;
  const s = steps[i];
  const last = i === steps.length - 1;
  return (
    <div className="panel flex flex-col gap-5 p-5 sm:p-7" data-testid="tour">
      <div role="tablist" aria-label="Escolha seu lado" className="grid grid-cols-2 gap-1 rounded-full bg-bg p-1">
        {(["INFLUENCER", "BRAND"] as const).map((k) => (
          <button key={k} role="tab" aria-selected={kind === k} onClick={() => { setKind(k); setI(0); }}
            className={`rounded-full px-2 py-2 text-sm font-semibold ${kind === k ? "bg-ink text-white" : "text-ink-soft"}`}>
            {k === "INFLUENCER" ? "Sou criador(a)" : "Sou marca"}
          </button>
        ))}
      </div>
      <div className="flex gap-1" aria-hidden>{steps.map((_, n) => <span key={n} className={`h-1.5 flex-1 rounded-full ${n <= i ? "bg-brand" : "bg-line"}`} />)}</div>
      <div className="grid grid-cols-1 items-start gap-5 md:grid-cols-[1fr_18rem]">
        <div aria-live="polite">
          <p className="text-sm font-bold text-brand-deep">Passo {i + 1} de {steps.length}</p>
          <h2 className="display mt-1 text-2xl font-extrabold" data-testid="tour-title">{s.title}</h2>
          <p className="mt-2 text-ink-soft">{s.text.replace(/&ldquo;|&rdquo;/g, "\"")}</p>
        </div>
        {/* "celular" com a tela de exemplo */}
        <div className="mx-auto w-full max-w-[18rem] rounded-[2rem] border-[6px] border-ink bg-white p-3 shadow-xl">
          <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-line" aria-hidden />
          {s.screen}
          <p className="mt-3 text-center text-[.65rem] text-mute">tela de exemplo · dados fictícios</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <button className="btn btn-ghost" onClick={() => setI((n) => Math.max(0, n - 1))} disabled={i === 0}>← Voltar</button>
        {last
          ? <Link href={cta === "/cadastro" ? `/cadastro?tipo=${kind}` : `${cta}?tipo=${kind === "BRAND" ? "marca" : "criador"}`} className="btn btn-vivid" data-testid="tour-cta">{ctaLabel} →</Link>
          : <button className="btn" onClick={() => setI((n) => n + 1)} data-testid="tour-next">Próximo →</button>}
      </div>
    </div>
  );
}
