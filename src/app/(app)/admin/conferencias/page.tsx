// Conferência dos prints de redes sem conexão oficial (Kwai, Snapchat, X, LinkedIn...)
import Link from "next/link";
import { and, desc, eq, gt } from "drizzle-orm";
import { db, influencerProfiles, socialAccounts, users } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageTitle } from "@/components/ui";
import { ActionForm, SubmitButton } from "@/components/forms";
import { PlatformIcon } from "@/components/cards";
import { discardAudiencePrintAction, reviewProofAction } from "@/app/actions";
import { PLATFORM_LABEL, audience, dateBR } from "@/lib/constants";

export const metadata = { title: "Conferência de redes" };
export const dynamic = "force-dynamic";

export default async function Conferencias() {
  await requireUser("ADMIN");
  const rows = await db.select({ a: socialAccounts, name: users.name, email: users.email }).from(socialAccounts).innerJoin(users, eq(users.id, socialAccounts.userId))
    .where(eq(socialAccounts.proofStatus, "PENDENTE")).orderBy(desc(socialAccounts.createdAt)).limit(100);
  const prints = await db.select({ p: influencerProfiles, name: users.name }).from(influencerProfiles).innerJoin(users, eq(users.id, influencerProfiles.userId))
    .where(and(eq(influencerProfiles.audienceSource, "PRINT"), gt(influencerProfiles.audienceUpdatedAt, new Date(Date.now() - 30 * 86400_000))))
    .orderBy(desc(influencerProfiles.audienceUpdatedAt)).limit(50);
  return (
    <div className="flex flex-col gap-4">
      <PageTitle title="Conferência de redes" sub="Prints enviados pelos criadores para redes sem conexão oficial. Confira se o @ bate e se o número é o informado (ou corrija). Aprovado = selo “✓ conferido” e o número passa a valer para a regra da rede principal." />
      {!rows.length && <p className="panel p-6 text-mute">Nada para conferir agora. ✨</p>}
      <ul className="flex flex-col gap-4">
        {rows.map(({ a, name, email }) => (
          <li key={a.id} className="panel grid grid-cols-1 gap-4 p-4 md:grid-cols-[16rem_1fr]" data-testid="proof-row">
            <a href={a.proofUrl ?? "#"} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl bg-bg ring-1 ring-line"><img src={a.proofUrl ?? ""} alt={`Print do ${PLATFORM_LABEL[a.platform]} de ${name}`} className="max-h-80 w-full object-contain" /></a>
            <div className="flex min-w-0 flex-col gap-2">
              <p className="flex items-center gap-2 font-bold"><PlatformIcon p={a.platform} size={22} />{PLATFORM_LABEL[a.platform]} · {a.handle}</p>
              <p className="text-sm text-ink-soft"><Link href={`/admin/usuarios/${a.userId}`} className="underline">{name}</Link> · {email}</p>
              <p className="text-sm">Informado: <b>{audience(a.platform, a.followers)}</b>{a.url && <> · <a href={a.url} target="_blank" rel="noopener noreferrer nofollow" className="text-plum underline">abrir perfil</a></>} · desde {dateBR(a.createdAt)}</p>
              <ActionForm action={reviewProofAction} hidden={{ id: a.id }} className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                <label className="field"><span>Número conferido (opcional)</span><input name="followers" className="input" inputMode="numeric" placeholder={String(a.followers)} /></label>
                <label className="field"><span>Observação (vai para o criador se recusar)</span><input name="note" className="input" placeholder="Ex.: o @ do print é outro" /></label>
                <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
                  <label className="flex items-center gap-1.5 text-sm"><input type="radio" name="decision" value="approve" defaultChecked /> Aprovar</label>
                  <label className="flex items-center gap-1.5 text-sm"><input type="radio" name="decision" value="reject" /> Recusar</label>
                  <SubmitButton className="btn btn-sm" pending="…">Confirmar</SubmitButton>
                </div>
              </ActionForm>
            </div>
          </li>
        ))}
      </ul>

      <h2 className="display mt-4 text-xl font-bold">Públicos lidos de print (últimos 30 dias)</h2>
      <p className="-mt-2 text-sm text-mute">A IA leu os prints da tela de Público do Instagram e já preencheu o perfil (aparece como “📷 lido de prints”). Se o print parecer editado ou de outra conta, descarte.</p>
      {!prints.length && <p className="panel p-6 text-mute">Nenhum público lido de print ainda.</p>}
      <ul className="flex flex-col gap-4">
        {prints.map(({ p, name }) => (
          <li key={p.id} className="panel flex flex-col gap-3 p-4" data-testid="audience-print-row">
            <p className="font-bold"><Link href={`/influenciadores/${p.userId}`} className="underline">{name}</Link> · {p.handle} · {p.audienceUpdatedAt ? dateBR(p.audienceUpdatedAt) : ""}</p>
            <p className="text-sm">Mulheres: <b>{p.audienceFemalePct ?? "—"}%</b> · Cidade: <b>{p.audienceTopCity ?? "—"}</b> · Idades: <b>{Object.entries(p.audienceAges).map(([k, v]) => `${k}: ${v}%`).join(" · ") || "—"}</b></p>
            <div className="flex flex-wrap gap-2">
              {p.audienceProofUrls.map((u) => (
                <a key={u} href={u} target="_blank" rel="noopener noreferrer" className="block overflow-hidden rounded-xl bg-bg ring-1 ring-line"><img src={u} alt={`Print do público de ${name}`} className="h-48 w-auto object-contain" /></a>
              ))}
            </div>
            <ActionForm action={discardAudiencePrintAction} hidden={{ id: p.id }} className="flex flex-wrap items-end gap-2">
              <label className="field min-w-64 flex-1"><span>Motivo (vai para o criador)</span><input name="note" className="input" placeholder="Ex.: o print é de outra conta" /></label>
              <SubmitButton className="btn btn-ghost btn-sm" pending="…">Descartar público</SubmitButton>
            </ActionForm>
          </li>
        ))}
      </ul>
    </div>
  );
}
