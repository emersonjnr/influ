import Link from "next/link";
import { redirect } from "next/navigation";
import { waitlistOpen } from "@/lib/waitlist";
import { SignupForm } from "./signup-form";
import { HeroBackdrop } from "@/components/hero";
import { findReferrer, REFERRAL_WELCOME } from "@/lib/referral";

export const metadata = { title: "Criar conta" };

export default async function Cadastro({ searchParams }: { searchParams: Promise<{ tipo?: string; ref?: string }> }) {
  const { tipo, ref } = await searchParams;
  // pré-lançamento: cadastro direto fechado, todo mundo vai para a lista de espera
  if (waitlistOpen()) redirect(`/lista-de-espera?tipo=${tipo === "BRAND" ? "marca" : "criador"}`);
  const referrer = ref ? await findReferrer(ref) : null;
  return (
    <div>
      {/* faixa colorida no topo, com o mesmo fundo da home */}
      <HeroBackdrop>
        <div className="mx-auto max-w-2xl px-4 pb-24 pt-8">
          <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow">influ</Link>
          <h1 className="mt-6 text-[2.4rem] font-extrabold leading-tight">Criar conta</h1>
          <p className="mt-1 text-white/90">Leva dois minutos. Seu nível é calculado automaticamente.</p>
          {referrer && <p className="mt-3 inline-block rounded-full bg-white/20 px-3 py-1 text-sm font-semibold ring-1 ring-white/40">🎁 Indicado por {referrer.name.split(" ")[0]}: você ganha +{REFERRAL_WELCOME} candidaturas extras</p>}
        </div>
      </HeroBackdrop>
      <div className="relative z-10 mx-auto -mt-16 max-w-2xl px-4 pb-10">
        <SignupForm initial={tipo === "INFLUENCER" ? "INFLUENCER" : tipo === "AGENCY" ? "AGENCY" : "BRAND"} referral={referrer ? ref!.toUpperCase() : undefined} />
        <p className="mt-4 text-sm text-mute">Já tem conta? <Link href="/login" className="font-semibold text-plum underline">Entrar</Link></p>
      </div>
    </div>
  );
}
