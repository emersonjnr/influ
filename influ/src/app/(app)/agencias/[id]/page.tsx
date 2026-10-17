// Página pública da agência: quem ela é e quem faz parte do time.
import Link from "next/link";
import { notFound } from "next/navigation";
import { and, desc, eq } from "drizzle-orm";
import { db, users, agencyProfiles, agencyMembers, influencerProfiles } from "@/db";
import { requireUser } from "@/lib/auth";
import { compact } from "@/lib/constants";
import { Avatar, Medal } from "@/components/ui";
import { Stars } from "@/components/cards";

export const dynamic = "force-dynamic";

export default async function AgenciaPublica({ params }: { params: Promise<{ id: string }> }) {
  await requireUser();
  const { id } = await params;
  const [ag] = await db.select({ name: agencyProfiles.agencyName, description: agencyProfiles.description, website: agencyProfiles.website, city: users.city, state: users.state, avatarUrl: users.avatarUrl })
    .from(agencyProfiles).innerJoin(users, eq(users.id, agencyProfiles.userId)).where(eq(agencyProfiles.userId, id));
  if (!ag) notFound();
  const roster = await db.select({
    id: users.id, name: users.name, avatarUrl: users.avatarUrl, city: users.city, state: users.state,
    handle: influencerProfiles.handle, tier: influencerProfiles.tier, followers: influencerProfiles.followers,
    rating: influencerProfiles.rating, reviews: influencerProfiles.reviewsCount, niches: influencerProfiles.niches,
  }).from(agencyMembers).innerJoin(users, eq(users.id, agencyMembers.influencerId))
    .innerJoin(influencerProfiles, eq(influencerProfiles.userId, users.id))
    .where(and(eq(agencyMembers.agencyId, id), eq(agencyMembers.status, "ATIVO"))).orderBy(desc(influencerProfiles.followers));
  const total = roster.reduce((a, r) => a + r.followers, 0);

  return (
    <div className="flex flex-col gap-6">
      <section className="hero rounded-[28px] p-6 sm:p-8">
        <div className="hero-blob hero-blob-2" aria-hidden /><div className="hero-blob hero-blob-3" aria-hidden />
        <div className="flex flex-wrap items-center gap-4">
          <Avatar name={ag.name} src={ag.avatarUrl} size={72} />
          <div className="min-w-0">
            <span className="badge bg-white/20 text-white">🏢 Agência</span>
            <h1 className="mt-1 text-[2rem] font-extrabold leading-tight">{ag.name}</h1>
            <p className="text-white/85">{ag.city}/{ag.state} · {roster.length} influenciadores · {compact(total)} seguidores somados</p>
          </div>
        </div>
        {ag.description && <p className="mt-4 max-w-[62ch] text-white/90">{ag.description}</p>}
        {ag.website && <p className="mt-2 text-sm text-white/85">{ag.website}</p>}
      </section>
      <section>
        <h2 className="mb-3 text-xl font-bold">Time</h2>
        {!roster.length && <p className="panel p-6 text-mute">Ainda sem influenciadores no time.</p>}
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
          {roster.map((r) => (
            <li key={r.id}>
              <Link href={`/influenciadores/${r.id}`} className="panel flex items-center gap-3 p-4 hover:border-brand">
                <Avatar name={r.name} src={r.avatarUrl} size={52} />
                <div className="min-w-0 flex-1">
                  <p className="truncate font-bold">{r.name}</p>
                  <p className="truncate text-xs text-mute">{r.handle} · {compact(r.followers)} · {r.niches.slice(0, 2).join(", ")}</p>
                  <div className="mt-1 flex items-center gap-2"><Medal tier={r.tier} /><Stars rating={r.rating} count={r.reviews} /></div>
                </div>
              </Link>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
