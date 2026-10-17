// Faixa "Marcas em destaque" (destaque pago de perfil de marca)
import Link from "next/link";
import { Avatar, BoostTag } from "./ui";

type Item = { userId: string; name: string; segment: string; city: string | null; state: string | null; avatarUrl: string | null; boostId: string };

export function FeaturedBrands({ items }: { items: Item[] }) {
  if (!items.length) return null;
  return (
    <section aria-label="Marcas em destaque">
      <div className="mb-3 flex items-center gap-2"><h2 className="text-lg font-bold">Marcas em destaque</h2><BoostTag /></div>
      <ul className="-mx-4 flex snap-x gap-3 overflow-x-auto px-4 pb-2">
        {items.map((b) => (
          <li key={b.userId} className="snap-start">
            <Link href={`/marcas/${b.userId}?d=${b.boostId}`} className="panel flex w-56 items-center gap-3 p-3 hover:border-plum">
              <Avatar name={b.name} src={b.avatarUrl} size={44} />
              <span className="min-w-0">
                <span className="block truncate font-semibold">{b.name}</span>
                <span className="block truncate text-xs text-mute">{b.segment} · {b.city}/{b.state}</span>
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
