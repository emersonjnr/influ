import Link from "next/link";
import { desc, eq } from "drizzle-orm";
import { db, favorites } from "@/db";
import { requireUser } from "@/lib/auth";
import { canInteract, compact, PLATFORM_LABEL } from "@/lib/constants";
import { Avatar, Empty, Medal, PageTitle, Stars } from "@/components/ui";
import { FavoriteButton } from "@/components/favorite-button";
import { isLive } from "@/lib/visible";

export const metadata = { title: "Favoritos" };

export default async function Favoritos() {
  const me = await requireUser();
  const rows = await db.query.favorites.findMany({
    where: eq(favorites.userId, me.id), orderBy: desc(favorites.createdAt),
    with: { target: { with: { influencer: true, brand: { with: { campaigns: true } } } } },
  });
  const myTier = me.influencer?.tier ?? me.brand?.tier;
  return (
    <div>
      <PageTitle title="Favoritos" sub={me.role === "BRAND" ? "Influenciadores que você guardou para chamar de novo." : "Marcas que você quer acompanhar."} />
      {!rows.length && <Empty title="Nenhum favorito ainda" text="Toque no coração de um perfil para guardá-lo aqui." href="/explorar" cta="Explorar" />}
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {rows.map(({ target: t }) => {
          const tier = t.influencer?.tier ?? t.brand?.tier;
          const name = t.brand?.companyName ?? t.name;
          const href = t.influencer ? `/influenciadores/${t.id}` : `/marcas/${t.id}`;
          const open = t.brand?.campaigns.filter(isLive).length ?? 0;
          const ok = myTier && tier ? canInteract(myTier, tier) : false;
          return (
            <li key={t.id} className="panel relative flex flex-col p-4">
              <span className="absolute right-2 top-2"><FavoriteButton targetUserId={t.id} initial /></span>
              <Link href={href} className="flex items-center gap-3 pr-8 hover:text-plum">
                <Avatar name={name} src={t.avatarUrl} size={48} />
                <span className="min-w-0">
                  <span className="block truncate font-bold">{name}</span>
                  <span className="block truncate text-sm text-mute">
                    {t.influencer ? `${t.influencer.handle} · ${compact(t.influencer.followers)} · ${t.influencer.platforms.map((p) => PLATFORM_LABEL[p]).join(", ")}` : `${t.brand?.segment} · ${t.city}/${t.state}`}
                  </span>
                </span>
              </Link>
              <div className="mt-3 flex items-center gap-3">
                {tier && <Medal tier={tier} />}
                <Stars rating={t.influencer?.rating ?? t.brand?.rating ?? 0} count={t.influencer?.reviewsCount ?? t.brand?.reviewsCount ?? 0} />
              </div>
              <div className="mt-auto pt-4">
                {t.influencer && me.role === "BRAND" && ok && <Link href={`/parcerias/nova?com=${t.id}`} className="btn btn-sm w-full">Propor parceria</Link>}
                {t.brand && <Link href={href} className="btn btn-ghost btn-sm w-full">{open ? `${open} campanha${open > 1 ? "s" : ""} aberta${open > 1 ? "s" : ""}` : "Ver perfil"}</Link>}
              </div>
            </li>
          );
        })}
      </ul>
    </div>
  );
}
