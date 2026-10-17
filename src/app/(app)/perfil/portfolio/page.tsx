import { desc, eq } from "drizzle-orm";
import { db, portfolioItems } from "@/db";
import { requireUser } from "@/lib/auth";
import { PLATFORMS, PLATFORM_LABEL } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ImageInput } from "@/components/image-input";
import { addPortfolioAction, deletePortfolioAction } from "@/app/actions";

export const metadata = { title: "Portfólio" };

export default async function PortfolioTab() {
  const me = await requireUser();
  const inf = !!me.influencer;
  const items = await db.select().from(portfolioItems).where(eq(portfolioItems.userId, me.id)).orderBy(desc(portfolioItems.createdAt));
  return (
    <div className="flex flex-col gap-5">
      <p className="text-mute">{inf ? "Trabalhos que você já fez com marcas, com link e resultado. É a prova do que você entrega." : "Campanhas de sucesso que sua marca já fez com influenciadores."}</p>
      {items.length > 0 && (
        <ul className="grid grid-cols-1 gap-2 sm:grid-cols-2">
          {items.map((it) => (
            <li key={it.id} className="panel flex items-center gap-3 p-3">
              {it.imageUrl ? <img src={it.imageUrl} alt="" className="size-14 rounded-xl object-cover" /> : <span className="size-14 shrink-0 rounded-xl bg-plum-soft" />}
              <div className="min-w-0 flex-1"><p className="truncate font-semibold">{it.title}</p><p className="truncate text-sm text-mute">{it.results ?? it.partner}</p></div>
              <form action={deletePortfolioAction}><input type="hidden" name="id" value={it.id} /><button className="text-sm text-mute underline hover:text-danger">Remover</button></form>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={addPortfolioAction} className="panel grid grid-cols-1 gap-3 p-5 sm:grid-cols-[auto_1fr]">
        <ImageInput name="image" label="Imagem" />
        <div className="flex flex-col gap-3">
          <label className="field"><span>Título</span><input name="title" className="input" required placeholder={inf ? "Lançamento da coleção de verão" : "Black Friday 2025"} /></label>
          <div className="grid grid-cols-2 gap-2">
            <label className="field"><span>{inf ? "Marca" : "Influenciador"}</span><input name="partner" className="input" /></label>
            <label className="field"><span>Rede</span><select name="platform" className="input"><option value="">—</option>{PLATFORMS.map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</select></label>
          </div>
          <label className="field"><span>Link da publicação</span><input name="url" className="input" /></label>
          <label className="field"><span>Resultado</span><input name="results" className="input" placeholder="38 mil views, 1.200 cliques no link" /></label>
          <SubmitButton className="btn btn-ghost">Adicionar</SubmitButton>
        </div>
      </ActionForm>
    </div>
  );
}
