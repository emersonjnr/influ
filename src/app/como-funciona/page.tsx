import Link from "next/link";
import { HeroBackdrop } from "@/components/hero";
import { waitlistOpen } from "@/lib/waitlist";
import { Tour } from "./tour";

export const metadata = { title: "Como funciona", description: "Veja, passo a passo, como criadores e marcas fecham parcerias na Influ." };

export default async function ComoFunciona({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  const pre = waitlistOpen();
  return (
    <div>
      <HeroBackdrop>
        <div className="mx-auto max-w-3xl px-4 pb-24 pt-8">
          <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow">influ</Link>
          <h1 className="mt-6 text-[2.3rem] font-extrabold leading-tight">Como a Influ funciona</h1>
          <p className="mt-2 text-white/90">Um passeio rápido pelas telas, com dados de exemplo. Em 1 minuto você sabe exatamente o que esperar.</p>
        </div>
      </HeroBackdrop>
      <div className="relative z-10 mx-auto -mt-16 flex max-w-3xl flex-col gap-5 px-4 pb-12">
        <Tour initial={tipo === "marca" ? "BRAND" : "INFLUENCER"} cta={pre ? "/lista-de-espera" : "/cadastro"} ctaLabel={pre ? "Entrar na lista de espera" : "Criar minha conta"} />
      </div>
    </div>
  );
}
