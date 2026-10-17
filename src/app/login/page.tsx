import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { loginAction } from "@/app/actions";

export const metadata = { title: "Entrar" };

export default function Login() {
  return (
    <div className="grid grid-cols-1 min-h-dvh place-items-center px-4 py-10">
      <div className="w-full max-w-sm">
        <Link href="/" className="display text-3xl font-extrabold">influ</Link>
        <h1 className="mt-6 text-2xl font-bold">Entrar na sua conta</h1>
        <ActionForm action={loginAction} className="panel mt-5 flex flex-col gap-4 p-5">
          <label className="field"><span>E-mail</span><input className="input" name="email" type="email" required autoComplete="email" /></label>
          <label className="field"><span>Senha</span><input className="input" name="password" type="password" required autoComplete="current-password" /></label>
          <SubmitButton pending="Entrando…">Entrar</SubmitButton>
        </ActionForm>
        <p className="mt-4 text-sm text-mute">Ainda não tem conta? <Link className="font-semibold text-plum underline" href="/cadastro">Criar conta</Link></p>
        <div className="mt-6 rounded-2xl bg-plum-soft p-4 text-sm text-ink-soft">
          <p className="font-semibold text-ink">Contas de demonstração (senha influ123)</p>
          <p className="mt-1">influencer@influ.app — Lari, nível Bronze</p>
          <p>marca@influ.app — Padaria do Seu Zé, nível Bronze</p>
          <p>admin@influ.app — painel da plataforma</p>
        </div>
      </div>
    </div>
  );
}
