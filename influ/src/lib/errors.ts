// REGISTRO DE ERROS
// Todo erro (do servidor ou do navegador) vai para a tabela error_log — o admin vê em /admin/erros.
// Se SENTRY_DSN estiver configurado, também vai para o Sentry (alertas por e-mail, agrupamento, gráfico).
// Sem SENTRY_DSN, nada muda: o registro no banco continua funcionando.
import "server-only";
import { db, errorLog } from "@/db";

export type ErrorInput = { source: "server" | "client"; message: string; stack?: string | null; digest?: string | null; path?: string | null; userId?: string | null };

const cut = (s: string | null | undefined, n: number) => (s ? String(s).slice(0, n) : null);

export async function logError(e: ErrorInput) {
  const row = { source: e.source, message: cut(e.message, 500) || "Erro sem mensagem", stack: cut(e.stack, 4000), digest: cut(e.digest, 100), path: cut(e.path, 300), userId: cut(e.userId, 64) };
  console.error(`[erro ${row.source}] ${row.path ?? ""} ${row.message}${row.digest ? ` (digest ${row.digest})` : ""}`);
  await Promise.allSettled([
    db.insert(errorLog).values(row),
    sendToSentry(row),
  ]);
}

/** Envia para o Sentry pela API HTTP dele (sem instalar o SDK pesado). Formato "envelope". */
async function sendToSentry(e: { source: string; message: string; stack: string | null; digest: string | null; path: string | null; userId: string | null }) {
  const dsn = process.env.SENTRY_DSN;
  if (!dsn) return;
  const m = dsn.match(/^https:\/\/([^@]+)@([^/]+)\/(\d+)$/);
  if (!m) return;
  const [, key, host, project] = m;
  const eventId = crypto.randomUUID().replace(/-/g, "");
  const event = {
    event_id: eventId, timestamp: Date.now() / 1000, platform: "javascript", level: "error",
    environment: process.env.VERCEL_ENV ?? process.env.NODE_ENV, release: process.env.VERCEL_GIT_COMMIT_SHA,
    exception: { values: [{ type: e.source === "client" ? "ErroNoNavegador" : "ErroNoServidor", value: e.message }] },
    transaction: e.path ?? undefined, user: e.userId ? { id: e.userId } : undefined,
    tags: { source: e.source, ...(e.digest ? { digest: e.digest } : {}) }, extra: { stack: e.stack },
  };
  const body = `${JSON.stringify({ event_id: eventId, sent_at: new Date().toISOString(), dsn })}\n${JSON.stringify({ type: "event" })}\n${JSON.stringify(event)}`;
  await fetch(`https://${host}/api/${project}/envelope/`, {
    method: "POST", body, signal: AbortSignal.timeout(3000),
    headers: { "Content-Type": "application/x-sentry-envelope", "X-Sentry-Auth": `Sentry sentry_version=7, sentry_key=${key}, sentry_client=influ/1.0` },
  }).catch(() => undefined);
}
