import Link from "next/link";
import { notFound } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { getChallenge } from "@/lib/challenges";
import { ActionForm, SubmitButton } from "@/components/forms";
import { Avatar } from "@/components/ui";
import { PlatformIcon } from "@/components/cards";
import { SeedBadge, endsText } from "@/components/seed";
import { closeChallengeAction, enterChallengeAction, reviewEntryAction } from "@/app/actions";
import { PLATFORM_LABEL, compact, dateBR } from "@/lib/constants";

export const metadata = { title: "Desafio" };

export default async function Desafio({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ novo?: string }> }) {
  const [{ id }, sp] = await Promise.all([params, searchParams]);
  const me = await requireUser();
  const ch = await getChallenge(id);
  if (!ch) notFound();
  const { c } = ch;
  const owner = c.brandId === me.id || me.role === "ADMIN";
  const mine = ch.entries.find((e) => e.e.userId === me.id);
  const visible = owner ? ch.entries : ch.entries.filter((e) => e.e.status === "DESTAQUE" || e.e.userId === me.id);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-5">
      {sp.novo && <p role="status" className="rounded-xl bg-jade-soft p-3 text-sm text-jade">✓ Desafio publicado! Ele já aparece no Início dos criadores.</p>}
      <section className="panel overflow-hidden">
        {c.imageUrl && <img src={c.imageUrl} alt="" className="aspect-[3/1] w-full object-cover" />}
        <div className="flex flex-col gap-3 p-5 sm:p-6">
          <Link href={`/marcas/${c.brandId}`} className="flex items-center gap-2 text-sm font-semibold text-ink-soft"><Avatar name={ch.company} size={28} src={ch.brandAvatar} />{ch.company}</Link>
          <h1 className="text-[1.8rem] font-extrabold leading-tight">🏆 {c.title}</h1>
          <p className="text-sm text-mute">{ch.live ? endsText(c.endsAt) : "Encerrado"} · {ch.entries.length} participação(ões) · <span className="inline-flex gap-1 align-middle">{c.platforms.map((p) => <PlatformIcon key={p} p={p} size={16} />)}</span> {c.platforms.map((p) => PLATFORM_LABEL[p]).join(", ")}</p>
          {c.prize && <p className="rounded-xl bg-jade-soft p-3 text-sm text-jade"><b>🎁 Prêmio para os destaques:</b> {c.prize}</p>}
          <div><p className="text-sm font-bold">O que postar</p><p className="whitespace-pre-line text-ink-soft">{c.rules}</p></div>
          {c.description && <p className="whitespace-pre-line text-sm text-ink-soft">{c.description}</p>}
          <p className="text-xs text-mute">Desafio aberto: sem contrato e sem pagamento. Participar não garante prêmio.</p>
        </div>
      </section>

      {me.influencer && ch.live && !mine && (
        <ActionForm action={enterChallengeAction} hidden={{ id }} className="panel flex flex-col gap-3 p-5" >
          <h2 className="display text-lg font-bold">Participar</h2>
          <p className="text-sm text-mute">Publique seguindo as regras e cole o link aqui.</p>
          <label className="field"><span>Link da publicação</span><input name="url" className="input" required placeholder="https://www.instagram.com/p/…" /></label>
          <label className="field"><span>Recado para a marca (opcional)</span><input name="note" className="input" maxLength={300} /></label>
          <SubmitButton className="btn btn-vivid" pending="Enviando…">Enviar participação</SubmitButton>
        </ActionForm>
      )}
      {mine && <p className="rounded-xl bg-bg p-3 text-sm" data-testid="my-entry">Você participou em {dateBR(mine.e.createdAt)}: <a href={mine.e.url} target="_blank" rel="noopener noreferrer nofollow" className="text-plum underline">ver post</a>{mine.e.status === "DESTAQUE" && <b className="text-ouro"> · 🏆 você é destaque!</b>}</p>}

      <section className="panel p-5" data-testid="entries">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h2 className="display text-lg font-bold">{owner ? "Participações" : "Destaques"}</h2>
          {owner && ch.live && <ActionForm action={closeChallengeAction} hidden={{ id }}><SubmitButton className="btn btn-ghost btn-sm" pending="…">Encerrar desafio</SubmitButton></ActionForm>}
        </div>
        {!visible.length && <p className="mt-2 text-sm text-mute">{owner ? "Ainda ninguém participou." : "Os destaques aparecem aqui quando a marca escolher."}</p>}
        <ul className="mt-3 flex flex-col gap-2">
          {visible.map((r) => (
            <li key={r.e.id} className="flex flex-wrap items-center gap-3 rounded-xl bg-bg p-3" data-testid="entry">
              <Avatar name={r.name} size={36} src={r.avatarUrl} />
              <span className="min-w-0 flex-1">
                <Link href={`/influenciadores/${r.e.userId}`} className="block truncate font-semibold hover:text-brand-deep">{r.name} {r.seed && <SeedBadge />}</Link>
                <span className="block truncate text-xs text-mute">{r.handle} · {compact(r.followers ?? 0)} de público · <a href={r.e.url} target="_blank" rel="noopener noreferrer nofollow" className="text-plum underline">ver post</a>{r.e.note && ` · “${r.e.note}”`}</span>
              </span>
              {r.e.status === "DESTAQUE" && <span className="rounded-full bg-ouro-soft px-2 py-0.5 text-xs font-bold text-ouro">🏆 Destaque</span>}
              {owner && (
                <span className="flex gap-1">
                  {r.e.status !== "DESTAQUE" && <ActionForm action={reviewEntryAction} hidden={{ id, entryId: r.e.id, status: "DESTAQUE" }}><SubmitButton className="btn btn-sm" pending="…">Destacar</SubmitButton></ActionForm>}
                  {r.e.status === "ENVIADO" && <ActionForm action={reviewEntryAction} hidden={{ id, entryId: r.e.id, status: "RECUSADO" }}><SubmitButton className="btn btn-ghost btn-sm" pending="…">Não selecionar</SubmitButton></ActionForm>}
                </span>
              )}
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
