import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai";
import { PageTitle } from "@/components/ui";
import { CampaignForm } from "./campaign-form";
import { and, eq, sql } from "drizzle-orm";
import { db, campaigns } from "@/db";
import { planLimits } from "@/lib/plans";
import { nowLocalInput } from "@/lib/constants";
import { listProducts } from "@/lib/products";

export const metadata = { title: "Nova campanha" };

export default async function NovaCampanha() {
  const me = await requireUser("BRAND");
  const lim = planLimits(me);
  const [{ n }] = me.brand ? await db.select({ n: sql<number>`count(*)::int` }).from(campaigns).where(and(eq(campaigns.brandId, me.brand.id), eq(campaigns.open, true))) : [{ n: 0 }];
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Nova campanha" sub="Influenciadores do seu nível e dos vizinhos vão ver a campanha no feed deles." />
      <CampaignForm city={me.city ?? "sua cidade"} aiOn={aiEnabled()} canSchedule={lim.schedule} minDate={nowLocalInput(10)}
        products={me.brand ? await listProducts(me.brand.id, true) : []}
        slots={`Campanhas abertas: ${n} de ${lim.openCampaigns >= 999 ? "∞" : lim.openCampaigns} no seu plano.`} />
    </div>
  );
}
