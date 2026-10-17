import Link from "next/link";
import { SignupForm } from "./signup-form";
import { HeroBackdrop } from "@/components/hero";

export const metadata = { title: "Criar conta" };

export default async function Cadastro({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return (
    <div>
      {/* faixa colorida no topo, com o mesmo fundo da home */}
      <HeroBackdrop>
        <div className="mx-auto max-w-2xl px-4 pb-24 pt-8">
          <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow">influ</Link>
          <h1 className="mt-6 text-[2.4rem] font-extrabold leading-tight">Criar conta</h1>
          <p className="mt-1 text-white/90">Leva dois minutos. Seu nível é calculado automaticamente.</p>
        </div>
      </HeroBackdrop>
      <div className="relative z-10 mx-auto -mt-16 max-w-2xl px-4 pb-10">
        <SignupForm initial={tipo === "INFLUENCER" ? "INFLUENCER" : "BRAND"} />
        <p className="mt-4 text-sm text-mute">Já tem conta? <Link href="/login" className="font-semibold text-plum underline">Entrar</Link></p>
      </div>
    </div>
  );
}
