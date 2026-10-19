import Link from "next/link";
import { ActionForm, SubmitButton } from "@/components/forms";
import { resetPasswordAction } from "@/app/actions";
import { HeroBackdrop } from "@/components/hero";
import { findValidReset } from "@/lib/password-reset";

export const metadata = { title: "Nova senha", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function RedefinirSenha({ searchParams }: { searchParams: Promise<{ token?: string; "boas-vindas"?: string }> }) {
  const { token = "", "boas-vindas": welcome } = await searchParams;
  const valid = await findValidReset(token);
  return (
    <HeroBackdrop className="min-h-svh">
      <div className="mx-auto flex min-h-svh max-w-sm flex-col justify-center px-4 py-10">
        <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow">influ</Link>
        <div className="mt-6 rounded-[1.75rem] bg-white p-6 text-ink shadow-[0_30px_80px_-20px_rgb(40_0_70/.6)]">
          {valid ? (
            <>
              <h1 className="text-2xl font-extrabold">{welcome ? "Bem-vindo(a) à Influ! 🎉" : "Crie sua nova senha"}</h1>
              <p className="mt-1 text-sm text-mute">{welcome ? "Sua conta foi criada com o que você preencheu na lista de espera. Crie uma senha (mínimo 8 caracteres) e você já entra." : "Use pelo menos 8 caracteres. Depois disso você já entra direto."}</p>
              <ActionForm action={resetPasswordAction} hidden={{ token }} className="mt-5 flex flex-col gap-4">
                <label className="field"><span>Nova senha</span><input className="input" name="password" type="password" minLength={8} required autoComplete="new-password" /></label>
                <label className="field"><span>Repita a nova senha</span><input className="input" name="confirm" type="password" minLength={8} required autoComplete="new-password" /></label>
                <SubmitButton className="btn btn-vivid" pending="Salvando…">Salvar e entrar</SubmitButton>
              </ActionForm>
            </>
          ) : (
            <>
              <h1 className="text-2xl font-extrabold">Link expirado</h1>
              <p className="mt-2 text-sm text-mute">Este link já foi usado ou passou de 1 hora. Por segurança, peça um novo.</p>
              <Link href="/esqueci-senha" className="btn btn-vivid mt-5 w-full">Pedir novo link</Link>
            </>
          )}
        </div>
      </div>
    </HeroBackdrop>
  );
}
