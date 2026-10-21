import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { PageTitle } from "@/components/ui";
import { ActionForm, ChipGroup, SubmitButton } from "@/components/forms";
import { ImageInput } from "@/components/image-input";
import { createChallengeAction } from "@/app/actions";
import { PLATFORMS, PLATFORM_LABEL } from "@/lib/constants";
import { CHALLENGE_LIMITS } from "@/lib/challenges";

export const metadata = { title: "Novo desafio" };

export default async function NovoDesafio() {
  const me = await requireUser();
  if (!me.brand) redirect("/desafios");
  return (
    <div className="mx-auto flex max-w-2xl flex-col gap-4">
      <PageTitle title="🏆 Novo desafio" sub="Criadores de qualquer tamanho postam sobre a sua marca e enviam o link. Sem contrato e sem pagamento: você escolhe os destaques." />
      <ActionForm action={createChallengeAction} className="panel flex flex-col gap-4 p-5 sm:p-6">
        <label className="field"><span>Nome do desafio</span><input name="title" className="input" required maxLength={90} placeholder="Ex.: Mostre seu café da manhã com o nosso pão" /></label>
        <label className="field"><span>O que postar (regras)</span><textarea name="rules" className="input min-h-28" required placeholder={"- 1 story ou Reels com o produto\n- Marcar @suamarca e usar #DesafioSuaMarca\n- Perfil público até o fim do desafio"} /></label>
        <label className="field"><span>Sobre o desafio (opcional)</span><textarea name="description" className="input" placeholder="A ideia, o tom, o que você quer ver." /></label>
        <label className="field"><span>Prêmio para os destaques (opcional)</span><input name="prize" className="input" maxLength={160} placeholder="Ex.: kit de produtos + repost no nosso perfil" /></label>
        <div className="field"><span>Redes</span><ChipGroup name="platforms" options={PLATFORMS} labels={PLATFORM_LABEL} defaultValue={["INSTAGRAM"]} /></div>
        <label className="field sm:max-w-xs"><span>Duração (dias)</span><input name="days" type="number" min={CHALLENGE_LIMITS.minDays} max={CHALLENGE_LIMITS.maxDays} defaultValue={14} className="input" /></label>
        <ImageInput name="image" label="Imagem (opcional)" shape="wide" />
        <p className="rounded-xl bg-bg p-3 text-xs text-mute">O desafio não gera contrato nem pagamento. Se quiser contratar alguém que se destacou, é só abrir uma parceria normal com ele. Grátis: {CHALLENGE_LIMITS.openFree} desafios no ar · Pro: {CHALLENGE_LIMITS.openPro}.</p>
        <SubmitButton className="btn btn-vivid" pending="Publicando…">Publicar desafio</SubmitButton>
      </ActionForm>
      <Link href="/desafios" className="text-sm text-plum underline">← Voltar</Link>
    </div>
  );
}
