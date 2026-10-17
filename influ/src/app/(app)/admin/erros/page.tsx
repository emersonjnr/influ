// ERROS DO SISTEMA — agrupados por mensagem, com a última ocorrência. Ficam 90 dias.
import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db, errorLog } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageTitle } from "@/components/ui";

export const metadata = { title: "Erros do sistema" };
export const dynamic = "force-dynamic";

const when = (d: Date) => d.toLocaleString("pt-BR", { timeZone: "America/Sao_Paulo", day: "2-digit", month: "2-digit", hour: "2-digit", minute: "2-digit" });

export default async function Errors() {
  await requireUser("ADMIN");
  const groups = await db.select({
    message: errorLog.message, source: errorLog.source, n: sql<number>`count(*)::int`,
    users: sql<number>`count(distinct ${errorLog.userId})::int`, last: sql<Date>`max(${errorLog.createdAt})`,
    path: sql<string>`(array_agg(${errorLog.path} order by ${errorLog.createdAt} desc))[1]`,
    digest: sql<string | null>`(array_agg(${errorLog.digest} order by ${errorLog.createdAt} desc))[1]`,
    stack: sql<string | null>`(array_agg(${errorLog.stack} order by ${errorLog.createdAt} desc))[1]`,
  }).from(errorLog).where(sql`${errorLog.createdAt} > now() - interval '30 days'`)
    .groupBy(errorLog.message, errorLog.source).orderBy(desc(sql`max(${errorLog.createdAt})`)).limit(100);
  const [c] = await db.select({ day: sql<number>`count(*) filter (where created_at > now() - interval '1 day')::int`,
    week: sql<number>`count(*) filter (where created_at > now() - interval '7 days')::int` }).from(errorLog);
  const sentry = !!process.env.SENTRY_DSN;
  return (
    <div className="flex flex-col gap-5">
      <PageTitle title="Erros do sistema" sub="Quando algo quebra para alguém, aparece aqui. Erros iguais ficam agrupados."
        action={<Link href="/admin" className="btn btn-ghost btn-sm">← Painel</Link>} />
      <dl className="grid grid-cols-3 gap-3">
        <div className="panel p-4"><dt className="text-xs font-semibold text-mute">Últimas 24 h</dt><dd className="display text-2xl font-extrabold">{c.day}</dd></div>
        <div className="panel p-4"><dt className="text-xs font-semibold text-mute">Últimos 7 dias</dt><dd className="display text-2xl font-extrabold">{c.week}</dd></div>
        <div className="panel p-4"><dt className="text-xs font-semibold text-mute">Sentry</dt><dd className={`mt-1 font-bold ${sentry ? "text-jade" : "text-mute"}`}>{sentry ? "Ligado" : "Desligado"}</dd></div>
      </dl>
      {!sentry && <p className="rounded-xl bg-bg p-3 text-sm text-ink-soft">Para receber alerta por e-mail quando um erro acontecer, crie uma conta grátis no Sentry e cole o DSN na variável <code>SENTRY_DSN</code> do Vercel (passo a passo no DEPLOY.md).</p>}
      {groups.length ? (
        <ul className="flex flex-col gap-2">
          {groups.map((g) => (
            <li key={g.source + g.message}>
              <details className="panel p-4">
                <summary className="flex cursor-pointer list-none flex-wrap items-center gap-x-3 gap-y-1">
                  <span className={`badge ${g.source === "server" ? "bg-violet-soft text-violet" : "bg-brand-soft text-brand-deep"}`}>{g.source === "server" ? "Servidor" : "Navegador"}</span>
                  <span className="min-w-0 flex-1 truncate font-semibold">{g.message}</span>
                  <span className="text-sm text-mute">{g.n}× · {g.users} pessoa{g.users === 1 ? "" : "s"} · {when(new Date(g.last))}</span>
                </summary>
                <p className="mt-2 text-sm text-ink-soft">Onde: <code>{g.path ?? "—"}</code>{g.digest && <> · código <code>{g.digest}</code></>}</p>
                {g.stack && <pre className="mt-2 max-h-64 overflow-auto rounded-xl bg-ink p-3 text-xs text-white/85">{g.stack}</pre>}
              </details>
            </li>
          ))}
        </ul>
      ) : <p className="panel p-8 text-center text-mute">Nenhum erro nos últimos 30 dias. 🎉</p>}
    </div>
  );
}
