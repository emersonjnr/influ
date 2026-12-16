import Link from "next/link";
import { isMinor } from "@/lib/minors";
import { paymentsLive, syncPending, pendingCharges, dealTotal } from "@/lib/payments";
import { asaasSandbox } from "@/lib/asaas";
import { ChargeCard, TaxIdForm } from "@/components/payment-ui";
import { notFound } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, messages, brandProfiles } from "@/db";
import { requireUser, type CurrentUser } from "@/lib/auth";
import { loadDeal, type FullDeal } from "@/lib/deals";
import { activeLink, actAs, type Actor } from "@/lib/agency";
import { SplitPreview } from "@/components/split-preview";
import { PaymentFields } from "@/components/payment-fields";
import { AUTO_RELEASE_DAYS, DEAL_STEPS, FEE_PERCENT, PLATFORM_LABEL, PLATFORMS, REVIEW_CRITERIA, STATUS_INFO, brl, dateBR, barterFee, dealPrice, platformFee, dealFee } from "@/lib/constants";
import { Avatar, Medal, StatusPill } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import * as A from "@/app/actions";
import { Chat } from "./chat";
import { ScriptCard, CouponCard, ResultsCard, RecurringCard, DealOptionsFields } from "./extras";

export default async function DealPage({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireUser();
  const d = await loadDeal(id, me);
  if (!d) notFound();
  const msgs = await db.query.messages.findMany({
    where: eq(messages.dealId, d.id), orderBy: asc(messages.createdAt), with: { sender: { columns: { id: true, name: true } } },
  });
  const iAmBrand = d.brandId === me.id;
  // agência do influenciador (se houver): pode só acompanhar ou negociar por ele, conforme a permissão dada
  const link = await activeLink(d.influencerId);
  const agencyActor = me.role === "AGENCY" && link?.agencyId === me.id && link.canNegotiate ? await actAs(me, d.influencerId, "negotiate") : null;
  const sideIds = iAmBrand ? [me.id] : [d.influencerId, ...(link ? [link.agencyId] : [])];
  const other = iAmBrand ? d.influencer : d.brand;
  const otherLabel = iAmBrand ? d.influencer.influencer?.handle : d.brand.brand?.companyName;
  const otherHref = iAmBrand ? `/influenciadores/${other.id}` : `/marcas/${other.id}`;
  const step = STATUS_INFO[d.status].step;

  return (
    <div>
      <div className="flex items-center justify-between">
        <Link href={me.role === "AGENCY" ? "/agencia" : "/parcerias"} className="text-sm text-mute hover:text-ink">← {me.role === "AGENCY" ? "Meu time" : "Minhas parcerias"}</Link>
        <Link href={`/parcerias/${d.id}/historico`} className="text-sm font-semibold text-brand-deep hover:underline">Histórico da proposta ›</Link>
      </div>
      <div className="mt-2 flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <h1 className="text-[1.8rem] font-bold sm:text-[2.1rem]">{d.title}</h1>
          <Link href={otherHref} className="mt-1 inline-flex items-center gap-2 text-ink-soft hover:text-plum">
            <Avatar name={other.name} size={28} src={other.avatarUrl} /> com <b>{other.name}</b> <span className="text-mute">{otherLabel}</span>
          </Link>
        </div>
        <div className="text-right">
          <p className="display text-[1.9rem] font-bold text-jade">{d.paymentType === "DINHEIRO" ? brl(d.amount) : d.paymentType === "PERMUTA" ? "🎁 Permuta" : brl(d.amount)}</p>
          {d.paymentType !== "DINHEIRO" && <p className="text-sm font-semibold text-violet">{d.paymentType === "MISTO" ? "+ " : ""}permuta de {brl(d.barterValue)}</p>}
          <div className="mt-1 flex flex-wrap justify-end gap-1">
            {d.recurring && <span className="badge bg-violet-soft text-violet">🔁 Mensal · ciclo {d.cycle}</span>}
            {d.scriptRequired && <span className="badge bg-brand-soft text-brand-deep">📝 Roteiro aprovado antes</span>}
            {d.collabId && <a href={`/collabs/${d.collabId}`} className="badge bg-pink-soft text-pink">🎉 Evento em grupo</a>}
            {d.distributedId && <a href={`/distribuidas/${d.distributedId}`} className="badge bg-brand-soft text-brand-deep">📣 Vaga paga (em escala)</a>}
          </div>
          <StatusPill status={d.status} />
        </div>
      </div>

      {/* Etapas: é uma sequência real, por isso a numeração */}
      {d.status !== "CANCELADA" && (
        <ol className="mt-6 grid grid-cols-6 gap-1.5" aria-label="Etapas da parceria">
          {DEAL_STEPS.map((s, i) => {
            const n = i + 1, done = n < step || d.status === "CONCLUIDA", now = n === step && d.status !== "CONCLUIDA";
            return (
              <li key={s} aria-current={now ? "step" : undefined}>
                <span className={`block h-1.5 rounded-full ${done ? "bg-jade" : now ? "bg-plum" : "bg-line"}`} />
                <span className={`mt-1.5 hidden text-xs sm:block ${now ? "font-bold text-ink" : "text-mute"}`}>{n}. {s}</span>
              </li>
            );
          })}
        </ol>
      )}

      {/* No celular: próximo passo → chat → termos. No computador: chat à esquerda, painel à direita. */}
      <div className="mt-6 grid grid-cols-1 items-start gap-6 lg:grid-cols-[1fr_24rem]">
        <div className="lg:col-start-2 lg:row-start-1">
          {me.role === "AGENCY" ? (
            agencyActor ? (
              <div className="flex flex-col gap-3">
                <p className="rounded-2xl border border-violet/30 bg-violet-soft p-3 text-sm">
                  <b className="text-violet">🏢 Negociando em nome de {d.influencer.name}.</b>{" "}
                  Tudo o que você fizer aparece como “{agencyActor.name}” e {d.influencer.name.split(" ")[0]} é avisado.
                  {!agencyActor.canSign && " A assinatura do contrato é feita pelo próprio influenciador."}
                </p>
                <NextStep d={d} me={agencyActor} iAmBrand={false} />
              </div>
            ) : (
              <div className="rounded-2xl border border-violet/30 bg-violet-soft p-4 text-sm">
                <p className="font-bold text-violet">👀 Você está acompanhando como agência</p>
                <p className="mt-1 text-ink-soft">{d.influencer.name} faz parte do seu time, mas ainda não liberou a agência para negociar por ele. Ele pode liberar em Meu painel → Agência.</p>
                <Link href="/agencia" className="mt-2 inline-block font-semibold text-brand-deep underline">← Voltar ao painel da agência</Link>
              </div>
            )
          ) : <NextStep d={d} me={me} iAmBrand={iAmBrand} />}
          {/* divisão com a agência: só o influenciador e a agência veem (é um acordo entre eles) */}
          {!iAmBrand && me.role !== "ADMIN" && d.amount > 0 && (() => {
            const pct = d.contractHash ? d.agencyPct : (link?.splitPct ?? 0);
            if (!pct) return null;
            return (
              <div className="mt-3 rounded-2xl border border-line bg-white p-3">
                <p className="mb-2 text-sm font-bold">Divisão desta parceria {d.contractHash ? "(congelada no contrato)" : "(prévia)"}</p>
                <SplitPreview pct={pct} base={d.amount} />
              </div>
            );
          })()}
          <div className="mt-3 flex flex-col gap-3">
            <RecurringCard d={d} me={agencyActor ?? me} />
            <ScriptCard d={d} me={agencyActor ?? me} />
            <ResultsCard d={d} me={agencyActor ?? me} />
            <CouponCard d={d} me={agencyActor ?? me} />
          </div>
        </div>
        <div className="lg:col-start-1 lg:row-span-3 lg:row-start-1">
          <Chat dealId={d.id} meId={agencyActor ? d.influencerId : me.id} sideIds={sideIds} initialStatus={d.status} canWrite={me.role !== "ADMIN" && (me.role !== "AGENCY" || !!agencyActor) && d.status !== "CANCELADA"}
            blockedUntil={me.chatBlockedUntil && me.chatBlockedUntil > new Date() ? me.chatBlockedUntil.toISOString() : null}
            initial={msgs.map(({ hiddenContent, ...m }) => ({ ...m, createdAt: m.createdAt.toISOString(), ...(me.role === "ADMIN" ? { hiddenContent } : {}) }))} />
        </div>
        <div className="lg:col-start-2"><Terms d={d} /></div>
        {d.contractText && <div className="lg:col-start-2"><Contract d={d} /></div>}
      </div>
    </div>
  );
}

/** Pagamento real (Asaas): pede CPF/CNPJ, gera a cobrança e mostra o QR Code até cair */
async function DealCharge({ d, me }: { d: FullDeal; me: CurrentUser }) {
  await syncPending(me.id, d.id);
  const [open] = await pendingCharges(me.id, d.id);
  const total = dealTotal(d);
  return (
    <div className="mt-3 flex flex-col gap-3">
      {me.balance > 0 && me.balance < total && <p className="text-xs text-mute">Seu saldo ({brl(me.balance)}) não cobre o total. Pague {brl(total)} e o depósito é feito sozinho.</p>}
      {!me.taxId ? <TaxIdForm current={null} dealId={d.id} />
        : open ? <ChargeCard c={open} sandbox={asaasSandbox()} />
        : (
          <ActionForm action={A.chargeDealAction} hidden={{ dealId: d.id }}>
            <SubmitButton className="btn btn-money w-full" pending="Gerando cobrança…">Pagar {brl(total)} com Pix, boleto ou cartão</SubmitButton>
          </ActionForm>
        )}
    </div>
  );
}

function Box({ title, children, tone = "panel" }: { title: string; children: React.ReactNode; tone?: "panel" | "money" | "warn" }) {
  const cls = tone === "money" ? "rounded-[20px] bg-jade-soft border border-jade/25" : tone === "warn" ? "rounded-[20px] bg-alert-soft border border-alert/20" : "panel";
  return <section className={`${cls} p-5`}><h2 className="display mb-2 text-lg font-bold">{title}</h2>{children}</section>;
}

function NextStep({ d, me, iAmBrand }: { d: FullDeal; me: CurrentUser; iAmBrand: boolean }) {
  const h = { dealId: d.id };
  const fee = dealFee(d);
  switch (d.status) {
    case "NEGOCIACAO":
      return (
        <Box title="Negociação">
          <p className="text-sm text-ink-soft">Combinem valor, prazo e entregas no chat. Quando estiver tudo certo, qualquer um dos dois gera o contrato.</p>
          <ActionForm action={A.generateContractAction} hidden={h} className="mt-4">
            <SubmitButton className="btn w-full" pending="Redigindo o contrato…">Gerar contrato</SubmitButton>
          </ActionForm>
          <TermsForm d={d} brand={iAmBrand} />
          <Cancel d={d} />
        </Box>
      );
    case "CONTRATO_PENDENTE": {
        const mineSigned = iAmBrand ? d.brandSignedAt : d.influencerSignedAt;
        return (
          <Box title="Assinatura do contrato" tone="warn">
            <Sig label={d.brand.brand?.companyName ?? d.brand.name} at={d.brandSignedAt} />
            <Sig label={d.influencer.name} at={d.influencerSignedAt} />
            {d.influencer.guardianName && isMinor(d.influencer) && <Sig label={`${d.influencer.guardianName} (responsável legal)`} at={d.guardianSignedAt} />}
            {mineSigned ? <p className="mt-3 text-sm">{(me as Actor).actorId ? "Já assinado do lado do influenciador." : "Você já assinou."} {d.brandSignedAt && d.influencerSignedAt ? "Falta só o responsável legal assinar pelo link que enviamos por e-mail." : "Aguardando a outra parte."}</p> : (me as Actor).actorId && !(me as Actor).canSign ? (
              <p className="mt-3 rounded-xl bg-bg p-3 text-sm">Aguardando {d.influencer.name.split(" ")[0]} assinar pelo app (a agência não tem permissão de assinatura).</p>
            ) : me.role !== "ADMIN" && (
              <ActionForm action={A.signContractAction} hidden={h} className="mt-4">
                <label className="flex items-start gap-2 text-sm"><input type="checkbox" required className="mt-1 size-4 accent-plum" /> Li o contrato abaixo e concordo com todos os termos.</label>
                <SubmitButton className="btn mt-3 w-full" pending="Registrando assinatura…">Assinar contrato</SubmitButton>
              </ActionForm>
            )}
            <p className="mt-3 text-xs text-ink-soft">Precisa mudar algo? Altere a proposta e o contrato é gerado de novo.</p>
            <TermsForm d={d} brand={iAmBrand} />
            <Cancel d={d} />
          </Box>
        );
      }
    case "AGUARDANDO_PAGAMENTO":
      return iAmBrand ? (
        <Box title={d.paymentType === "PERMUTA" ? "Confirmar a permuta" : "Depósito protegido"} tone="money">
          {d.amount > 0 && <p className="text-sm">O valor em dinheiro fica <b>retido pela Influ</b> e só vai para o influenciador depois que você aprovar a publicação.</p>}
          {d.paymentType !== "DINHEIRO" && (
            <p className="mt-2 rounded-xl bg-violet-soft p-2 text-sm">🎁 Permuta: <b>{d.barterDescription}</b> ({brl(d.barterValue)}). Ao confirmar, você paga a taxa da Influ de <b>{brl(barterFee(d.barterValue))}</b> e recebe o passo a passo para entregar.</p>
          )}
          <dl className="mt-3 grid grid-cols-[1fr_auto] gap-x-3 text-sm">
            {d.amount > 0 && <><dt className="text-mute">Depósito retido</dt><dd>{brl(d.amount)}</dd></>}
            {d.paymentType !== "DINHEIRO" && <><dt className="text-mute">Taxa sobre a permuta</dt><dd>{brl(barterFee(d.barterValue))}</dd></>}
            <dt className="font-bold">{paymentsLive() ? "Total a pagar" : "Sai do seu saldo agora"}</dt><dd className="font-bold">{brl(d.amount + (d.paymentType !== "DINHEIRO" ? barterFee(d.barterValue) : 0))}</dd>
          </dl>
          <p className="mt-2 text-sm">Seu saldo: <b>{brl(me.balance)}</b></p>
          {paymentsLive() ? (
            <>
              {/* pagamentos reais: paga direto (Pix/boleto/cartão) ou, se tiver saldo, usa o saldo */}
              <DealCharge d={d} me={me} />
              {me.balance >= dealTotal(d) && (
                <ActionForm action={A.payEscrowAction} hidden={h} className="mt-2"><SubmitButton className="btn btn-ghost w-full" pending="Processando…">Usar meu saldo ({brl(me.balance)})</SubmitButton></ActionForm>
              )}
            </>
          ) : me.balance < d.amount + (d.paymentType !== "DINHEIRO" ? barterFee(d.barterValue) : 0)
            ? <Link href="/carteira" className="btn btn-money mt-3 w-full">Adicionar saldo via Pix</Link>
            : <ActionForm action={A.payEscrowAction} hidden={h} className="mt-3"><SubmitButton className="btn btn-money w-full" pending="Processando…">{d.paymentType === "PERMUTA" ? "Confirmar permuta" : `Depositar ${brl(d.amount)}`}</SubmitButton></ActionForm>}
          <Cancel d={d} />
        </Box>
      ) : (
        <Box title="Aguardando o depósito">
          <p className="text-sm text-ink-soft">Contrato assinado! Assim que a marca depositar, você recebe o aviso aqui para começar a produzir. Não publique antes do depósito confirmado.</p>
        </Box>
      );
    case "EM_EXECUCAO":
      if (d.paymentType !== "DINHEIRO" && d.barterStatus !== "RECEBIDA") return <BarterBox d={d} me={me} iAmBrand={iAmBrand} />;
      return iAmBrand ? (
        <Box title={d.escrowAmount > 0 ? `${brl(d.escrowAmount)} retidos com segurança` : "Permuta entregue ✓"} tone="money">
          <p className="text-sm">O influenciador está produzindo. Prazo: <b>{d.deadline ? dateBR(d.deadline) : "15 dias após o depósito"}</b>. Você vai revisar a entrega antes de qualquer valor ser liberado.</p>
        </Box>
      ) : (
        <Box title="Hora de publicar" tone="money">
          <p className="text-sm">{d.escrowAmount > 0 ? <>O pagamento de <b>{brl(d.escrowAmount)}</b> está garantido. </> : <>Permuta recebida ✓. </>}Publique e envie o link aqui.</p>
          {d.scriptRequired && d.scriptStatus !== "APROVADO" ? (
            <p className="mt-3 rounded-xl bg-white/70 p-3 text-sm">📝 Antes de publicar, envie o <a href="#roteiro" className="font-bold underline">roteiro</a> e espere a marca aprovar (está no contrato).</p>
          ) : <ActionForm action={A.submitDeliveryAction} hidden={h} className="mt-3 flex flex-col gap-3">
            <label className="field"><span>Link da publicação</span><input name="url" type="url" required className="input" placeholder="https://www.instagram.com/reel/…" /></label>
            <label className="field"><span>O que foi entregue</span><textarea name="notes" className="input" required placeholder="Ex.: Reels publicado dia 12 com marcação; 3 stories com link e localização." /></label>
            <SubmitButton className="btn w-full" pending="Conferindo a entrega…">Enviar entrega</SubmitButton>
          </ActionForm>}
        </Box>
      );
    case "ENTREGUE":
      return (
        <Box title="Entrega em revisão">
          <a href={d.deliveryUrl!} target="_blank" rel="noopener noreferrer" className="break-all text-sm font-semibold text-plum underline">{d.deliveryUrl}</a>
          {d.deliveryNotes && <p className="mt-2 text-sm text-ink-soft">{d.deliveryNotes}</p>}
          {d.deliveryAiCheck && (
            <div className="mt-3 rounded-xl bg-plum-soft p-3 text-sm">
              <p className="font-bold">Checagem automática</p>
              <p className="mt-1 whitespace-pre-line text-ink-soft">{d.deliveryAiCheck}</p>
            </div>
          )}
          <p className="mt-3 text-xs text-mute">Liberação automática em {dateBR(d.autoReleaseAt, true)} se não houver contestação.</p>
          {iAmBrand && (
            <>
              <ActionForm action={A.approveDeliveryAction} hidden={h} className="mt-3">
                <SubmitButton className="btn btn-money w-full" pending="Liberando…">{d.escrowAmount > 0 ? `Aprovar e liberar ${brl(d.escrowAmount - fee)}` : "Aprovar entrega"}</SubmitButton>
              </ActionForm>
              <details className="mt-3">
                <summary className="cursor-pointer text-sm font-semibold text-danger">Algo errado? Contestar entrega</summary>
                <ActionForm action={A.disputeAction} hidden={h} className="mt-2">
                  <textarea name="reason" required className="input" placeholder="Explique o que não foi cumprido." />
                  <SubmitButton className="btn btn-danger mt-2 w-full">Contestar e manter o valor retido</SubmitButton>
                </ActionForm>
              </details>
            </>
          )}
        </Box>
      );
    case "DISPUTA":
      return (
        <Box title="Em análise pela Influ" tone="warn">
          <p className="text-sm">Motivo: “{d.disputeReason}”</p>
          <p className="mt-2 text-sm">{d.escrowAmount > 0 ? `${brl(d.escrowAmount)} continuam retidos até a decisão.` : "A equipe Influ vai analisar o comprovante da permuta e a conversa."}</p>
          {me.role === "ADMIN" && (
            <div className="mt-3 grid grid-cols-1 gap-2">
              <ActionForm action={A.resolveDisputeAction} hidden={{ ...h, winner: "influencer" }}><SubmitButton className="btn btn-money w-full">Liberar para o influenciador</SubmitButton></ActionForm>
              <ActionForm action={A.resolveDisputeAction} hidden={{ ...h, winner: "brand" }}><SubmitButton className="btn btn-ghost w-full">Estornar para a marca</SubmitButton></ActionForm>
            </div>
          )}
        </Box>
      );
    case "CONCLUIDA": {
      const myReview = d.reviews.find((r) => r.authorId === me.id);
      // quem avalia a marca é o influenciador e vice-versa
      const criteria = REVIEW_CRITERIA[iAmBrand ? "INFLUENCER" : "BRAND"];
      const bothConsent = d.showcaseBrand && d.showcaseInfluencer;
      return (
        <Box title="Parceria concluída" tone="money">
          <p className="text-sm">Concluída em {dateBR(d.completedAt)}. {iAmBrand ? "Obrigado por usar a Influ!" : d.amount > 0
            ? `${me.role === "AGENCY" ? "O influenciador recebeu" : "Você recebeu"} ${brl(d.amount - fee - Math.round((d.amount * d.agencyPct) / 100))} na carteira${d.agencyPct ? ` (já descontados ${d.agencyPct}% da agência)` : ""}.`
            : "Parceria em permuta concluída. 🎁"}</p>
          {me.role !== "ADMIN" && me.role !== "AGENCY" && (myReview ? (
            <div className="mt-3 text-sm">
              <p>Sua avaliação: <span className="text-ouro">{"★".repeat(myReview.rating)}</span> {myReview.comment && `— “${myReview.comment}”`}</p>
              <p className="mt-1 text-xs text-ink-soft">{bothConsent ? "Esta parceria aparece como case de sucesso no feed." : "Vira case de sucesso no feed se as duas partes autorizarem."}</p>
            </div>
          ) : (
            <ActionForm action={A.reviewAction} hidden={h} className="mt-3 flex flex-col gap-3">
              <p className="text-sm font-semibold">Avalie {iAmBrand ? "o influenciador" : "a marca"}</p>
              {criteria.map((c) => (
                <fieldset key={c.key}>
                  <legend className="text-xs text-ink-soft">{c.label}</legend>
                  <div className="mt-1 flex gap-1">
                    {[1, 2, 3, 4, 5].map((n) => (
                      <label key={n} className="chip"><input type="radio" name={`c_${c.key}`} value={n} required defaultChecked={n === 5} /><span>{n}★</span></label>
                    ))}
                  </div>
                </fieldset>
              ))}
              <textarea name="comment" className="input min-h-16" placeholder="Como foi trabalhar junto? (aparece no perfil)" />
              <label className="flex items-start gap-2 text-sm">
                <input type="checkbox" name="showcase" defaultChecked className="mt-1 size-4 accent-plum" />
                Autorizo mostrar esta parceria como case de sucesso no feed da Influ (sem valores).
              </label>
              <SubmitButton className="btn w-full">Enviar avaliação</SubmitButton>
            </ActionForm>
          ))}
          {me.role !== "ADMIN" && me.role !== "AGENCY" && (
            <Link href={`/parcerias/nova?repetir=${d.id}`} className="btn btn-ghost mt-3 w-full">Repetir esta parceria</Link>
          )}
        </Box>
      );
    }
    case "CANCELADA":
      return <Box title="Parceria cancelada"><p className="text-sm text-ink-soft">Nenhum valor ficou retido. Você pode iniciar uma nova proposta a qualquer momento.</p></Box>;
  }
}

function Sig({ label, at }: { label: string; at: Date | null }) {
  return (
    <p className="flex items-center justify-between border-b border-alert/15 py-1.5 text-sm">
      <span>{label}</span>
      {at ? <b className="text-jade">Assinou {dateBR(at, true)}</b> : <span className="text-alert">Pendente</span>}
    </p>
  );
}

function Terms({ d }: { d: FullDeal }) {
  return (
    <section className="panel p-5">
      <h2 className="display mb-2 text-lg font-bold">Termos atuais</h2>
      <dl className="grid grid-cols-2 gap-y-2 text-sm">
        <dt className="text-mute">Valor</dt><dd className="font-bold">{dealPrice(d)}</dd>
        {d.paymentType !== "DINHEIRO" && <><dt className="text-mute">Permuta</dt><dd>{d.barterDescription}</dd></>}
        <dt className="text-mute">Rede</dt><dd>{PLATFORM_LABEL[d.platform] ?? d.platform}</dd>
        <dt className="text-mute">Prazo</dt><dd>{d.deadline ? dateBR(d.deadline) : "15 dias após depósito"}</dd>
        {d.feeWaived
          ? <><dt className="text-mute">Comissão Influ</dt><dd className="font-semibold text-jade">🎁 grátis (promoção)</dd></>
          : <><dt className="text-mute">Influ ({FEE_PERCENT}%)</dt><dd>{brl(platformFee(d.amount))}</dd></>}
      </dl>
      <p className="mt-3 whitespace-pre-line border-t border-line pt-3 text-sm text-ink-soft">{d.deliverables}</p>
      {d.campaign && <Link href={`/campanhas/${d.campaign.id}`} className="mt-3 block text-sm font-semibold text-plum underline">Ver campanha original</Link>}
      <p className="mt-3 text-xs text-mute">Marca nível <Medal tier={d.brand.brand!.tier} /> · Influenciador nível <Medal tier={d.influencer.influencer!.tier} /></p>
    </section>
  );
}

/** Etapa da permuta: cada lado vê o que precisa fazer, e tudo fica registrado com data e autor */
function BarterBox({ d, me, iAmBrand }: { d: FullDeal; me: CurrentUser; iAmBrand: boolean }) {
  const h = { dealId: d.id };
  const actor = me as Actor;
  const steps = [
    ["Permuta combinada e taxa paga", true],
    [d.barterStatus === "ENVIADA" ? `Marca registrou o envio${d.barterSentAt ? ` em ${dateBR(d.barterSentAt, true)}` : ""}` : "Marca entrega (ou valida o código na loja)", d.barterStatus === "ENVIADA"],
    ["Recebimento confirmado", false],
  ] as const;
  return (
    <Box title="🎁 Permuta em andamento" tone="money">
      <p className="text-sm"><b>{d.barterDescription}</b> · valor declarado {brl(d.barterValue)}</p>
      <ol className="mt-3 flex flex-col gap-1.5 text-sm">
        {steps.map(([t, done], i) => <li key={i} className={done ? "text-jade" : "text-ink-soft"}>{done ? "✓" : `${i + 1}.`} {t}</li>)}
      </ol>
      {d.barterProof && <p className="mt-2 rounded-xl bg-bg p-2 text-xs">Comprovante da marca: <b>{d.barterProof}</b></p>}
      {d.barterStatus === "CONTESTADA" && <p className="mt-2 text-sm text-danger">Contestada: em análise pela equipe Influ.</p>}
      {iAmBrand ? (
        <div className="mt-4 flex flex-col gap-4">
          <ActionForm action={A.validateVoucherAction} hidden={h} className="flex flex-col gap-2">
            <label className="field"><span>Entregou pessoalmente? Digite o código que o influenciador mostrar</span>
              <input name="code" required className="input uppercase" placeholder="PX-XXXXXX" autoComplete="off" /></label>
            <SubmitButton className="btn btn-money" pending="Validando…">Validar código</SubmitButton>
          </ActionForm>
          {d.barterStatus === "PENDENTE" && (
            <ActionForm action={A.barterSentAction} hidden={h} className="flex flex-col gap-2 border-t border-line pt-3">
              <label className="field"><span>Enviou pelo correio ou entregou de outro jeito? Registre o comprovante</span>
                <input name="proof" required className="input" placeholder="Rastreio, nº da nota, data da retirada…" /></label>
              <SubmitButton className="btn btn-ghost" pending="Registrando…">Registrar envio</SubmitButton>
            </ActionForm>
          )}
        </div>
      ) : actor.actorId ? (
        <p className="mt-3 rounded-xl bg-bg p-3 text-sm">A confirmação do recebimento é feita pelo próprio influenciador. Código dele: <b>{d.barterVoucher}</b></p>
      ) : me.role === "INFLUENCER" ? (
        <div className="mt-4 flex flex-col gap-3">
          <div className="rounded-2xl bg-white p-3 text-center ring-1 ring-line">
            <p className="text-xs text-mute">Seu código de permuta: mostre na loja</p>
            <p className="display text-[1.8rem] font-extrabold tracking-[.15em] text-violet">{d.barterVoucher}</p>
          </div>
          <ActionForm action={A.confirmBarterAction} hidden={h}><SubmitButton className="btn btn-vivid w-full" pending="Confirmando…">Recebi a permuta</SubmitButton></ActionForm>
          <details>
            <summary className="cursor-pointer text-sm text-mute underline">Não recebi</summary>
            <ActionForm action={A.contestBarterAction} hidden={h} className="mt-2 flex flex-col gap-2">
              <textarea name="reason" required className="input" placeholder="Conte o que aconteceu (ex.: o pedido não chegou, rastreio parado desde o dia 10)" />
              <SubmitButton className="btn btn-danger" pending="Enviando…">Contestar</SubmitButton>
            </ActionForm>
          </details>
          <p className="text-xs text-mute">Você só precisa publicar depois de receber. Se a marca registrar o envio e você não responder em 7 dias, conta como recebido.</p>
        </div>
      ) : null}
    </Box>
  );
}

async function TermsForm({ d, brand }: { d: FullDeal; brand: boolean }) {
  // catálogo da marca para escolher a permuta com um clique
  const P = await import("@/lib/products");
  const bp = brand ? await db.query.brandProfiles.findFirst({ where: eq(brandProfiles.userId, d.brandId) }) : null;
  const products = bp ? (await P.listProducts(bp.id, true)).map((p) => ({ id: p.id, name: p.name, price: p.price })) : [];
  const deadline = d.deadline ? new Date(d.deadline).toISOString().slice(0, 10) : "";
  return (
    <details className="mt-4">
      <summary className="cursor-pointer text-sm font-semibold text-plum">Alterar proposta</summary>
      <ActionForm action={A.updateTermsAction} hidden={{ dealId: d.id }} className="mt-3 flex flex-col gap-3">
        <PaymentFields locked={!brand} defaultType={d.paymentType} defaultAmount={d.amount ? (d.amount / 100).toFixed(2).replace(".", ",") : ""}
          defaultBarter={d.barterDescription ?? ""} defaultBarterValue={d.barterValue ? (d.barterValue / 100).toFixed(0) : ""} products={products} />
        <label className="field"><span>Prazo</span><input name="deadline" type="date" className="input" defaultValue={deadline} /></label>
        {brand && <DealOptionsFields scriptRequired={d.scriptRequired} recurring={d.recurring} />}
        <label className="field"><span>Rede</span>
          <select name="platform" className="input" defaultValue={d.platform}>{PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</select>
        </label>
        <label className="field"><span>Entregas</span><textarea name="deliverables" className="input" defaultValue={d.deliverables} required /></label>
        <SubmitButton className="btn btn-ghost w-full">Enviar nova proposta</SubmitButton>
      </ActionForm>
    </details>
  );
}

function Cancel({ d }: { d: FullDeal }) {
  return (
    <ActionForm action={A.cancelDealAction} hidden={{ dealId: d.id }} className="mt-3">
      <SubmitButton className="w-full text-center text-sm text-mute underline hover:text-danger">Cancelar parceria</SubmitButton>
    </ActionForm>
  );
}

function Contract({ d }: { d: FullDeal }) {
  return (
    <details className="panel p-5" open={d.status === "CONTRATO_PENDENTE"}>
      <summary className="display cursor-pointer text-lg font-bold">Contrato</summary>
      <div className="contract mt-3 max-h-[28rem] overflow-y-auto rounded-xl bg-bg p-4">{d.contractText}</div>
      <p className="mt-2 break-all text-xs text-mute">Código de integridade (SHA-256): {d.contractHash}</p>
      {d.brandSignMeta && <p className="mt-1 text-xs text-mute">Marca: {d.brandSignMeta}</p>}
      {d.influencerSignMeta && <p className="mt-1 text-xs text-mute">Influenciador: {d.influencerSignMeta}</p>}
      <p className="mt-1 text-xs text-mute">Prazo de revisão da entrega: {AUTO_RELEASE_DAYS} dias.</p>
    </details>
  );
}
