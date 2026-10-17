"use client";
import { useState } from "react";
import { ActionForm, ChipGroup, SubmitButton } from "@/components/forms";
import { signupAction } from "@/app/actions";
import { NICHES, PLATFORMS, PLATFORM_LABEL, STATES, influencerTier, brandTier, TIER_INFO, compact } from "@/lib/constants";

export function SignupForm({ initial }: { initial: "INFLUENCER" | "BRAND" }) {
  const [role, setRole] = useState(initial);
  const [nets, setNets] = useState<Record<string, string>>({}); // rede -> seguidores
  const followers = String(Object.values(nets).reduce((a, v) => a + (Number(v.replace(/\D/g, "")) || 0), 0));
  const [budget, setBudget] = useState("");
  const tier = role === "INFLUENCER"
    ? influencerTier(Number(followers.replace(/\D/g, "")) || 0)
    : brandTier((Number(budget.replace(/\D/g, "")) || 0) * 100);

  return (
    <ActionForm action={signupAction} className="panel flex flex-col gap-5 p-5 sm:p-7" hidden={{ role }}>
      <div role="radiogroup" aria-label="Tipo de conta" className="grid grid-cols-2 gap-2 rounded-full bg-bg p-1">
        {(["BRAND", "INFLUENCER"] as const).map((r) => (
          <button key={r} type="button" role="radio" aria-checked={role === r} onClick={() => setRole(r)}
            className={`rounded-full py-2 text-sm font-semibold ${role === r ? "bg-ink text-white" : "text-ink-soft"}`}>
            {r === "BRAND" ? "Sou marca" : "Sou influenciador"}
          </button>
        ))}
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <label className="field"><span>{role === "BRAND" ? "Seu nome (responsável)" : "Nome"}</span><input className="input" name="name" required /></label>
        <label className="field"><span>E-mail</span><input className="input" name="email" type="email" required /></label>
        <label className="field"><span>Senha</span><input className="input" name="password" type="password" minLength={6} required /></label>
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
                  <label key={p} className="field"><span className="text-xs">Seguidores no {PLATFORM_LABEL[p]}</span>
                    <input className="input" name={`followers_${p}`} inputMode="numeric" required value={nets[p]}
                      onChange={(e) => setNets((n) => ({ ...n, [p]: e.target.value }))} />
                  </label>
                ))}
              </div>
            )}
          </fieldset>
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

      <p className="rounded-xl bg-bg px-3 py-2 text-sm text-ink-soft" aria-live="polite">
        {role === "INFLUENCER" && Number(followers) > 0 && <>Total: <b>{compact(Number(followers))} seguidores</b>. </>}
        Você entra no nível <b>{TIER_INFO[tier].label}</b> ({role === "INFLUENCER" ? TIER_INFO[tier].influencer : TIER_INFO[tier].brand})
        e vai conversar com {role === "INFLUENCER" ? "marcas" : "influenciadores"} desse nível e dos vizinhos.
      </p>
      <SubmitButton className="btn btn-vivid" pending="Criando conta…">Criar conta</SubmitButton>
    </ActionForm>
  );
}
