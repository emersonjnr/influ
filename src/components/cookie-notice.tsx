"use client";
// Aviso de cookies: a Influ só usa cookies essenciais (login), então é um aviso, não um pedido de permissão.
import { useEffect, useState } from "react";

const KEY = "influ_cookies_ok";
export function CookieNotice() {
  const [show, setShow] = useState(false);
  useEffect(() => { setShow(!document.cookie.split("; ").some((c) => c.startsWith(KEY + "="))); }, []);
  if (!show) return null;
  const ok = () => { document.cookie = `${KEY}=1; path=/; max-age=${60 * 60 * 24 * 365}; samesite=lax`; setShow(false); };
  return (
    <div role="region" aria-label="Aviso de cookies"
      className="fixed inset-x-3 bottom-24 z-[60] mx-auto flex max-w-xl items-center gap-3 rounded-2xl bg-white p-3 pl-4 text-sm text-ink-soft shadow-[0_10px_40px_-10px_rgba(0,0,0,.35)] ring-1 ring-line lg:bottom-4">
      <p className="flex-1">Usamos só cookies essenciais, para manter você logado. <a href="/privacidade#cookies" className="font-semibold text-brand-deep underline">Saiba mais</a></p>
      <button onClick={ok} className="btn btn-sm shrink-0">Entendi</button>
    </div>
  );
}
