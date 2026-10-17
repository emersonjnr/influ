import Link from "next/link";
import { LEGAL, TERMS_DATE } from "@/lib/legal";

/** Moldura das páginas jurídicas: leitura confortável, índice e "o resumo em linguagem simples" no topo */
export function LegalShell({ title, summary, toc, children }: {
  title: string; summary: React.ReactNode; toc: [string, string][]; children: React.ReactNode;
}) {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line bg-white">
        <div className="mx-auto flex h-16 max-w-4xl items-center justify-between px-4">
          <Link href="/" className="display text-[1.75rem] font-extrabold tracking-tight text-brand">influ</Link>
          <nav className="flex gap-4 text-sm font-semibold text-ink-soft">
            <Link href="/termos" className="hover:text-brand">Termos de Uso</Link>
            <Link href="/privacidade" className="hover:text-brand">Privacidade</Link>
          </nav>
        </div>
      </header>
      <main className="mx-auto max-w-4xl px-4 py-8">
        <p className="text-sm text-mute">Versão de {TERMS_DATE}</p>
        <h1 className="mt-1 text-[2.2rem] font-extrabold leading-tight">{title}</h1>
        <section className="mt-5 rounded-[20px] border-l-4 border-brand bg-brand-soft p-5">
          <h2 className="font-extrabold">Resumo em linguagem simples</h2>
          <div className="mt-2 text-ink-soft [&_li]:mt-1 [&_ul]:list-disc [&_ul]:pl-5">{summary}</div>
          <p className="mt-3 text-xs text-mute">O resumo ajuda a entender, mas o que vale é o texto completo abaixo.</p>
        </section>
        <nav aria-label="Índice" className="mt-6 rounded-[20px] bg-white p-5 ring-1 ring-line">
          <h2 className="text-sm font-bold uppercase tracking-wide text-mute">Índice</h2>
          <ol className="mt-2 grid list-decimal gap-x-6 gap-y-1 pl-5 text-sm sm:grid-cols-2">
            {toc.map(([id, label]) => <li key={id}><a href={`#${id}`} className="text-brand-deep hover:underline">{label}</a></li>)}
          </ol>
        </nav>
        <article className="legal mt-6 rounded-[20px] bg-white p-5 [overflow-wrap:anywhere] leading-relaxed text-ink-soft ring-1 ring-line sm:p-8
          [&_h2]:mt-8 [&_h2]:scroll-mt-6 [&_h2]:text-xl [&_h2]:font-extrabold [&_h2]:text-ink [&_h2:first-child]:mt-0
          [&_li]:mt-1 [&_ol]:list-[lower-alpha] [&_ol]:pl-6 [&_p]:mt-3 [&_ul]:mt-2 [&_ul]:list-disc [&_ul]:pl-6 [&_b]:text-ink">
          {children}
        </article>
        <p className="mt-6 text-center text-sm text-mute">
          Dúvidas? Escreva para <a href={`mailto:${LEGAL.contact}`} className="font-semibold text-brand-deep underline">{LEGAL.contact}</a>
        </p>
      </main>
    </div>
  );
}
