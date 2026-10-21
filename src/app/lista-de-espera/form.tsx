"use client";
// Pré-cadastro da lista de espera. Parte curta obrigatória + parte "quanto mais completo, melhor".
// Tudo o que for preenchido aqui vira o perfil da pessoa no dia do lançamento.
import { startTransition, useActionState, useState } from "react";
import Link from "next/link";
import { ChipGroup } from "@/components/forms";
import { joinWaitlistAction } from "@/app/actions";
import { audienceField, MAIN_NETWORKS, MAIN_NETWORKS_TEXT, NICHES, OFFER_FORMATS, PLATFORMS, PLATFORM_LABEL, STATES, STREAM_PLATFORMS, compact } from "@/lib/constants";

type Kind = "INFLUENCER" | "BRAND";
const BRAND_NETS = ["INSTAGRAM", "TIKTOK", "YOUTUBE", "LINKEDIN", "FACEBOOK", "X"];

export function WaitlistForm({ initial, refCode, minFollowers }: { initial: Kind; refCode?: string; minFollowers: number }) {
  const [state, action, pending] = useActionState(joinWaitlistAction, undefined);
  const [kind, setKind] = useState<Kind>(initial);
  const [nets, setNets] = useState<Record<string, { handle: string; followers: string }>>({});
  const [birth, setBirth] = useState("");
  const total = Object.values(nets).reduce((a, n) => a + (Number(n.followers.replace(/\D/g, "")) || 0), 0);
  // regra de entrada: 3.000 numa ÚNICA rede principal (a soma não vale)
  const main = Object.entries(nets).filter(([p]) => MAIN_NETWORKS.includes(p)).map(([p, n]) => ({ p, f: Number(n.followers.replace(/\D/g, "")) || 0 })).sort((a, b) => b.f - a.f)[0];
  const ok = (main?.f ?? 0) >= minFollowers;
  const age = (() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
    const [y, m, d] = birth.split("-").map(Number), t = new Date();
    return t.getFullYear() - y - (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d) ? 1 : 0);
  })();
  const minor = kind === "INFLUENCER" && age !== null && age >= 13 && age < 18;

  if (state?.ok) {
    const below = state.data?.below as boolean;
    return (
      <div className="panel flex flex-col gap-3 p-6" role="status" data-testid="waitlist-ok">
        <p className="text-4xl">📬</p>
        <h2 className="display text-2xl font-extrabold">Confira seu e-mail</h2>
        <p className="text-ink-soft">Enviamos um link para <b>{String(state.data?.email)}</b>. Clique nele para <b>confirmar seu lugar na fila</b> e pegar seu link de indicação: cada amigo que entrar pelo seu link faz você subir na fila.</p>
        {below && <p className="rounded-xl bg-jade-soft p-3 text-sm text-ink-soft">Você entra no lançamento como <b>🌱 Semente</b>: participa da comunidade, dos desafios das marcas e dos cupons de afiliado. As parcerias pagas abrem quando você tiver <b>{minFollowers.toLocaleString("pt-BR")} numa rede principal</b> ({MAIN_NETWORKS_TEXT}), e a promoção é automática.</p>}
        <p className="text-sm text-mute">Não chegou? Olhe a caixa de spam ou promoções.</p>
        <Link href={`/como-funciona?tipo=${kind === "BRAND" ? "marca" : "criador"}`} className="btn btn-ghost self-start">Enquanto isso, veja como a Influ funciona →</Link>
      </div>
    );
  }

  const platforms = kind === "BRAND" ? BRAND_NETS : [...PLATFORMS];
  const toggle = (p: string, on: boolean) => setNets((n) => { const c = { ...n }; if (on) c[p] = { handle: "", followers: "" }; else delete c[p]; return c; });

  return (
    <form
      // envio sem o "reset" automático do React: se der erro, nada do que foi digitado se perde
      onSubmit={(e) => { e.preventDefault(); const fd = new FormData(e.currentTarget); startTransition(() => action(fd)); }}
      className="panel flex flex-col gap-5 p-5 sm:p-7" data-testid="waitlist-form">
      <input type="hidden" name="kind" value={kind} />
      {refCode && <input type="hidden" name="ref" value={refCode} />}
      <div role="radiogroup" aria-label="Quem é você" className="grid grid-cols-2 gap-1 rounded-full bg-bg p-1">
        {(["INFLUENCER", "BRAND"] as const).map((k) => (
          <button key={k} type="button" role="radio" aria-checked={kind === k} onClick={() => { setKind(k); setNets({}); }}
            className={`rounded-full px-2 py-2 text-sm font-semibold ${kind === k ? "bg-ink text-white" : "text-ink-soft"}`}>
            {k === "INFLUENCER" ? "Sou criador(a)" : "Sou marca"}
          </button>
        ))}
      </div>

      <section className="flex flex-col gap-4">
        <h2 className="display text-lg font-bold">1. O básico <span className="text-sm font-semibold text-mute">(obrigatório)</span></h2>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          <label className="field"><span>{kind === "BRAND" ? "Seu nome (responsável)" : "Nome completo"}</span><input className="input" name="name" required autoComplete="name" /></label>
          <label className="field"><span>E-mail</span><input className="input" name="email" type="email" required autoComplete="email" /></label>
          <label className="field"><span>WhatsApp</span><input className="input" name="phone" inputMode="tel" placeholder="(13) 99999-9999" autoComplete="tel" /></label>
          <div className="grid grid-cols-[1fr_5.5rem] gap-2">
            <label className="field"><span>Cidade</span><input className="input" name="city" required /></label>
            <label className="field"><span>UF</span>
              <select className="input" name="state" required defaultValue=""><option value="" disabled>—</option>{STATES.map((s) => <option key={s}>{s}</option>)}</select>
            </label>
          </div>
          {kind === "INFLUENCER" ? (
            <label className="field"><span>Data de nascimento</span>
              <input className="input" name="birthDate" type="date" required value={birth} onChange={(e) => setBirth(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
            </label>
          ) : (
            <label className="field"><span>Nome da empresa</span><input className="input" name="companyName" required /></label>
          )}
        </div>
        {kind === "INFLUENCER" && age !== null && age < 13 && <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm text-alert">A Influ é para quem tem 13 anos ou mais.</p>}
        {minor && (
          <fieldset className="flex flex-col gap-3 rounded-2xl border-2 border-violet/30 bg-violet-soft/40 p-4">
            <legend className="px-1 text-sm font-bold text-violet">Responsável legal (obrigatório para menores de 18)</legend>
            <p className="text-sm text-ink-soft">No lançamento, seu responsável recebe um e-mail para autorizar a conta.</p>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <label className="field"><span>Nome do responsável</span><input className="input" name="guardianName" required autoComplete="off" /></label>
              <label className="field"><span>Parentesco</span>
                <select className="input" name="guardianRelation" required defaultValue=""><option value="" disabled>—</option><option>Mãe</option><option>Pai</option><option>Tutor(a) legal</option></select>
              </label>
              <label className="field"><span>E-mail do responsável</span><input className="input" name="guardianEmail" type="email" required autoComplete="off" /></label>
              <label className="field"><span>CPF do responsável</span><input className="input" name="guardianTaxId" inputMode="numeric" required autoComplete="off" /></label>
            </div>
          </fieldset>
        )}
      </section>

      {/* redes sociais: criador = obrigatório (@ + seguidores); marca = opcional */}
      <fieldset className="flex flex-col gap-3">
        <legend className="display mb-2 text-lg font-bold">
          {kind === "INFLUENCER" ? <>2. Suas redes <span className="text-sm font-semibold text-mute">(pelo menos uma)</span></> : <>2. Redes da marca <span className="text-sm font-semibold text-mute">(opcional)</span></>}
        </legend>
        <p className="-mt-1 text-sm text-mute">{kind === "INFLUENCER"
          ? "Informe o @ e os seguidores de cada rede. Vamos conferir os números antes do lançamento e, depois, você conecta a conta oficial para ganhar o selo ✓."
          : "Ajuda os criadores a conhecerem sua marca antes de aceitar uma parceria."}</p>
        <div className="flex flex-wrap gap-1.5">
          {platforms.map((p) => (
            <label key={p} className="chip">
              <input type="checkbox" checked={p in nets} onChange={(e) => toggle(p, e.target.checked)} data-testid={`net-${p}`} />
              <span>{PLATFORM_LABEL[p]}{(STREAM_PLATFORMS as readonly string[]).includes(p) && p !== "YOUTUBE" ? " 🎮" : ""}</span>
            </label>
          ))}
        </div>
        {Object.keys(nets).map((p) => (
          <div key={p} className="grid grid-cols-[1fr_8rem] gap-2 sm:grid-cols-[8rem_1fr_9rem] sm:items-end">
            <p className="col-span-2 text-sm font-bold sm:col-span-1 sm:pb-3">{PLATFORM_LABEL[p]}</p>
            <label className="field"><span className="text-xs">@ da conta</span>
              <input className="input" name={`handle_${p}`} placeholder="@perfil" required={kind === "INFLUENCER"} value={nets[p].handle} onChange={(e) => setNets((n) => ({ ...n, [p]: { ...n[p], handle: e.target.value } }))} />
            </label>
            <label className="field"><span className="text-xs">{audienceField(p).split(" no ")[0]}{kind === "BRAND" && " (opcional)"}</span>
              <input className="input" name={`followers_${p}`} inputMode="numeric" required={kind === "INFLUENCER"} value={nets[p].followers} onChange={(e) => setNets((n) => ({ ...n, [p]: { ...n[p], followers: e.target.value } }))} />
            </label>
          </div>
        ))}
        {kind === "INFLUENCER" && total > 0 && (
          <p className={`rounded-xl px-3 py-2 text-sm ${ok ? "bg-jade-soft text-jade" : "bg-alert-soft text-ink-soft"}`} aria-live="polite" data-testid="followers-total">
            Público somando as redes: <b>{compact(total)}</b>.{" "}
            {ok ? `Sua rede principal (${PLATFORM_LABEL[main!.p]}) já passa de ${minFollowers.toLocaleString("pt-BR")} ✓ Você entra pronto para fechar parcerias.`
              : `Para fechar parcerias é preciso ${minFollowers.toLocaleString("pt-BR")} em pelo menos uma rede principal (${MAIN_NETWORKS_TEXT}); a soma não vale. Enquanto isso, você entra como 🌱 Semente e sobe sozinho quando chegar lá.`}
          </p>
        )}
      </fieldset>

      <details className="group rounded-2xl border border-line p-4" open>
        <summary className="cursor-pointer list-none">
          <span className="display text-lg font-bold">3. Quanto mais completo, melhor</span>
          <span className="block text-sm text-mute">Opcional, mas perfis completos têm prioridade na curadoria e já entram prontos para fechar parceria.</span>
        </summary>
        <div className="mt-4 flex flex-col gap-4">
          {kind === "INFLUENCER" ? (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="field"><span>@ principal</span><input className="input" name="handle" placeholder="@seuperfil" /></label>
                <label className="field"><span>Cobra a partir de (R$)</span><input className="input" name="priceFrom" inputMode="decimal" placeholder="300" /></label>
              </div>
              <div className="field"><span>Nichos (até 5)</span><ChipGroup name="niches" options={NICHES} /></div>
              <div className="field"><span>O que você produz</span><ChipGroup name="contentTypes" options={OFFER_FORMATS} /></div>
              <div className="flex flex-col gap-2 text-sm">
                <label className="flex items-center gap-2"><input type="checkbox" name="acceptsBarter" className="size-5" /> Aceito permuta (produto ou serviço em vez de dinheiro)</label>
                <label className="flex items-center gap-2"><input type="checkbox" name="inPerson" className="size-5" /> Topo ações presenciais (eventos, lojas, visitas)</label>
              </div>
              <label className="field"><span>Sobre você e seu público</span><textarea className="input" name="bio" maxLength={400} placeholder="O que você publica, quem te acompanha, onde está seu público." /></label>
            </>
          ) : (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <label className="field"><span>Segmento</span><select className="input" name="segment" defaultValue="lifestyle">{NICHES.map((n) => <option key={n}>{n}</option>)}</select></label>
                <label className="field"><span>Verba mensal para criadores (R$)</span><input className="input" name="monthlyBudget" inputMode="numeric" placeholder="2000" /></label>
                <label className="field sm:col-span-2"><span>Site</span><input className="input" name="website" placeholder="https://suamarca.com.br" /></label>
              </div>
              <label className="field"><span>Que tipo de criador vocês procuram?</span><textarea className="input" name="lookingFor" maxLength={400} placeholder="Ex.: criadoras de beleza de Santos e região, 10 mil a 100 mil seguidores." /></label>
              <label className="field"><span>Já tem uma ideia de campanha?</span><textarea className="input" name="campaignIdea" maxLength={600} placeholder="Ex.: lançamento da coleção de verão em dezembro, com 10 criadoras." /></label>
            </>
          )}
        </div>
      </details>

      <div className="flex flex-col gap-3 text-sm text-ink-soft">
        <label className="flex items-start gap-3">
          <input type="checkbox" name="consent" required className="mt-0.5 size-5 shrink-0" data-testid="consent" />
          <span>Li e aceito os <a href="/termos" target="_blank" className="font-semibold text-brand-deep underline">Termos</a> e a <a href="/privacidade" target="_blank" className="font-semibold text-brand-deep underline">Política de Privacidade</a> e
            autorizo a Influ a <b>criar minha conta automaticamente no lançamento</b> com estes dados e me avisar por e-mail.{minor && " Meu responsável vai autorizar a conta."}</span>
        </label>
        <label className="flex items-start gap-3">
          <input type="checkbox" name="whatsappOptIn" className="mt-0.5 size-5 shrink-0" />
          <span>Quero receber o aviso do lançamento também no WhatsApp.</span>
        </label>
      </div>
      {state?.error && <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{state.error}</p>}
      <button type="submit" className="btn btn-vivid" disabled={pending} aria-busy={pending}>{pending ? "Enviando…" : "Garantir meu lugar na lista"}</button>
    </form>
  );
}
