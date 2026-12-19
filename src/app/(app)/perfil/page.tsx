import { requireUser } from "@/lib/auth";
import { AGE_BANDS, NICHES, SOCIAL_FIELDS, SOCIAL_LABEL, STATES } from "@/lib/constants";
import { ActionForm, ChipGroup, SubmitButton } from "@/components/forms";
import { ImageInput } from "@/components/image-input";
import { audiencePrintAction, updateProfileAction, whatsappAction } from "@/app/actions";
import { audienceSourceLabel } from "@/lib/audience";
import { visionEnabled } from "@/lib/ai";

export const metadata = { title: "Meu painel" };

export default async function PerfilDados() {
  const me = await requireUser();
  const inf = me.influencer, br = me.brand;
  const fromIg = inf?.audienceSource === "INSTAGRAM";
  return (
    <div className="flex flex-col gap-4">
    <ActionForm action={updateProfileAction} className="panel flex flex-col gap-6 p-5 sm:p-7">
      <fieldset className="grid grid-cols-1 gap-4 sm:grid-cols-[auto_1fr]">
        <legend className="display mb-3 text-lg font-bold">Imagens</legend>
        <ImageInput name="avatar" label={inf ? "Foto" : "Logo"} current={me.avatarUrl} shape="round" />
        <ImageInput name="cover" label="Capa (horizontal)" current={me.coverUrl} shape="wide" />
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="display mb-3 text-lg font-bold">{inf ? "Sobre você" : "Sobre a marca"}</legend>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-[1fr_1fr_6rem]">
          <label className="field"><span>{inf ? "Nome" : "Responsável"}</span><input name="name" className="input" defaultValue={me.name} /></label>
          <label className="field"><span>Cidade</span><input name="city" className="input" defaultValue={me.city ?? ""} /></label>
          <label className="field"><span>UF</span><select name="state" className="input" defaultValue={me.state ?? ""}>{STATES.map((s) => <option key={s}>{s}</option>)}</select></label>
        </div>
        {inf && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <label className="field"><span>@ principal</span><input name="handle" className="input" defaultValue={inf.handle} /></label>
              <label className="field"><span>Engajamento médio (%){inf.engagementSource === "INSTAGRAM" && <span className="ml-1 text-xs font-bold text-jade">✓ Instagram</span>}</span><input name="engagement" className="input" disabled={inf.engagementSource === "INSTAGRAM"} defaultValue={String(inf.engagementRate).replace(".", ",")} /></label>
              <label className="field"><span>Preço a partir de (R$)</span><input name="priceFrom" className="input" defaultValue={(inf.priceFrom / 100).toFixed(0)} /></label>
            </div>
            <label className="field"><span>Bio</span><textarea name="bio" className="input" defaultValue={inf.bio} /></label>
            <label className="field"><span>Formatos que você faz (separados por vírgula)</span><input name="contentTypes" className="input" defaultValue={inf.contentTypes.join(", ")} placeholder="Reels, Stories, Unboxing, Live" /></label>
            <div className="field"><span>Nichos</span><ChipGroup name="niches" options={NICHES} defaultValue={inf.niches} /></div>
            <p className="text-sm text-mute">Seguidores e redes ficam na aba <b>Redes sociais</b>: o total define seu nível.</p>
          </>
        )}
        {br && (
          <>
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <label className="field"><span>Empresa</span><input name="companyName" className="input" defaultValue={br.companyName} /></label>
              <label className="field"><span>Segmento</span><select name="segment" className="input" defaultValue={br.segment}>{NICHES.map((n) => <option key={n}>{n}</option>)}</select></label>
              <label className="field"><span>Verba mensal de marketing (R$)</span><input name="monthlyBudget" className="input" defaultValue={(br.monthlyBudget / 100).toFixed(0)} /></label>
              <label className="field"><span>Site</span><input name="website" className="input" defaultValue={br.website ?? ""} /></label>
            </div>
            <label className="field"><span>O que a marca faz</span><textarea name="description" className="input" defaultValue={br.description} /></label>
            <label className="field"><span>Que influenciador vocês procuram</span><textarea name="lookingFor" className="input" defaultValue={br.lookingFor ?? ""} placeholder="Ex.: perfis locais de gastronomia e família, com público de 25 a 45 anos em Joinville." /></label>
          </>
        )}
      </fieldset>

      {br && (
        <fieldset>
          <legend className="display mb-3 text-lg font-bold">Redes da marca</legend>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {SOCIAL_FIELDS.filter((k) => k !== "SITE").map((k) => (
              <label key={k} className="field"><span>{SOCIAL_LABEL[k]}</span>
                <input name={`social_${k}`} className="input" defaultValue={(br.socialLinks as Record<string, string>)[k] ?? ""} placeholder={`link do ${SOCIAL_LABEL[k]}`} />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      {inf && (
        <fieldset disabled={fromIg}>
          <legend className="display mb-1 text-lg font-bold">Seu público</legend>
          <p className="mb-1 text-sm text-mute">É o que as marcas mais perguntam e aparece nas suas Estatísticas.{!fromIg && visionEnabled() && <> Sem digitar: <a href="#print-publico" className="font-semibold text-plum underline">envie um print do Instagram</a> e a gente preenche.</>}</p>
          <p className="mb-3 text-xs font-semibold text-ink-soft" data-testid="audience-source">{audienceSourceLabel(inf.audienceSource, inf.audienceUpdatedAt)}</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <label className="field"><span>% do público feminino</span><input name="audienceFemalePct" className="input" inputMode="numeric" defaultValue={inf.audienceFemalePct ?? ""} placeholder="68" /></label>
            <label className="field sm:col-span-2"><span>Cidade principal</span><input name="audienceTopCity" className="input" defaultValue={inf.audienceTopCity ?? ""} placeholder="Joinville/SC (41%)" /></label>
          </div>
          <p className="mb-2 mt-4 text-sm font-semibold text-ink-soft">Faixa etária do público (%)</p>
          <div className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {AGE_BANDS.map((band) => (
              <label key={band} className="field"><span className="text-xs">{band} anos</span>
                <input name={`age_${band}`} className="input" inputMode="numeric" defaultValue={inf.audienceAges[band] ?? ""} placeholder="0" />
              </label>
            ))}
          </div>
        </fieldset>
      )}

      <SubmitButton pending="Salvando…">Salvar</SubmitButton>
    </ActionForm>

    {inf && !fromIg && visionEnabled() && (
      <ActionForm action={audiencePrintAction} className="panel flex flex-col gap-3 p-5 sm:p-7" >
        <h2 id="print-publico" className="display scroll-mt-24 text-lg font-bold">📷 Preencha seu público com um print</h2>
        <p className="-mt-2 text-sm text-ink-soft">No app do Instagram, abra <b>Painel profissional → Seguidores</b> (ou <b>Visão geral → Seguidores totais</b>) e tire prints das partes <b>Principais cidades</b>, <b>Faixa etária</b> e <b>Gênero</b>. A gente lê e preenche tudo para você.</p>
        <div className="grid grid-cols-3 gap-3 sm:max-w-md">
          <ImageInput name="print1" label="Print 1" maxPx={2200} />
          <ImageInput name="print2" label="Print 2" maxPx={2200} />
          <ImageInput name="print3" label="Print 3" maxPx={2200} />
        </div>
        <p className="rounded-xl bg-bg p-3 text-xs text-ink-soft">🔜 <b>Estamos automatizando:</b> em breve, ao conectar seu Instagram em <a href="/perfil/redes" className="underline">Redes sociais</a>, seu público e engajamento serão preenchidos e atualizados sozinhos. Os prints ficam guardados para a equipe da Influ conferir. O Instagram só mostra esses dados para contas profissionais com 100 seguidores ou mais.</p>
        <SubmitButton className="btn self-start" pending="Lendo os prints…">Ler prints e preencher</SubmitButton>
      </ActionForm>
    )}

    {/* WhatsApp: só com número + consentimento explícito (LGPD e regras do WhatsApp) */}
    <ActionForm action={whatsappAction} className="panel flex flex-col gap-3 p-5 sm:p-7">
      <h2 className="display text-lg font-bold">💬 Avisos no WhatsApp</h2>
      <p className="-mt-2 text-sm text-mute">Receba no WhatsApp os momentos importantes: nova proposta, contrato, pagamento e entrega. Seu número <b>nunca</b> aparece para marcas ou influenciadores.</p>
      <div className="grid grid-cols-1 gap-3 sm:grid-cols-[14rem_1fr] sm:items-end">
        <label className="field"><span>Celular com DDD</span><input name="phone" inputMode="tel" className="input" placeholder="(47) 99999-1234" defaultValue={me.phone ? me.phone.replace(/^55(\d{2})(\d{4,5})(\d{4})$/, "($1) $2-$3") : ""} /></label>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="optIn" defaultChecked={me.whatsappOptIn} className="size-4 accent-plum" /> Aceito receber avisos da Influ pelo WhatsApp</label>
      </div>
      <SubmitButton className="btn btn-ghost self-start" pending="Salvando…">Salvar WhatsApp</SubmitButton>
    </ActionForm>
    </div>
  );
}
