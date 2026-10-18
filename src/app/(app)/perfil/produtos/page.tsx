// CATÁLOGO DE PRODUTOS da marca: cadastra uma vez, escolhe nas campanhas e nas permutas.
import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { listProducts } from "@/lib/products";
import { planLimits, isPro } from "@/lib/plans";
import { brl } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { ImageInput } from "@/components/image-input";
import { saveProductAction, toggleProductAction } from "@/app/actions";
import type { BrandProduct } from "@/db/schema";

export const metadata = { title: "Produtos" };

function ProductFields({ p }: { p?: BrandProduct }) {
  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-[auto_1fr]">
      <ImageInput name="image" label="Foto" current={p?.imageUrl} />
      <div className="flex flex-col gap-3">
        <label className="field"><span>Nome</span><input name="name" className="input" required maxLength={80} defaultValue={p?.name} placeholder="Ex.: Café colonial para 2" /></label>
        <div className="grid grid-cols-1 gap-3 sm:grid-cols-[9rem_1fr]">
          <label className="field"><span>Preço (R$)</span><input name="price" className="input" inputMode="decimal" defaultValue={p?.price != null ? (p.price / 100).toFixed(2).replace(".", ",") : ""} placeholder="49,90" /></label>
          <label className="field"><span>Link na loja (opcional)</span><input name="url" className="input" defaultValue={p?.url ?? ""} placeholder="minhaloja.com.br/produto" /></label>
        </div>
        <label className="field"><span>Uma frase sobre o produto</span><input name="description" className="input" maxLength={200} defaultValue={p?.description ?? ""} placeholder="O que é e por que as pessoas gostam" /></label>
      </div>
    </div>
  );
}

export default async function Produtos() {
  const me = await requireUser("BRAND");
  if (!me.brand) redirect("/perfil");
  const list = await listProducts(me.brand.id);
  const max = planLimits(me).products;
  return (
    <div className="flex flex-col gap-5">
      <p className="text-mute">
        Opcional. Cadastre seus produtos uma vez e escolha quais entram em cada campanha ou permuta: foto, preço e link já vão juntos para o criador.{" "}
        <span className="font-semibold text-ink-soft">{list.length} de {max >= 500 ? "500" : max} no seu plano.</span>
        {!isPro(me) && <> <a href="/planos" className="font-semibold text-violet underline">Pro: até 500</a></>}
      </p>
      {list.length > 0 && (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2" data-testid="product-list">
          {list.map((p) => (
            <li key={p.id} className={`panel p-3 ${p.active ? "" : "opacity-60"}`}>
              <div className="flex items-center gap-3">
                {p.imageUrl ? <img src={p.imageUrl} alt="" className="size-16 shrink-0 rounded-xl object-cover" /> : <span className="grid size-16 shrink-0 place-items-center rounded-xl bg-bg text-2xl">🛍️</span>}
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{p.name} {!p.active && <span className="tag ml-1">escondido</span>}</p>
                  {p.price != null && <p className="text-sm font-semibold text-jade">{brl(p.price)}</p>}
                  {p.description && <p className="line-clamp-2 text-xs text-mute">{p.description}</p>}
                </div>
              </div>
              <div className="mt-2 flex flex-wrap items-center gap-2 border-t border-line pt-2 text-sm">
                <ActionForm action={toggleProductAction} hidden={{ id: p.id }}><button className="btn btn-ghost btn-sm">{p.active ? "Esconder" : "Mostrar"}</button></ActionForm>
                <ActionForm action={toggleProductAction} hidden={{ id: p.id, delete: "1" }}><button className="text-mute underline hover:text-danger">Apagar</button></ActionForm>
                <details className="w-full">
                  <summary className="cursor-pointer font-semibold text-plum">Editar</summary>
                  <ActionForm action={saveProductAction} hidden={{ id: p.id }} className="mt-3 flex flex-col gap-3">
                    <ProductFields p={p} />
                    <SubmitButton className="btn btn-ghost self-start" pending="Salvando…">Salvar</SubmitButton>
                  </ActionForm>
                </details>
              </div>
            </li>
          ))}
        </ul>
      )}
      <ActionForm action={saveProductAction} className="panel flex flex-col gap-3 p-5">
        <h2 className="display text-lg font-bold">Novo produto</h2>
        <ProductFields />
        <SubmitButton className="btn self-start" pending="Adicionando…">Adicionar ao catálogo</SubmitButton>
      </ActionForm>
    </div>
  );
}
