import Link from "next/link";
import { SignupForm } from "./signup-form";

export const metadata = { title: "Criar conta" };

export default async function Cadastro({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <Link href="/" className="display text-3xl font-extrabold">influ</Link>
      <h1 className="mt-6 text-[2rem] font-bold">Criar conta</h1>
      <p className="mb-5 mt-1 text-mute">Leva dois minutos. Seu nível é calculado automaticamente.</p>
      <SignupForm initial={tipo === "INFLUENCER" ? "INFLUENCER" : "BRAND"} />
      <p className="mt-4 text-sm text-mute">Já tem conta? <Link href="/login" className="font-semibold text-plum underline">Entrar</Link></p>
    </div>
  );
}
