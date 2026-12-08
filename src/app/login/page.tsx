import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { demoLoginAction, loginAction } from "@/app/actions";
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
          {/* demonstração: entra com 1 clique numa conta de exemplo (só com DEMO_MODE=1, nunca no site de verdade) */}
          {process.env.DEMO_MODE === "1" && <div className="mt-4 rounded-2xl bg-white/15 p-4 text-sm text-white ring-1 ring-white/35 backdrop-blur" data-testid="demo-box">
            <p className="font-bold">Quer só conhecer? Entre numa conta de demonstração</p>
            <p className="mt-0.5 text-white/85">Dados fictícios e pagamentos no ambiente de testes.</p>
            <div className="mt-3 grid grid-cols-3 gap-2">
              {([["marca", "🏪", "Marca"], ["criador", "🎥", "Criador"], ["agencia", "🤝", "Agência"]] as const).map(([papel, emoji, label]) => (
                <form key={papel} action={demoLoginAction}>
                  <input type="hidden" name="papel" value={papel} />
                  <button className="w-full rounded-xl bg-white px-2 py-2.5 text-center text-sm font-bold text-ink shadow hover:bg-white/90">{emoji}<br />{label}</button>
                </form>
              ))}
            </div>
          </div>}
          {process.env.DEMO_MODE !== "1" && process.env.DEMO_URL && (
            <a href={process.env.DEMO_URL} className="mt-4 block rounded-2xl bg-white/15 p-4 text-sm text-white ring-1 ring-white/35 backdrop-blur hover:bg-white/25">
              <b>Quer só conhecer?</b> Veja a demonstração com dados fictícios →
            </a>
          )}
        </div>
      </div>
    </HeroBackdrop>
  );
}
