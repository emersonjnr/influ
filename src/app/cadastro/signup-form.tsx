"use client";
import { useState } from "react";
import { ActionForm, ChipGroup, SubmitButton } from "@/components/forms";
import { signupAction } from "@/app/actions";
import { audienceField, isSeedBy, MIN_MAIN_NETWORK, MAIN_NETWORKS_TEXT, NICHES, PLATFORMS, PLATFORM_LABEL, STATES, influencerTier, brandTier, TIER_INFO, compact } from "@/lib/constants";

export function SignupForm({ initial, referral }: { initial: "INFLUENCER" | "BRAND" | "AGENCY"; referral?: string }) {
  const [role, setRole] = useState(initial);
  const [nets, setNets] = useState<Record<string, string>>({}); // rede -> seguidores
  const followers = String(Object.values(nets).reduce((a, v) => a + (Number(v.replace(/\D/g, "")) || 0), 0));
  const [budget, setBudget] = useState("");
  const [birth, setBirth] = useState("");
  const age = (() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
    const [y, m, d] = birth.split("-").map(Number), t = new Date();
    return t.getFullYear() - y - (t.getMonth() + 1 < m || (t.getMonth() + 1 === m && t.getDate() < d) ? 1 : 0);
  })();
  const minor = role === "INFLUENCER" && age !== null && age < 18;
  const tooYoung = role === "INFLUENCER" && age !== null && age < 13;
  const tier = role === "INFLUENCER"
    ? influencerTier(Number(followers.replace(/\D/g, "")) || 0)
    : brandTier((Number(budget.replace(/\D/g, "")) || 0) * 100);

  return (
    <ActionForm action={signupAction} className="panel flex flex-col gap-5 p-5 sm:p-7" hidden={{ role, ...(referral ? { ref: referral } : {}) }}>
      <div role="radiogroup" aria-label="Tipo de conta" className="grid grid-cols-3 gap-1 rounded-full bg-bg p-1">
        {(["BRAND", "INFLUENCER", "AGENCY"] as const).map((r) => (
          <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)}
            className={`rounded-full px-1 py-2 text-[.82rem] font-semibold sm:text-sm ${role === r ? "bg-ink text-white" : "text-ink-soft"}`}>
            {r === "BRAND" ? "Sou marca" : r === "INFLUENCER" ? "Sou influenciador" : "Sou agência"}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="field"><span>{role === "INFLUENCER" ? "Nome" : "Seu nome (responsável)"}</span><input className="input" name="name" required /></label>
        <label className="field"><span>E-mail</span><input className="input" name="email" type="email" required /></label>
        <label className="field"><span>Senha</span><input className="input" name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
        <div className="grid grid-cols-[1fr_5.5rem] gap-2">
          <label className="field"><span>Cidade</span><input className="input" name="city" required /></label>
          <label className="field"><span>UF</span>
            <select className="input" name="state" required defaultValue="">
              <option value="" disabled>—</option>
              {STATES.map((s) => <option key={s}>{s}</option>)}
            </select>
          </label>
        </div>
      </div>

      {role === "INFLUENCER" ? (
        <>
          <label className="field sm:max-w-xs"><span>Data de nascimento</span>
            <input className="input" name="birthDate" type="date" required value={birth} onChange={(e) => setBirth(e.target.value)} max={new Date().toISOString().slice(0, 10)} />
          </label>
          {tooYoung && <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm text-alert">A Influ é para quem tem 13 anos ou mais (a mesma idade mínima das redes sociais).</p>}
          {minor && !tooYoung && (
            <fieldset className="flex flex-col gap-3 rounded-2xl border-2 border-violet/30 bg-violet-soft/40 p-4">
              <legend className="px-1 text-sm font-bold text-violet">Responsável legal (obrigatório para menores de 18)</legend>
              <p className="text-sm text-ink-soft">Seu responsável recebe um e-mail para autorizar a conta e também assina cada contrato com você. Até ele autorizar, seu perfil não aparece para as marcas.</p>
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <label className="field"><span>Nome completo do responsável</span><input className="input" name="guardianName" required autoComplete="off" /></label>
                <label className="field"><span>Parentesco</span>
                  <select className="input" name="guardianRelation" required defaultValue="">
                    <option value="" disabled>—</option><option>Mãe</option><option>Pai</option><option>Tutor(a) legal</option>
                  </select>
                </label>
                <label className="field"><span>E-mail do responsável</span><input className="input" name="guardianEmail" type="email" required autoComplete="off" /></label>
                <label className="field"><span>CPF do responsável</span><input className="input" name="guardianTaxId" inputMode="numeric" required autoComplete="off" /></label>
              </div>
            </fieldset>
          )}
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            <label className="field"><span>@ principal</span><input className="input" name="handle" placeholder="@seuperfil" /></label>
            <label className="field"><span>Engajamento (%)</span><input className="input" name="engagement" inputMode="decimal" placeholder="4,5" /></label>
            <label className="field"><span>Preço a partir de (R$)</span><input className="input" name="priceFrom" inputMode="decimal" placeholder="300" /></label>
          </div>
          <label className="field"><span>Sobre você e seu público</span><textarea className="input" name="bio" placeholder="O que você publica, quem te acompanha, onde está seu público." /></label>
          <div className="field"><span>Nichos</span><ChipGroup name="niches" options={NICHES} /></div>
          <fieldset className="field">
            <span>Redes em que publica e seguidores em cada uma</span>
            <div className="flex flex-wrap gap-1.5">
              {PLATFORMS.map((p) => (
                <label key={p} className="chip">
                  <input type="checkbox" name="platforms" value={p} checked={p in nets}
                    onChange={(e) => setNets((n) => { const c = { ...n }; if (e.target.checked) c[p] = ""; else delete c[p]; return c; })} />
                  <span>{PLATFORM_LABEL[p]}</span>
                </label>
              ))}
            </div>
            {Object.keys(nets).length > 0 && (
              <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-3">
                {Object.keys(nets).map((p) => (
                  <label key={p} className="field"><span className="text-xs">{audienceField(p)}</span>
                    <input className="input" name={`followers_${p}`} inputMode="numeric" required value={nets[p]}
                      onChange={(e) => setNets((n) => ({ ...n, [p]: e.target.value }))} />
                  </label>
                ))}
              </div>
            )}
          </fieldset>
        </>
      ) : role === "AGENCY" ? (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="field"><span>Nome da agência</span><input className="input" name="agencyName" required /></label>
            <label className="field"><span>Site ou Instagram</span><input className="input" name="website" /></label>
          </div>
          <label className="field"><span>Sobre a agência</span><textarea className="input" name="description" placeholder="Que tipo de influenciadores vocês gerenciam, nichos, cidades." /></label>
        </>
      ) : (
        <>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <label className="field"><span>Nome da empresa</span><input className="input" name="companyName" required /></label>
            <label className="field"><span>Segmento</span>
              <select className="input" name="segment">{NICHES.map((n) => <option key={n}>{n}</option>)}</select>
            </label>
            <label className="field"><span>Verba mensal de marketing (R$)</span><input className="input" name="monthlyBudget" inputMode="numeric" value={budget} onChange={(e) => setBudget(e.target.value)} required /></label>
            <label className="field"><span>Site ou Instagram</span><input className="input" name="website" /></label>
          </div>
          <label className="field"><span>O que sua marca faz</span><textarea className="input" name="description" /></label>
        </>
      )}

      {role === "AGENCY" ? (
        <p className="rounded-xl bg-bg px-3 py-2 text-sm text-ink-soft">
          Depois do cadastro você recebe um <b>código da agência</b> para os seus influenciadores entrarem no time, ou pode convidá-los pelo e-mail.
          Eles continuam negociando e recebendo normalmente; você acompanha tudo em um painel.
        </p>
      ) : (
      <p className="rounded-xl bg-bg px-3 py-2 text-sm text-ink-soft" aria-live="polite">
        {role === "INFLUENCER" && Number(followers) > 0 && <>Total: <b>{compact(Number(followers))}</b> somando as redes. </>}
        {role === "INFLUENCER" && Number(followers) > 0 && isSeedBy(Object.entries(nets).map(([platform, v]) => ({ platform, followers: Number(v.replace(/\D/g, "")) || 0 }))) && (
          <span className="mb-1 block font-semibold text-jade" data-testid="signup-seed">🌱 Você entra como Semente: as parcerias pagas abrem com {MIN_MAIN_NETWORK.toLocaleString("pt-BR")} em pelo menos uma rede principal ({MAIN_NETWORKS_TEXT}). A promoção é automática. </span>
        )}
        Você entra no nível <b>{TIER_INFO[tier].label}</b> ({role === "INFLUENCER" ? TIER_INFO[tier].influencer : TIER_INFO[tier].brand})
        e vai conversar com {role === "INFLUENCER" ? "marcas" : "influenciadores"} desse nível e dos vizinhos.
      </p>
      )}
      <label className="flex items-start gap-3 text-sm text-ink-soft">
        <input type="checkbox" name="terms" required className="mt-0.5 size-5 shrink-0 accent-[var(--color-brand)]" />
        <span>{minor ? "Sou menor de idade, meu responsável vai autorizar a conta, e" : "Tenho 18 anos ou mais e"} li e aceito os <a href="/termos" target="_blank" className="font-semibold text-brand-deep underline">Termos de Uso</a> e
          a <a href="/privacidade" target="_blank" className="font-semibold text-brand-deep underline">Política de Privacidade</a>.</span>
      </label>
      <SubmitButton className={`btn btn-vivid ${tooYoung ? "pointer-events-none opacity-50" : ""}`} pending="Criando conta…">Criar conta</SubmitButton>
    </ActionForm>
  );
}
