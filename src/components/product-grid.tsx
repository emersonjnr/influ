// Vitrine de produtos (campanha e perfil da marca). Só mostra; quem vende é a loja da marca.
import { brl } from "@/lib/constants";

export function ProductGrid({ items }: { items: { id: string; name: string; price: number | null; imageUrl: string | null; description: string | null; url: string | null }[] }) {
  return (
    <ul className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3">
      {items.map((p) => (
        <li key={p.id} className="flex flex-col overflow-hidden rounded-2xl bg-white ring-1 ring-line">
          {p.imageUrl ? <img src={p.imageUrl} alt="" className="aspect-square w-full object-cover" loading="lazy" /> : <span className="grid aspect-square place-items-center bg-bg text-4xl" aria-hidden>🛍️</span>}
          <div className="flex flex-1 flex-col p-2.5">
            <p className="line-clamp-2 text-sm font-bold leading-snug">{p.name}</p>
            {p.price != null && <p className="text-sm font-semibold text-jade">{brl(p.price)}</p>}
            {p.description && <p className="mt-0.5 line-clamp-2 text-xs text-mute">{p.description}</p>}
            {p.url && <a href={p.url} target="_blank" rel="noopener noreferrer nofollow" className="mt-auto pt-1 text-xs font-semibold text-brand-deep underline">Ver na loja</a>}
          </div>
        </li>
      ))}
    </ul>
  );
}
