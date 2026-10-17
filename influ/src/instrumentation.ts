// O Next chama onRequestError sempre que uma página, ação ou rota de API quebra no servidor.
// Guardamos o erro (tabela error_log + Sentry, se configurado). Só roda no Node (não no middleware).
import type { Instrumentation } from "next";

export async function register() {}

export const onRequestError: Instrumentation.onRequestError = async (err, request) => {
  const e = err as Error & { digest?: string };
  // redirect()/notFound() do Next também "lançam erro" de propósito: não são falhas
  if (e?.digest?.startsWith("NEXT_")) return;
  // o "if" com NEXT_RUNTIME precisa envolver o import: assim o código do banco não entra no pacote do middleware
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { logError } = await import("./lib/errors");
    await logError({ source: "server", message: e?.message ?? String(err), stack: e?.stack, digest: e?.digest, path: `${request.method} ${request.path}` });
  }
};
