"use client";
// Tela amigável quando algo quebra. Avisa o servidor (que registra e manda para o Sentry, se ativo).
import { useEffect } from "react";

export function ErrorScreen({ error, reset }: { error: Error & { digest?: string }; reset: () => void }) {
  useEffect(() => {
    fetch("/api/erros", {
      method: "POST", headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ message: error.message, stack: error.stack, digest: error.digest, path: location.pathname }),
    }).catch(() => undefined);
  }, [error]);
  return (
    <div className="mx-auto flex max-w-md flex-col items-center gap-3 px-4 py-16 text-center">
      <span className="text-5xl" aria-hidden>🛠️</span>
      <h1 className="text-2xl font-extrabold">Algo deu errado aqui</h1>
      <p className="text-ink-soft">Já fomos avisados e vamos olhar. Seus dados e pagamentos estão seguros.</p>
      {error.digest && <p className="text-xs text-mute">Código do erro: <code>{error.digest}</code></p>}
      <div className="mt-2 flex gap-2">
        <button onClick={reset} className="btn btn-hot">Tentar de novo</button>
        <a href="/painel" className="btn btn-ghost">Ir para o início</a>
      </div>
    </div>
  );
}
