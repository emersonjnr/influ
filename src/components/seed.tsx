// 🌱 Componentes do nível Semente, dos desafios abertos e dos afiliados
import Link from "next/link";
import { AvatarCover, PlatformIcon } from "./cards";
import { MIN_MAIN_NETWORK, MAIN_NETWORKS_TEXT, PLATFORM_LABEL, audienceWord, compact, dateBR } from "@/lib/constants";

export function SeedBadge({ className = "" }: { className?: string }) {
  return <span className={`inline-flex items-center gap-1 rounded-full bg-jade-soft px-2 py-0.5 text-xs font-bold text-jade ${className}`} title={`Ainda não tem ${MIN_MAIN_NETWORK.toLocaleString("pt-BR")} numa rede principal`}>🌱 Semente</span>;
}

/** Cartão do painel: quanto falta para sair do Semente, e o que dá para fazer enquanto isso */
export function SeedProgress({ p }: { p: { platform: string | null; have: number; need: number; pct: number } }) {
  return (
    <section className="overflow-hidden rounded-[22px] border-2 border-jade/30 bg-white" data-testid="seed-progress">
      <div className="bg-gradient-to-r from-jade-soft to-brand-soft p-5">
        <p className="text-sm font-bold text-jade">🌱 Você está no nível Semente</p>
        <h2 className="display mt-1 text-2xl font-extrabold">
          {p.platform ? <>Faltam <span className="text-brand-deep">{compact(p.need)}</span> {audienceWord(p.platform)} no {PLATFORM_LABEL[p.platform]}</> : <>Cadastre sua rede principal</>}
        </h2>
        <p className="mt-1 text-sm text-ink-soft">As parcerias pagas abrem quando você tiver <b>{MIN_MAIN_NETWORK.toLocaleString("pt-BR")}</b> em pelo menos uma rede principal ({MAIN_NETWORKS_TEXT}). A promoção é automática.</p>
        <div className="mt-3 h-3 overflow-hidden rounded-full bg-white/80" role="progressbar" aria-valuenow={p.pct} aria-valuemin={0} aria-valuemax={100} aria-label="Progresso até sair do Semente">
          <div className="h-full rounded-full bg-gradient-to-r from-jade to-brand" style={{ width: `${Math.max(3, p.pct)}%` }} />
        </div>
        <p className="mt-1 text-xs text-mute">{p.platform ? `${compact(p.have)} de ${compact(MIN_MAIN_NETWORK)} · ${p.pct}%` : "Nenhuma rede principal cadastrada ainda"}</p>
      </div>
      <div className="grid grid-cols-1 gap-2 p-4 sm:grid-cols-3">
        <Link href="/desafios" className="rounded-2xl bg-bg p-3 hover:ring-2 hover:ring-brand"><b className="block">🏆 Desafios das marcas</b><span className="text-sm text-mute">Poste, seja notado e ganhe prêmios.</span></Link>
        <Link href="/afiliados" className="rounded-2xl bg-bg p-3 hover:ring-2 hover:ring-brand"><b className="block">🔗 Cupom de afiliado</b><span className="text-sm text-mute">Divulgue e ganhe a cada venda.</span></Link>
        <Link href="/perfil/redes" className="rounded-2xl bg-bg p-3 hover:ring-2 hover:ring-brand"><b className="block">📈 Atualizar minhas redes</b><span className="text-sm text-mute">Conecte a conta oficial para subir sozinho.</span></Link>
      </div>
    </section>
  );
}

export type ChallengeCardData = { id: string; title: string; prize: string | null; endsAt: Date; imageUrl: string | null; platforms: string[]; company: string; brandAvatar: string | null; entries: number };
export function ChallengeCard({ c }: { c: ChallengeCardData }) {
  const days = Math.max(0, Math.ceil((c.endsAt.getTime() - Date.now()) / 86400_000));
  return (
    <Link href={`/desafios/${c.id}`} className="flex h-full flex-col overflow-hidden rounded-2xl border border-line bg-white shadow-[0_2px_10px_rgba(16,39,43,.05)] hover:ring-2 hover:ring-brand" data-testid="challenge-card">
      <span className="relative block">
        {c.imageUrl ? <img src={c.imageUrl} alt="" className="aspect-[4/3] w-full object-cover" loading="lazy" />
          : <span className="block [&>div]:aspect-[4/3]"><AvatarCover name={c.company} src={c.brandAvatar} size={64} /></span>}
        <span className="absolute left-2 top-2 rounded-full bg-white/95 px-2 py-0.5 text-xs font-extrabold text-violet shadow">🏆 Desafio</span>
      </span>
      <span className="flex flex-1 flex-col p-3">
        <span className="text-xs font-semibold text-mute">{c.company}</span>
        <span className="line-clamp-2 font-bold leading-snug">{c.title}</span>
        {c.prize && <span className="mt-1 line-clamp-1 text-sm font-semibold text-jade">🎁 {c.prize}</span>}
        <span className="mt-auto flex items-center justify-between gap-2 pt-2 text-xs text-mute">
          <span className="flex gap-1">{c.platforms.slice(0, 3).map((p) => <PlatformIcon key={p} p={p} size={16} />)}</span>
          <span>{c.entries} participando · {days ? `${days} dia(s)` : "último dia"}</span>
        </span>
      </span>
    </Link>
  );
}

export type ProgramCardData = { id: string; company: string; avatarUrl: string | null; segment: string; benefit: string; pct: number; affiliates: number; brandId: string };
export function ProgramCard({ p, children }: { p: ProgramCardData; children?: React.ReactNode }) {
  return (
    <article className="flex h-full flex-col gap-2 rounded-2xl border border-line bg-white p-4" data-testid="program-card">
      <div className="flex items-center gap-3">
        <span className="w-14 shrink-0 overflow-hidden rounded-xl"><AvatarCover name={p.company} seed={p.brandId} src={p.avatarUrl} size={34} /></span>
        <span className="min-w-0"><Link href={`/marcas/${p.brandId}`} className="block truncate font-bold hover:text-brand-deep">{p.company}</Link><span className="text-xs capitalize text-mute">{p.segment}</span></span>
      </div>
      <p className="text-sm"><b className="text-jade">Você ganha {p.pct}%</b> de cada venda · cliente ganha <b>{p.benefit}</b></p>
      <p className="text-xs text-mute">{p.affiliates} criador(es) divulgando</p>
      {children}
    </article>
  );
}

export const endsText = (d: Date) => (d > new Date() ? `até ${dateBR(d)}` : "encerrado");
