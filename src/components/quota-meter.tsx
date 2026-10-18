// Mostra quantas candidaturas/propostas ainda restam hoje (bolinhas, como "vidas" de jogo).
import Link from "next/link";
import type { Quota } from "@/lib/quota";
import { CREDIT_PACK } from "@/lib/quota";
import { brl } from "@/lib/constants";

export function QuotaMeter({ q, role, compact }: { q: Quota; role: string; compact?: boolean }) {
  if (q.unlimited) return null;
  const what = role === "BRAND" ? "propostas" : "candidaturas";
  const out = q.left === 0;
  return (
    <div className={`rounded-2xl p-3 text-sm ${out ? "bg-pink-soft" : "bg-brand-soft"}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="font-semibold">
          {out ? `Você usou as ${q.limit} ${what} de hoje` : `${q.freeLeft} de ${q.limit} ${what} ${q.pro ? "do Pro" : "grátis"} hoje`}
          {q.extra > 0 && <span className="ml-1 font-bold text-violet">+ {q.extra} extra{q.extra > 1 ? "s" : ""}</span>}
        </span>
        <span className="flex flex-wrap gap-1" aria-hidden>
          {q.limit <= 15 && Array.from({ length: q.limit }, (_, i) => (
            <span key={i} className={`size-2.5 rounded-full ${i < q.freeLeft ? "bg-brand" : "bg-line"}`} />
          ))}
        </span>
      </div>
      {!compact && (out || q.freeLeft <= 1) && (
        <p className="mt-1 text-xs text-ink-soft">
          Renova à meia-noite. Precisa de mais agora?{" "}
          <Link href="/carteira#creditos" className="font-bold text-pink underline">+{CREDIT_PACK.size} por {brl(CREDIT_PACK.price)}</Link>
          {!q.pro && <> ou <Link href="/planos" className="font-bold text-violet underline">conheça o Pro</Link></>}
        </p>
      )}
    </div>
  );
}
