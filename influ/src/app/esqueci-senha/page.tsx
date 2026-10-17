import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { requestResetAction } from "@/app/actions";
import { HeroBackdrop } from "@/components/hero";

export const metadata = { title: "Esqueci minha senha" };

export default function EsqueciSenha() {
  return (
    <HeroBackdrop className="min-h-svh">
      <div className="mx-auto flex min-h-svh max-w-sm flex-col justify-center px-4 py-10">
        <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow">influ</Link>
        <div className="mt-6 rounded-[1.75rem] bg-white p-6 text-ink shadow-[0_30px_80px_-20px_rgb(40_0_70/.6)]">
          <h1 className="text-2xl font-extrabold">Esqueceu a senha?</h1>
          <p className="mt-1 text-sm text-mute">Sem problema. Informe seu e-mail e mandamos um link para você criar uma nova.</p>
          <ActionForm action={requestResetAction} className="mt-5 flex flex-col gap-4">
            <label className="field"><span>E-mail da conta</span><input className="input" name="email" type="email" required autoComplete="email" /></label>
            <SubmitButton className="btn btn-vivid" pending="Enviando…">Enviar link</SubmitButton>
          </ActionForm>
          <p className="mt-4 text-sm text-mute">Lembrou? <Link className="font-semibold text-plum underline" href="/login">Voltar para o login</Link></p>
        </div>
      </div>
    </HeroBackdrop>
  );
}
