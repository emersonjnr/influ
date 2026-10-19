import { requireUser } from "@/lib/auth";
import { PLATFORMS, PLATFORM_LABEL } from "@/lib/constants";
import { PageTitle } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { collabCreateAction } from "@/app/actions";

export const metadata = { title: "Nova collab em grupo" };

export default async function NovaCollab() {
  await requireUser("BRAND");
  return (
    <div className="mx-auto max-w-2xl">
      <PageTitle title="🎉 Novo evento em grupo" sub="Para ações com data marcada: uma inauguração, uma degustação, um lançamento presencial. Até 20 criadores, cada um com o próprio contrato e pagamento; o grupo combina tudo num chat só." />
      <p className="mb-4 text-sm text-mute">Quer muitos criadores divulgando cada um no seu perfil, sem data marcada? Use a <a href="/vagas" className="font-semibold text-brand-deep underline">divulgação em escala</a>.</p>
      <ActionForm action={collabCreateAction} className="panel flex flex-col gap-4 p-5 sm:p-7">
        <label className="field"><span>Nome da ação</span><input name="title" required className="input" placeholder="Inauguração da loja do centro" /></label>
        <label className="field"><span>Sobre a ação</span><textarea name="description" className="input" placeholder="O que vai acontecer, o clima, o que você espera do grupo." /></label>
        <label className="field"><span>O que cada criador entrega</span><textarea name="deliverables" required className="input" defaultValue={"- 1 Reels no dia do evento\n- 3 stories ao vivo marcando a loja"} /></label>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <label className="field"><span>Vagas</span><input name="slots" type="number" min={2} max={20} defaultValue={4} required className="input" /></label>
          <label className="field"><span>R$ por vaga</span><input name="amount" required inputMode="decimal" className="input" placeholder="250" /></label>
          <label className="field"><span>Rede</span><select name="platform" className="input">{PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</select></label>
          <label className="field"><span>Data da ação</span><input name="eventDate" type="date" className="input" /></label>
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" name="local" defaultChecked className="size-4 accent-plum" /> Ação presencial na minha cidade (aparece em “Perto de você”)</label>
        <p className="rounded-xl bg-bg p-3 text-xs text-mute">Como funciona: criadores do seu nível se candidatam; você aceita cada um pelo chat da proposta (com contrato e depósito individuais). Quem fechar entra no <b>chat do grupo</b>. Se alguém desistir, os outros seguem normalmente.</p>
        <SubmitButton className="btn btn-vivid" pending="Criando…">Abrir collab</SubmitButton>
      </ActionForm>
    </div>
  );
}
