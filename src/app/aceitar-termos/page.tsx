// Quando os Termos/Privacidade mudam de versão (ou a conta é de antes deles existirem),
// a pessoa passa por aqui uma vez antes de voltar ao app.
import Link from "next/link";
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { TERMS_VERSION, TERMS_DATE } from "@/lib/legal";
import { ActionForm, SubmitButton } from "@/components/forms";
import { acceptTermsAction, logoutAction } from "@/app/actions";
import { HeroBackdrop } from "@/components/hero";

export const metadata = { title: "Termos atualizados" };

export default async function AcceptTerms() {
  const me = await requireUser();
  if (me.termsVersion === TERMS_VERSION) redirect(me.role === "AGENCY" ? "/agencia" : "/painel");
  const first = !me.termsVersion;
  return (
    <HeroBackdrop className="min-h-svh">
      <div className="mx-auto flex min-h-svh max-w-lg flex-col justify-center px-4 py-10">
        <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow">influ</Link>
        <div className="mt-6 rounded-[1.75rem] bg-white p-6 text-ink shadow-[0_30px_80px_-20px_rgb(40_0_70/.6)]">
          <h1 className="text-2xl font-extrabold">{first ? "Antes de continuar" : "Atualizamos nossos Termos"}</h1>
          <p className="mt-2 text-ink-soft">
            {first ? "A Influ agora tem Termos de Uso e Política de Privacidade oficiais." : `Publicamos uma nova versão em ${TERMS_DATE}.`}{" "}
            Em resumo: a parceria é entre você e a outra parte, a Influ guarda o pagamento até a entrega ser aprovada, negociar por fora não é permitido,
            e você pode baixar seus dados ou excluir sua conta quando quiser.
          </p>
          <ul className="mt-4 flex flex-col gap-2">
            <li><Link href="/termos" target="_blank" className="flex items-center justify-between rounded-xl bg-bg px-4 py-3 font-semibold hover:bg-brand-soft">Ler os Termos de Uso <span aria-hidden>↗</span></Link></li>
            <li><Link href="/privacidade" target="_blank" className="flex items-center justify-between rounded-xl bg-bg px-4 py-3 font-semibold hover:bg-brand-soft">Ler a Política de Privacidade <span aria-hidden>↗</span></Link></li>
          </ul>
          <ActionForm action={acceptTermsAction} className="mt-5 flex flex-col gap-4">
            <label className="flex items-start gap-3 text-sm text-ink-soft">
              <input type="checkbox" name="terms" required className="mt-0.5 size-5 shrink-0 accent-[var(--color-brand)]" />
              <span>Li e aceito os Termos de Uso e a Política de Privacidade (e tenho 18 anos ou mais, ou a autorização do meu responsável legal).</span>
            </label>
            <SubmitButton className="btn btn-vivid" pending="Salvando…">Aceitar e continuar</SubmitButton>
          </ActionForm>
          <form action={logoutAction} className="mt-3 text-center"><button className="text-sm text-mute underline">Agora não, sair</button></form>
        </div>
      </div>
    </HeroBackdrop>
  );
}
