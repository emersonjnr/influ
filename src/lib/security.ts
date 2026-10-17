// SEGURANÇA: utilidades pequenas usadas em vários lugares.
//  - rateLimit: freio contra abuso (robô criando contas, spam no chat, força bruta)
//  - clientIp: IP de quem fez o pedido (a Vercel informa no cabeçalho x-forwarded-for)
//  - safeEqual: compara senhas/tokens sem vazar informação pelo tempo de resposta
//  - safeHttpUrl: só aceita links http(s) (bloqueia "javascript:" e afins)
import "server-only";
import { timingSafeEqual } from "node:crypto";
import { headers } from "next/headers";
import { sql } from "drizzle-orm";
import { db } from "@/db";

export async function clientIp() {
  const h = await headers();
  return (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "local").trim().slice(0, 64);
}

/** Conta uma tentativa. Devolve false quando passou de `max` dentro da janela de `windowSec` segundos. */
export async function rateLimit(key: string, max: number, windowSec: number) {
  try {
    const r = await db.execute(sql`
      insert into rate_limits (key, count, window_start) values (${key}, 1, now())
      on conflict (key) do update set
        count = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec}) then 1 else rate_limits.count + 1 end,
        window_start = case when rate_limits.window_start < now() - make_interval(secs => ${windowSec}) then now() else rate_limits.window_start end
      returning count`);
    return Number((r.rows[0] as { count: number }).count) <= max;
  } catch {
    return true; // se o freio falhar, não derrubamos o site
  }
}

export function safeEqual(a: string | null | undefined, b: string | null | undefined) {
  if (!a || !b) return false;
  const x = Buffer.from(a), y = Buffer.from(b);
  return x.length === y.length && timingSafeEqual(x, y);
}

/** "site.com" → "https://site.com"; "javascript:..." → null */
export function safeHttpUrl(raw: string | null | undefined, max = 300): string | null {
  let v = (raw ?? "").trim();
  if (!v) return null;
  if (!/^[a-z][a-z0-9+.-]*:/i.test(v)) v = "https://" + v.replace(/^\/+/, "");
  try {
    const u = new URL(v);
    if (u.protocol !== "https:" && u.protocol !== "http:") return null;
    return u.toString().slice(0, max);
  } catch { return null; }
}
