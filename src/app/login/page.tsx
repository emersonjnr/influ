import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { loginAction } from "@/app/actions";
import { HeroBackdrop, HeroCards } from "@/components/hero";

export const metadata = { title: "Entrar" };

export default function Login() {
  return (
    <HeroBackdrop className="min-h-svh">
      <div className="mx-auto grid min-h-svh max-w-6xl grid-cols-1 items-center gap-10 px-4 py-10 md:grid-cols-[1fr_1.1fr]">
        {/* lado esquerdo (só em telas grandes): a mesma vitrine flutuante da home */}
        <div className="hidden md:block">
          <Link href="/" className="display text-[2.4rem] font-extrabold text-white drop-shadow">influ</Link>
          <p className="hero-title mt-4 !text-[3.6rem]">Bem-vindo<br /><span className="hero-word">de volta.</span></p>
          <div className="mt-6"><HeroCards /></div>
        </div>

        <div className="mx-auto w-full max-w-sm">
          <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow md:hidden">influ</Link>
          <div className="mt-6 rounded-[1.75rem] bg-white p-6 text-ink shadow-[0_30px_80px_-20px_rgb(40_0_70/.6)] md:mt-0">
            <h1 className="text-2xl font-extrabold">Entrar na sua conta</h1>
            <p className="mt-1 text-sm text-mute">Suas parcerias, conversas e saldo te esperando.</p>
            <ActionForm action={loginAction} className="mt-5 flex flex-col gap-4">
              <label className="field"><span>E-mail</span><input className="input" name="email" type="email" required autoComplete="email" /></label>
              <label className="field">
                <span className="flex items-center justify-between">Senha <Link href="/esqueci-senha" className="text-xs font-semibold text-plum hover:underline">Esqueci minha senha</Link></span>
                <input className="input" name="password" type="password" required autoComplete="current-password" />
              </label>
              <SubmitButton className="btn btn-vivid" pending="Entrando…">Entrar</SubmitButton>
            </ActionForm>
            <p className="mt-4 text-sm text-mute">Ainda não tem conta? <Link className="font-semibold text-plum underline" href="/cadastro">Criar conta</Link></p>
          </div>
          {/* contas de demonstração: só aparecem com DEMO_MODE=1 (nunca no site de verdade) */}
          {process.env.DEMO_MODE === "1" && <div className="mt-4 rounded-2xl bg-white/15 p-4 text-sm text-white ring-1 ring-white/35 backdrop-blur">
            <p className="font-bold">Contas de demonstração (senha influ123)</p>
            <p className="mt-1">influencer@influ.app — Lari, nível Bronze</p>
            <p>marca@influ.app — Padaria do Seu Zé, nível Bronze</p>
            <p>studiovittapilates@demo.influ.app — Studio Vitta, marca com plano Pro</p>
            <p>semente@influ.app — Bia, criadora 🌱 Semente (menos de 3.000)</p>
            <p>agencia@influ.app — Vibe Talentos (agência)</p>
          </div>}
        </div>
      </div>
    </HeroBackdrop>
  );
}
