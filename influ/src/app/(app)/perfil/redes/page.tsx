import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, socialAccounts } from "@/db";
import { requireUser } from "@/lib/auth";
import { PLATFORMS, PLATFORM_LABEL, TIER_INFO, compact } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { deleteSocialAction, saveSocialAction } from "@/app/actions";

export const metadata = { title: "Redes sociais" };

export default async function Redes() {
  const me = await requireUser();
  if (!me.influencer) redirect("/perfil");
  const accs = await db.select().from(socialAccounts).where(eq(socialAccounts.userId, me.id)).orderBy(asc(socialAccounts.createdAt));
  const total = accs.reduce((a, b) => a + b.followers, 0);
  const missing = PLATFORMS.filter((p) => !accs.some((a) => a.platform === p));

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-[20px] bg-ink p-5 text-white">
        <p className="text-white/70">Seguidores somando todas as redes</p>
        <p className="display text-[2.4rem] font-extrabold">{compact(total)}</p>
        <p className="text-sm text-white/70">Nível {TIER_INFO[me.influencer.tier].label}: {TIER_INFO[me.influencer.tier].influencer}. Atualize sempre que crescer — o nível sobe sozinho.</p>
      </section>

      <ul className="flex flex-col gap-3">
        {accs.map((a) => (
          <li key={a.id} className="panel p-4">
            <ActionForm action={saveSocialAction} hidden={{ platform: a.platform }} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[8rem_1fr_9rem_auto]">
              <div>
                <p className="display text-lg font-bold">{PLATFORM_LABEL[a.platform]}</p>
                <p className="text-xs text-mute">{a.verified ? "Verificado" : "Informado por você"}</p>
              </div>
              <label className="field"><span>@ da conta</span><input name="handle" className="input" defaultValue={a.handle} required /></label>
              <label className="field"><span>Seguidores</span><input name="followers" className="input" inputMode="numeric" defaultValue={a.followers} required /></label>
              <SubmitButton className="btn btn-ghost" pending="Salvando…">Salvar</SubmitButton>
              <input type="hidden" name="url" value={a.url ?? ""} />
            </ActionForm>
            <div className="mt-2 flex items-center justify-between text-sm">
              {a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" className="truncate text-plum underline">{a.url}</a>}
              <form action={deleteSocialAction}><input type="hidden" name="id" value={a.id} /><button className="text-mute underline hover:text-danger">Remover</button></form>
            </div>
          </li>
        ))}
      </ul>

      {missing.length > 0 && (
        <ActionForm action={saveSocialAction} className="panel grid grid-cols-1 items-end gap-3 p-5 sm:grid-cols-[10rem_1fr_9rem_auto]">
          <label className="field"><span>Adicionar rede</span>
            <select name="platform" className="input">{missing.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</select>
          </label>
          <label className="field"><span>@ da conta</span><input name="handle" className="input" placeholder="@seuperfil" required /></label>
          <label className="field"><span>Seguidores</span><input name="followers" className="input" inputMode="numeric" required /></label>
          <SubmitButton pending="Adicionando…">Adicionar</SubmitButton>
        </ActionForm>
      )}

      <p className="text-sm text-mute">
        Por enquanto os números são informados por você. Na próxima versão, a conexão com as contas oficiais do Instagram, TikTok e YouTube vai
        confirmar seguidores e medir o engajamento automaticamente, com selo de verificado.
      </p>
    </div>
  );
}
