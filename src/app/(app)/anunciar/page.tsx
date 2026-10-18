import { redirect } from "next/navigation";
import { requireUser } from "@/lib/auth";
import { Wizard } from "./wizard";
import { planLimits } from "@/lib/plans";
import { nowLocalInput } from "@/lib/constants";
import { listProducts } from "@/lib/products";

export const metadata = { title: "Anunciar" };

export default async function Anunciar() {
  const me = await requireUser();
  if (me.role === "ADMIN") redirect("/admin");
  const isInf = me.role === "INFLUENCER";
  return (
    <div className="mx-auto max-w-xl">
      <h1 className="text-[1.8rem] text-brand-deep">Anunciar</h1>
      <p className="mb-5 text-sm text-mute">{isInf ? "Crie um serviço para a sua vitrine. Ele aparece para as marcas do seu nível." : "Crie uma campanha. Influenciadores do seu nível vão ver e se candidatar."}</p>
      <Wizard role={isInf ? "INFLUENCER" : "BRAND"} platforms={me.influencer?.platforms ?? []} canSchedule={planLimits(me).schedule} minDate={nowLocalInput(10)}
        products={me.brand ? await listProducts(me.brand.id, true) : []} />
    </div>
  );
}
