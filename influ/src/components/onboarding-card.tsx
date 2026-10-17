// Card "Primeiros passos" (painel e agência). Some sozinho quando tudo estiver feito, ou quando a pessoa fecha.
import Link from "next/link";
import type { Step } from "@/lib/onboarding";
import { dismissOnboardingAction } from "@/app/actions";

export function OnboardingCard({ data, name }: { data: { steps: Step[]; done: number; total: number }; name: string }) {
  const pct = Math.round((data.done / data.total) * 100);
  const next = data.steps.find((s) => !s.done && !s.optional) ?? data.steps.find((s) => !s.done);
  return (
    <section aria-labelledby="ob-title" className="overflow-hidden rounded-[24px] bg-white ring-1 ring-line">
      <div className="relative flex items-center gap-4 bg-gradient-to-r from-brand via-violet to-pink p-5 text-white">
        <div className="relative grid size-16 shrink-0 place-items-center rounded-full" aria-hidden
          style={{ background: `conic-gradient(#fff ${pct * 3.6}deg, rgba(255,255,255,.25) 0)` }}>
          <span className="grid size-12 place-items-center rounded-full bg-violet text-sm font-extrabold">{pct}%</span>
        </div>
        <div className="min-w-0 flex-1">
          <h2 id="ob-title" className="pr-8 text-xl font-extrabold sm:pr-0">Primeiros passos, {name.split(" ")[0]}</h2>
          <p className="text-sm text-white/85">{data.done} de {data.total} feitos. {next ? <>Próximo: <b>{next.title.toLowerCase()}</b>.</> : "Tudo pronto!"}</p>
        </div>
        <form action={dismissOnboardingAction} className="absolute right-2 top-2 sm:static">
          <button className="grid h-8 min-w-8 place-items-center rounded-full px-2 text-sm font-semibold text-white/85 hover:bg-white/15 sm:px-3" title="Esconder os primeiros passos" aria-label="Esconder os primeiros passos">
            <span className="sm:hidden" aria-hidden>✕</span><span className="hidden sm:inline">Esconder</span>
          </button>
        </form>
      </div>
      <ol className="grid grid-cols-1 divide-y divide-line sm:grid-cols-2 sm:divide-y-0">
        {data.steps.map((s, i) => (
          <li key={s.key} className={`flex flex-wrap items-start gap-x-3 gap-y-2 p-4 sm:border-b sm:border-line ${i % 2 === 0 ? "sm:border-r" : ""}`}>
            <span aria-hidden className={`mt-0.5 grid size-7 shrink-0 place-items-center rounded-full text-sm font-extrabold ${s.done ? "bg-jade text-white" : "bg-bg text-ink-soft"}`}>
              {s.done ? "✓" : i + 1}
            </span>
            <div className="min-w-0 flex-1 basis-[55%]">
              <p className={`font-bold ${s.done ? "text-mute line-through" : ""}`}>{s.title}{s.optional && <span className="ml-1 text-xs font-semibold text-mute">(opcional)</span>}</p>
              {!s.done && <p className="text-sm text-mute">{s.why}</p>}
              <span className="sr-only">{s.done ? "Feito" : "Pendente"}</span>
            </div>
            {!s.done && <Link href={s.href} className="btn btn-sm ml-10 shrink-0 sm:ml-0">{s.cta}</Link>}
          </li>
        ))}
      </ol>
    </section>
  );
}
