import Link from "next/link";
import { HeroBackdrop } from "@/components/hero";
import { confirm, launchDate, standing, REF_BOOST_DAYS, REF_JUMP } from "@/lib/waitlist";
import { appUrl } from "@/lib/email";
import { MIN_MAIN_TEXT } from "@/lib/constants";
import { Countdown, CopyLink } from "../countdown";

export const metadata = { title: "Seu lugar na lista", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function Confirmar({ searchParams }: { searchParams: Promise<{ t?: string }> }) {
  const { t } = await searchParams;
  const e = await confirm(t ?? "");
  const launch = launchDate();
  if (!e) return (
    <div className="mx-auto flex max-w-lg flex-col gap-3 px-4 py-16">
      <h1 className="display text-2xl font-extrabold">Link inválido</h1>
      <p className="text-ink-soft">Este link de confirmação não existe ou já foi substituído por um mais novo. Procure o e-mail mais recente da Influ ou faça o pré-cadastro de novo.</p>
      <Link href="/lista-de-espera" className="btn self-start">Ir para a lista de espera</Link>
    </div>
  );
  const s = await standing(e);
  const link = `${appUrl()}/lista-de-espera?ref=${e.refCode}${e.kind === "BRAND" ? "&tipo=marca" : ""}`;
  return (
    <div>
      <HeroBackdrop>
        <div className="mx-auto max-w-2xl px-4 pb-24 pt-8">
          <Link href="/" className="display text-[2.2rem] font-extrabold text-white drop-shadow">influ</Link>
          <h1 className="mt-6 text-[2.2rem] font-extrabold leading-tight">Você está na lista, {e.name.split(" ")[0]}! 🎉</h1>
          <p className="mt-2 text-white/90">E-mail confirmado. No lançamento, sua conta é criada com o que você preencheu e você recebe um link para criar a senha.</p>
        </div>
      </HeroBackdrop>
      <div className="relative z-10 mx-auto -mt-16 flex max-w-2xl flex-col gap-5 px-4 pb-12">
        <section className="panel flex flex-col gap-4 p-6" data-testid="standing">
          {s.below ? (
            <div className="rounded-xl bg-alert-soft p-4 text-sm text-ink-soft" data-testid="below-min">
              Você entra no lançamento como <b>🌱 Semente</b>: participa da comunidade, dos desafios das marcas e dos cupons de afiliado.
              As parcerias pagas abrem quando você tiver <b>{MIN_MAIN_TEXT()}</b>, e a promoção é automática.
            </div>
          ) : (
            <div className="flex flex-wrap items-end gap-x-6 gap-y-2">
              <div><p className="text-sm font-semibold text-mute">Sua posição entre {e.kind === "BRAND" ? "as marcas" : "os criadores"}</p><p className="display text-5xl font-extrabold text-brand-deep" data-testid="position">#{s.position}</p></div>
              <p className="pb-1 text-sm text-mute">de {s.total} na fila · {s.refs} indicação(ões) confirmada(s)</p>
            </div>
          )}
          {launch && <div><p className="mb-2 text-sm font-semibold text-mute">Faltam para o lançamento</p><Countdown to={launch.toISOString()} /></div>}
        </section>

        <section className="panel flex flex-col gap-3 p-6">
          <h2 className="display text-xl font-bold">Indique e suba na fila 🚀</h2>
          <p className="text-sm text-ink-soft">Cada {e.kind === "BRAND" ? "marca ou criador" : "criador ou marca"} que entrar pelo seu link e confirmar o e-mail faz você subir <b>{REF_JUMP} posições</b>.
            E se alguém indicado por você virar conta no lançamento, você ganha <b>{REF_BOOST_DAYS} dias de destaque grátis</b>: seu perfil aparece primeiro nas buscas.</p>
          <CopyLink url={link} />
          <p className="text-xs text-mute">Seu código: <b>{e.refCode}</b></p>
        </section>

        <Link href={`/como-funciona?tipo=${e.kind === "BRAND" ? "marca" : "criador"}`} className="panel flex items-center justify-between gap-3 p-4 hover:ring-2 hover:ring-brand">
          <span><b className="block">👀 Veja como vai funcionar</b><span className="text-sm text-mute">Passo a passo com telas de exemplo, para você chegar no lançamento sabendo o que esperar.</span></span>
          <span className="text-2xl" aria-hidden>→</span>
        </Link>
      </div>
    </div>
  );
}
