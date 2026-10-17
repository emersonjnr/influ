import { requireUser } from "@/lib/auth";
import { aiEnabled } from "@/lib/ai";
import { PageTitle } from "@/components/ui";
import { CampaignForm } from "./campaign-form";

export const metadata = { title: "Nova campanha" };

export default async function NovaCampanha() {
  const me = await requireUser("BRAND");
  return (
    <div className="mx-auto max-w-3xl">
      <PageTitle title="Nova campanha" sub="Influenciadores do seu nível e dos vizinhos vão ver a campanha no feed deles." />
      <CampaignForm city={me.city ?? "sua cidade"} aiOn={aiEnabled()} />
    </div>
  );
}
