import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { planLimits } from "@/lib/plans";
import { listProducts } from "@/lib/products";
import { termsPreview } from "@/lib/distributed";
import { PageTitle } from "@/components/ui";
import { DistributedForm } from "./form";

export const metadata = { title: "Nova divulgação em escala" };

export default async function NovaDistribuida() {
  const me = await requireUser("BRAND");
  if (!me.brand) return null;
  const allowed = planLimits(me).distributed;
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="📣 Nova divulgação em escala" sub="Uma verba dividida entre muitos micro e pequenos criadores, cada um divulgando no próprio perfil. Você define o valor por criador e quantas vagas; a Influ cuida dos contratos, dos pagamentos e das entregas." />
      {!allowed ? (
        <div className="panel p-6 text-center" data-testid="dist-pro-gate">
          <p className="text-3xl" aria-hidden>🧩</p>
          <h2 className="display mt-1 text-xl font-bold">Recurso do plano Marca Pro</h2>
          <p className="mx-auto mt-1 max-w-md text-sm text-mute">Com a campanha distribuída, você divulga com dezenas de criadores de uma vez: um termo, uma verba e um painel único para aprovar entregas e ver o alcance total.</p>
          <Link href="/planos#marcas" className="btn btn-pro mt-4">Conhecer o Pro</Link>
        </div>
      ) : (
        <DistributedForm balance={me.balance} city={me.city ?? "minha cidade"} state={me.state ?? "meu estado"}
          products={await listProducts(me.brand.id, true)} terms={termsPreview({ company: me.brand.companyName, name: me.name, email: me.email })} brandTier={me.brand.tier} />
      )}
    </div>
  );
}
