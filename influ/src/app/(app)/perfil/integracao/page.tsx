// Marca: cupons dos influenciadores + chave para a loja online registrar vendas sozinha.
import { redirect } from "next/navigation";
import { desc, eq, sql } from "drizzle-orm";
import { db, coupons, couponUses, users, brandProfiles } from "@/db";
import { requireUser } from "@/lib/auth";
import { brl } from "@/lib/constants";
import { appUrl } from "@/lib/email";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CopyButton } from "@/components/copy-button";
import { rotateApiKeyAction } from "@/app/actions";

export const dynamic = "force-dynamic";

export default async function Integracao() {
  const me = await requireUser();
  if (!me.brand) redirect("/perfil");
  const [b] = await db.select({ key: brandProfiles.apiKey }).from(brandProfiles).where(eq(brandProfiles.id, me.brand.id));
  const rows = await db.select({ id: coupons.id, code: coupons.code, benefit: coupons.benefit, dealId: coupons.dealId, name: users.name,
    uses: sql<number>`count(${couponUses.id})::int`, revenue: sql<number>`coalesce(sum(${couponUses.amount}),0)::int` })
    .from(coupons).innerJoin(users, eq(users.id, coupons.influencerId)).leftJoin(couponUses, eq(couponUses.couponId, coupons.id))
    .where(eq(coupons.brandId, me.id)).groupBy(coupons.id, users.name).orderBy(desc(sql`coalesce(sum(${couponUses.amount}),0)`));
  const total = rows.reduce((a, r) => a + r.revenue, 0);
  const curl = `curl -X POST ${appUrl()}/api/cupons/vendas \\
  -H "Authorization: Bearer ${b?.key ?? "SUA_CHAVE"}" \\
  -H "Content-Type: application/json" \\
  -d '{"cupom":"LARI10","valor":129.90,"pedido":"#1042"}'`;
  return (
    <div className="flex flex-col gap-4">
      <section className="panel p-5">
        <h2 className="display text-lg font-bold">🏷️ Vendas pelos cupons dos influenciadores</h2>
        <p className="text-sm text-mute">Cada influenciador divulga o próprio cupom. Aqui você vê quem vende de verdade.</p>
        {rows.length ? (
          <ul className="mt-3 divide-y divide-line">
            {rows.map((r) => (
              <li key={r.id} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
                <span><b className="font-mono">{r.code}</b> · {r.name} <span className="text-mute">({r.benefit})</span></span>
                <span><b>{r.uses}</b> vendas · <b className="text-jade">{brl(r.revenue)}</b>{r.dealId && <a href={`/parcerias/${r.dealId}`} className="ml-2 text-xs text-brand-deep underline">parceria</a>}</span>
              </li>
            ))}
          </ul>
        ) : <p className="mt-3 text-sm text-mute">Nenhum cupom ainda. Crie dentro de uma parceria, depois do contrato.</p>}
        {rows.length > 0 && <p className="mt-3 text-right text-sm">Total vendido com cupons: <b className="text-jade">{brl(total)}</b></p>}
      </section>
      <section className="panel p-5">
        <h2 className="display text-lg font-bold">🔌 Integração com a sua loja online</h2>
        <p className="text-sm text-mute">Sua loja (Nuvemshop, Shopify, WooCommerce ou sistema próprio) avisa a Influ a cada venda com cupom. Peça ao seu desenvolvedor para chamar este endereço quando um pedido for pago:</p>
        {b?.key ? (
          <>
            <div className="mt-3 flex flex-wrap items-center gap-2 rounded-xl bg-ink p-3 text-white">
              <code className="min-w-0 flex-1 break-all text-xs">{b.key}</code><CopyButton text={b.key} label="Copiar chave" />
            </div>
            <pre className="mt-3 overflow-x-auto rounded-xl bg-bg p-3 text-xs">{curl}</pre>
          </>
        ) : <p className="mt-3 rounded-xl bg-bg p-3 text-sm">Você ainda não tem uma chave.</p>}
        <ActionForm action={rotateApiKeyAction} className="mt-3">
          <SubmitButton className="btn btn-ghost btn-sm" pending="Gerando…">{b?.key ? "Gerar nova chave (a atual para de funcionar)" : "Gerar chave"}</SubmitButton>
        </ActionForm>
        <p className="mt-2 text-xs text-mute">🔒 Guarde a chave como uma senha. Ela só registra vendas: não lê dados nem mexe em dinheiro.</p>
      </section>
    </div>
  );
}
