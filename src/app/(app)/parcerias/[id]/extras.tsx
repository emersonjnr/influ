// Cartões extras da parceria: roteiro, cupom rastreável, resultados e renovação mensal.
// Ficam na coluna da direita, abaixo do "próximo passo".
import type { FullDeal } from "@/lib/deals";
import type { Actor } from "@/lib/agency";
import { dealCoupon, suggestCode } from "@/lib/coupons";
import { brl, dateBR } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ImageInput } from "@/components/image-input";
import * as A from "@/app/actions";

const card = "rounded-[20px] border border-line bg-white p-5";
const nf = (n: number | null | undefined) => (n ?? 0).toLocaleString("pt-BR");

/** Quem está olhando: marca, lado do influenciador (ele ou a agência com permissão) ou só observando */
function side(d: FullDeal, me: Actor) {
  if (me.id === d.brandId) return "brand" as const;
  if (me.id === d.influencerId) return "influencer" as const;
  return "viewer" as const;
}

// ---------------- roteiro ----------------
export function ScriptCard({ d, me }: { d: FullDeal; me: Actor }) {
  const who = side(d, me);
  const active = ["CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO", "EM_EXECUCAO"].includes(d.status);
  if (!d.scriptRequired && !d.scriptStatus) return null;
  if (!active && !d.scriptText) return null;
  const h = { dealId: d.id };
  const badge = d.scriptStatus === "APROVADO" ? ["✅ Aprovado", "bg-jade-soft text-jade"] : d.scriptStatus === "ENVIADO" ? ["⏳ Aguardando a marca", "bg-sun/20 text-ink"] : d.scriptStatus === "AJUSTES" ? ["✏️ Ajustes pedidos", "bg-alert-soft text-alert"] : ["Ainda não enviado", "bg-bg text-mute"];
  return (
    <section className={card} id="roteiro">
      <div className="mb-2 flex items-center justify-between gap-2">
        <h2 className="display text-lg font-bold">📝 Roteiro</h2>
        <span className={`badge ${badge[1]}`}>{badge[0]}</span>
      </div>
      <p className="text-xs text-mute">{d.scriptRequired ? "Esta parceria exige aprovação do roteiro antes de publicar (está no contrato)." : "Roteiro enviado para alinhamento."}</p>
      {d.scriptText && <p className="mt-3 max-h-56 overflow-y-auto whitespace-pre-wrap rounded-xl bg-bg p-3 text-sm">{d.scriptText}</p>}
      {d.scriptFeedback && <p className="mt-2 rounded-xl bg-alert-soft p-2 text-sm"><b>Marca:</b> {d.scriptFeedback}</p>}
      {who === "brand" && d.scriptStatus === "ENVIADO" && (
        <ActionForm action={A.scriptReviewAction} hidden={h} className="mt-3 flex flex-col gap-2">
          <textarea name="feedback" className="input" placeholder="Observações (obrigatório se pedir ajustes)" />
          <div className="grid grid-cols-2 gap-2">
            <button name="answer" value="aprovar" className="btn btn-money">Aprovar roteiro</button>
            <button name="answer" value="ajustes" className="btn btn-ghost">Pedir ajustes</button>
          </div>
        </ActionForm>
      )}
      {who === "influencer" && active && d.scriptStatus !== "APROVADO" && d.scriptStatus !== "ENVIADO" && (
        <ActionForm action={A.scriptSubmitAction} hidden={h} className="mt-3 flex flex-col gap-2">
          <textarea name="script" required className="input min-h-32" defaultValue={d.scriptStatus === "AJUSTES" ? d.scriptText ?? "" : ""}
            placeholder={"Ex.: Abro mostrando a fachada (3s) → peço o café colonial → mostro o pão de linguiça saindo do forno → falo do cupom LARI10 → fecho marcando @padariadoze."} />
          <SubmitButton className="btn" pending="Enviando…">{d.scriptStatus === "AJUSTES" ? "Enviar versão ajustada" : "Enviar roteiro para aprovação"}</SubmitButton>
        </ActionForm>
      )}
      {who === "influencer" && d.scriptStatus === "ENVIADO" && <p className="mt-3 text-sm text-mute">Enviado em {dateBR(d.scriptUpdatedAt, true)}. Você é avisado quando a marca responder.</p>}
    </section>
  );
}

// ---------------- cupom rastreável ----------------
export async function CouponCard({ d, me }: { d: FullDeal; me: Actor }) {
  if (["NEGOCIACAO", "CANCELADA"].includes(d.status)) return null;
  const who = side(d, me);
  const c = await dealCoupon(d.id);
  if (!c && who !== "brand") {
    return who === "influencer" ? (
      <section className={card}><h2 className="display text-lg font-bold">🏷️ Cupom</h2>
        <p className="text-sm text-mute">Quando a marca criar o seu cupom (ex.: {suggestCode(d.influencer.name)}), ele aparece aqui. Cada venda com ele conta no seu perfil.</p></section>
    ) : null;
  }
  if (!c) {
    return (
      <section className={card}>
        <h2 className="display text-lg font-bold">🏷️ Cupom rastreável</h2>
        <p className="text-sm text-mute">Dê um cupom exclusivo para {d.influencer.name.split(" ")[0]} divulgar. Cada venda com ele mostra quanto esta publi vendeu de verdade.</p>
        <ActionForm action={A.couponCreateAction} hidden={{ dealId: d.id }} className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-[9rem_1fr]">
          <label className="field"><span>Código</span><input name="code" className="input uppercase" defaultValue={suggestCode(d.influencer.name)} required /></label>
          <label className="field"><span>Benefício</span><input name="benefit" className="input" defaultValue="10% de desconto" required /></label>
          <SubmitButton className="btn sm:col-span-2" pending="Criando…">Criar cupom</SubmitButton>
        </ActionForm>
      </section>
    );
  }
  const roas = d.amount > 0 ? c.revenue / d.amount : null;
  return (
    <section className={card} id="cupom">
      <h2 className="display text-lg font-bold">🏷️ Cupom {c.code}</h2>
      <p className="text-sm text-mute">{c.benefit}</p>
      <dl className="mt-3 grid grid-cols-3 gap-2 text-center">
        <div className="rounded-xl bg-bg p-2"><dd className="text-lg font-extrabold">{c.uses}</dd><dt className="text-[.7rem] text-mute">vendas</dt></div>
        <div className="rounded-xl bg-bg p-2"><dd className="text-[.95rem] font-extrabold leading-tight text-jade">{brl(c.revenue)}</dd><dt className="text-[.7rem] text-mute">em vendas</dt></div>
        <div className="rounded-xl bg-bg p-2"><dd className="text-lg font-extrabold">{roas === null ? "—" : `${roas.toLocaleString("pt-BR", { maximumFractionDigits: 1 })}x`}</dd><dt className="text-[.7rem] text-mute">retorno</dt></div>
      </dl>
      {roas !== null && <p className="mt-1 text-xs text-mute">Retorno = vendas com o cupom ÷ valor pago na parceria.</p>}
      {c.recent.length > 0 && (
        <ul className="mt-3 divide-y divide-line text-sm">
          {c.recent.map((u) => <li key={u.id} className="flex justify-between py-1.5"><span className="text-mute">{dateBR(u.createdAt, true)} · {u.source === "API" ? "loja online" : "balcão"}{u.note ? ` · ${u.note}` : ""}</span><b>{brl(u.amount)}</b></li>)}
        </ul>
      )}
      {who === "brand" && (
        <ActionForm action={A.couponUseAction} hidden={{ couponId: c.id, dealId: d.id }} className="mt-3 flex flex-wrap items-end gap-2 border-t border-line pt-3">
          <label className="field w-32"><span>Venda (R$)</span><input name="amount" required inputMode="decimal" className="input" placeholder="48,90" /></label>
          <label className="field min-w-0 flex-1"><span>Observação</span><input name="note" className="input" placeholder="opcional" /></label>
          <SubmitButton className="btn btn-ghost" pending="…">Registrar venda</SubmitButton>
          <p className="w-full text-xs text-mute">Loja online? Registre automático pela API em Meu painel → Integração.</p>
        </ActionForm>
      )}
    </section>
  );
}

// ---------------- prova de resultado ----------------
export function ResultsCard({ d, me }: { d: FullDeal; me: Actor }) {
  if (!["ENTREGUE", "CONCLUIDA"].includes(d.status)) return null;
  const who = side(d, me);
  const has = !!d.metricsSubmittedAt;
  if (!has && who === "brand") {
    return <section className={card} id="resultados"><h2 className="display text-lg font-bold">📊 Resultados</h2>
      <p className="text-sm text-mute">Uma semana depois da publicação, pedimos ao influenciador os números (alcance, visualizações, cliques) com o print das estatísticas.</p></section>;
  }
  if (!has && who === "influencer") {
    return (
      <section className={card} id="resultados">
        <h2 className="display text-lg font-bold">📊 Envie os resultados</h2>
        <p className="text-sm text-mute">Os números das estatísticas da publicação. Perfis com resultados comprovados aparecem melhor na vitrine.</p>
        <ActionForm action={A.metricsAction} hidden={{ dealId: d.id }} className="mt-3 flex flex-col gap-2">
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
            {[["reach", "Alcance"], ["views", "Visualizações"], ["likes", "Curtidas"], ["comments", "Comentários"], ["clicks", "Cliques no link"]].map(([k, l]) => (
              <label key={k} className="field"><span>{l}</span><input name={k} inputMode="numeric" className="input" placeholder="0" /></label>
            ))}
          </div>
          <ImageInput name="proof" label="Print das estatísticas" />
          <SubmitButton className="btn" pending="Enviando…">Enviar resultados</SubmitButton>
        </ActionForm>
      </section>
    );
  }
  if (!has) return null;
  const reach = d.metricsReach ?? 0, views = d.metricsViews ?? 0, clicks = d.metricsClicks ?? 0;
  const inter = (d.metricsLikes ?? 0) + (d.metricsComments ?? 0);
  const cost = d.amount + (d.paymentType !== "DINHEIRO" ? d.barterValue : 0);
  const cpm = reach ? (cost / reach) * 1000 : null;
  const cpc = clicks ? cost / clicks : null;
  return (
    <section className={card} id="resultados">
      <h2 className="display text-lg font-bold">📊 Resultados da publi</h2>
      <dl className="mt-2 grid grid-cols-3 gap-2 text-center">
        {[["Alcance", nf(reach)], ["Visualizações", nf(views)], ["Cliques", nf(clicks)], ["Curtidas", nf(d.metricsLikes)], ["Comentários", nf(d.metricsComments)], ["Engajamento", reach ? `${((inter / reach) * 100).toLocaleString("pt-BR", { maximumFractionDigits: 1 })}%` : "—"]].map(([l, v]) => (
          <div key={l} className="rounded-xl bg-bg p-2"><dd className="font-extrabold">{v}</dd><dt className="text-[.7rem] text-mute">{l}</dt></div>
        ))}
      </dl>
      {who === "brand" && cost > 0 && (
        <p className="mt-3 rounded-xl bg-brand-soft p-3 text-sm">
          Custo por mil pessoas alcançadas: <b>{cpm === null ? "—" : brl(Math.round(cpm))}</b>
          {cpc !== null && <> · por clique: <b>{brl(Math.round(cpc))}</b></>}
        </p>
      )}
      {d.metricsProofUrl && <a href={d.metricsProofUrl} target="_blank" rel="noopener noreferrer"><img src={d.metricsProofUrl} alt="Print das estatísticas enviado pelo influenciador" className="mt-3 max-h-64 rounded-xl border border-line" /></a>}
      <p className="mt-2 text-xs text-mute">Enviado em {dateBR(d.metricsSubmittedAt, true)} pelo influenciador{d.metricsProofUrl ? ", com print" : ""}.</p>
    </section>
  );
}

// ---------------- renovação mensal ----------------
export function RecurringCard({ d, me }: { d: FullDeal; me: Actor }) {
  if (!d.recurring) return null;
  const who = side(d, me);
  return (
    <section className="rounded-[20px] border border-violet/30 bg-violet-soft p-4">
      <p className="font-bold text-violet">🔁 Parceria mensal (embaixador) · ciclo {d.cycle}</p>
      <p className="mt-1 text-sm text-ink-soft">
        {d.recurringEndedAt ? `Renovação encerrada em ${dateBR(d.recurringEndedAt)}. Este é o último ciclo.` : "Ao concluir este ciclo, o próximo é criado automaticamente com as mesmas condições (cláusula 8-A). A marca deposita a cada mês."}
      </p>
      {!d.recurringEndedAt && who !== "viewer" && (
        <ActionForm action={A.endRecurringAction} hidden={{ dealId: d.id }} className="mt-2">
          <SubmitButton className="text-sm font-semibold text-danger underline" pending="Encerrando…">Encerrar renovação</SubmitButton>
        </ActionForm>
      )}
    </section>
  );
}

/** Opções da parceria nos formulários de proposta */
export function DealOptionsFields({ scriptRequired = false, recurring = false }: { scriptRequired?: boolean; recurring?: boolean }) {
  return (
    <fieldset className="grid grid-cols-1 gap-2 sm:grid-cols-2">
      <label className="flex items-start gap-2 rounded-xl bg-bg p-3 text-sm">
        <input type="checkbox" name="scriptRequired" defaultChecked={scriptRequired} className="mt-0.5 size-4 accent-plum" />
        <span><b>📝 Aprovar roteiro antes</b><br /><span className="text-xs text-mute">O influenciador manda a ideia e só publica depois do “ok” da marca.</span></span>
      </label>
      <label className="flex items-start gap-2 rounded-xl bg-bg p-3 text-sm">
        <input type="checkbox" name="recurring" defaultChecked={recurring} className="mt-0.5 size-4 accent-plum" />
        <span><b>🔁 Parceria mensal (embaixador)</b><br /><span className="text-xs text-mute">Renova sozinha todo mês até alguém encerrar.</span></span>
      </label>
    </fieldset>
  );
}
