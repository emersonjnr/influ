// "Quem salvou seu perfil": o Grátis vê só o número; o Pro vê quem foi (e pode chamar para uma parceria).
import Link from "next/link";
import { desc, eq, sql } from "drizzle-orm";
import { db, favorites, users, brandProfiles } from "@/db";
import { planLimits, isPro } from "@/lib/plans";
import { visibleUser } from "@/lib/visible";
import { Avatar } from "@/components/ui";

export async function WhoSaved({ me }: { me: { id: string; role: string; plan: string; planUntil: Date | null } }) {
  if (me.role !== "INFLUENCER" && me.role !== "BRAND") return null;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(favorites).where(eq(favorites.targetUserId, me.id));
  const pro = isPro(me);
  const what = me.role === "BRAND" ? "criadores salvaram sua marca" : "marcas salvaram seu perfil";
  if (!n) {
    return pro ? null : (
      <Link href="/planos" className="flex flex-wrap items-center gap-3 rounded-2xl bg-violet-soft/60 px-4 py-3 text-sm">
        <span>⭐ Seu plano: <b>Grátis</b></span><span className="text-mute">Veja o que o Pro libera</span><span className="ml-auto font-bold text-violet">Ver planos →</span>
      </Link>
    );
  }
  const who = planLimits(me).whoSaved
    ? await db.select({ id: users.id, name: users.name, avatarUrl: users.avatarUrl, role: users.role, company: brandProfiles.companyName })
        .from(favorites).innerJoin(users, eq(users.id, favorites.userId)).leftJoin(brandProfiles, eq(brandProfiles.userId, users.id))
        .where(sql`${favorites.targetUserId} = ${me.id} and ${visibleUser()}`).orderBy(desc(favorites.createdAt)).limit(8)
    : [];
  return (
    <section className="flex flex-wrap items-center gap-3 rounded-2xl bg-violet-soft/60 px-4 py-3" data-testid="who-saved">
      <p className="text-sm"><b className="text-violet">💜 {n}</b> {what}</p>
      {pro ? (
        <ul className="flex flex-wrap items-center gap-1.5">
          {who.map((w) => (
            <li key={w.id}><Link href={w.role === "BRAND" ? `/marcas/${w.id}` : `/influenciadores/${w.id}`} title={w.company ?? w.name} className="flex items-center gap-1.5 rounded-full bg-white py-0.5 pl-0.5 pr-2.5 text-xs font-semibold ring-1 ring-line hover:ring-violet">
              <Avatar name={w.company ?? w.name} src={w.avatarUrl} size={24} />{(w.company ?? w.name).split(" ")[0]}
            </Link></li>
          ))}
        </ul>
      ) : <Link href="/planos" className="ml-auto text-sm font-bold text-violet underline">Ver quem foi com o Pro</Link>}
    </section>
  );
}
