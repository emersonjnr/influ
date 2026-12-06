import Link from "next/link";
import { HeroBackdrop } from "@/components/hero";
import { WaitlistForm } from "./form";
import { Countdown } from "./countdown";
import { byCode, launchDate, waitlistOpen } from "@/lib/waitlist";
import { MIN_MAIN_NETWORK } from "@/lib/constants";

// Fora do pré-lançamento (WAITLIST_MODE desligado) nenhuma página leva para cá e os buscadores não indexam:
// a lista fica escondida, mas quem tem o link ainda consegue entrar.
export function generateMetadata() {
  return {
    title: "Lista de espera",
    description: "Garanta seu lugar na Influ antes do lançamento: sua conta é criada automaticamente no dia.",
    ...(waitlistOpen() ? {} : { robots: { index: false, follow: false } }),
  };
}
export const dynamic = "force-dynamic";

export default async function ListaDeEspera({ searchParams }: { searchParams: Promise<{ tipo?: string; ref?: string }> }) {
  const { tipo, ref } = await searchParams;
  const referrer = ref ? await byCode(ref) : null;
  const launch = launchDate();
  return (
    <div>
      <HeroBackdrop>
        <div className="mx-auto max-w-2xl px-4 pb-24 pt-8">
          <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow">influ</Link>
          <p className="mt-6 inline-block rounded-full bg-white/20 px-3 py-1 text-sm font-bold ring-1 ring-white/40">🚀 Pré-lançamento</p>
          <h1 className="mt-3 text-[2.3rem] font-extrabold leading-tight sm:text-[2.8rem]">Entre na lista de espera da Influ</h1>
          <p className="mt-2 text-white/90">Criadores e marcas fechando parceria com contrato e pagamento garantido. Faça o pré-cadastro agora e, no lançamento, <b>sua conta já estará pronta</b>.</p>
          {referrer && <p className="mt-3 inline-block rounded-full bg-white/20 px-3 py-1 text-sm font-semibold ring-1 ring-white/40" data-testid="ref-banner">🎁 Convite de {referrer.name.split(" ")[0]}</p>}
          {launch && <div className="mt-5"><p className="mb-2 text-sm font-semibold text-white/80">Lançamento em {launch.toLocaleDateString("pt-BR", { day: "2-digit", month: "long" })}</p><Countdown to={launch.toISOString()} light /></div>}
        </div>
      </HeroBackdrop>
      <div className="relative z-10 mx-auto -mt-16 flex max-w-2xl flex-col gap-5 px-4 pb-12">
        <WaitlistForm initial={tipo === "marca" ? "BRAND" : "INFLUENCER"} refCode={referrer?.refCode} minFollowers={MIN_MAIN_NETWORK} />
        <section className="grid grid-cols-1 gap-3 sm:grid-cols-3">
          {[["1️⃣", "Pré-cadastro", "Leva 2 minutos. Quanto mais completo, mais prioridade na curadoria."],
            ["2️⃣", "Confirme e indique", "Cada amigo que confirmar pelo seu link faz você subir 10 posições. Quem indicar ganha 7 dias de destaque grátis."],
            ["3️⃣", "Conta pronta no dia", "No lançamento você recebe um e-mail para criar a senha e já entra com o perfil montado."]].map(([i, t, d]) => (
            <div key={t} className="panel p-4"><p className="text-2xl">{i}</p><p className="mt-1 font-bold">{t}</p><p className="text-sm text-mute">{d}</p></div>
          ))}
        </section>
        <Link href={`/como-funciona?tipo=${tipo === "marca" ? "marca" : "criador"}`} className="panel flex items-center justify-between gap-3 p-4 hover:ring-2 hover:ring-brand" data-testid="demo-link">
          <span><b className="block">👀 Quer ver como funciona antes?</b><span className="text-sm text-mute">Um passo a passo rápido, com telas de exemplo, para criador e para marca.</span></span>
          <span className="text-2xl" aria-hidden>→</span>
        </Link>
        <p className="text-sm text-mute">Já tem conta? <Link href="/login" className="font-semibold text-plum underline">Entrar</Link></p>
      </div>
    </div>
  );
}
