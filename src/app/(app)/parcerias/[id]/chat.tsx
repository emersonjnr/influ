"use client";
// Chat da parceria. Busca mensagens novas a cada 2,5 s (polling).
// Simples e confiável para o MVP; em escala, troque por WebSocket.
import { useEffect, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import { scrubContact } from "@/lib/moderation";

import { useActionState } from "react";
import { answerProposalAction } from "@/app/actions";
import { brl } from "@/lib/constants";

type Meta = { amount?: number; title?: string; state?: string; by?: string } | null;
type Msg = { id: string; content: string; isSystem: boolean; flagged: boolean; flagReason: string | null; createdAt: string; senderId: string | null; sender?: { name: string } | null; kind?: string; meta?: Meta };

export function Chat({ dealId, meId, sideIds, initial, initialStatus, canWrite, blockedUntil }: { dealId: string; meId: string; sideIds?: string[]; initial: Msg[]; initialStatus: string; canWrite: boolean; blockedUntil?: string | null }) {
  const [msgs, setMsgs] = useState<Msg[]>(initial);
  const [text, setText] = useState("");
  const [sending, setSending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const status = useRef(initialStatus);
  const box = useRef<HTMLDivElement>(null);
  const router = useRouter();

  useEffect(() => {
    let alive = true;
    const tick = async () => {
      const last = msgs[msgs.length - 1]?.createdAt;
      try {
        const r = await fetch(`/api/deals/${dealId}/messages${last ? `?after=${encodeURIComponent(last)}` : ""}`, { cache: "no-store" });
        if (!r.ok || !alive) return;
        const data = await r.json();
        if (data.messages.length) setMsgs((m) => [...m, ...data.messages.filter((n: Msg) => !m.some((x) => x.id === n.id))]);
        // estado atualizado dos cartões de proposta (aceita/recusada/substituída)
        if (data.proposals) setMsgs((m) => m.map((x) => (data.proposals[x.id] ? { ...x, meta: data.proposals[x.id] } : x)));
        // mudou a etapa (ex.: o outro lado assinou)? atualiza o painel lateral
        if (data.status !== status.current || data.messages.some((m: Msg) => m.isSystem)) {
          status.current = data.status;
          router.refresh();
        }
      } catch { /* sem rede: tenta de novo no próximo ciclo */ }
    };
    const t = setInterval(tick, 2500);
    return () => { alive = false; clearInterval(t); };
  }, [dealId, msgs, router]);

  useEffect(() => { box.current?.scrollTo({ top: box.current.scrollHeight }); }, [msgs.length]);

  // aviso ANTES de enviar: a mesma regra do servidor roda aqui no navegador
  const preview = text.trim() ? scrubContact(text) : null;

  async function send(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || sending) return;
    setSending(true); setError(null);
    const r = await fetch(`/api/deals/${dealId}/messages`, {
      method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ content: text }),
    });
    const data = await r.json();
    setSending(false);
    if (!r.ok) { setError(data.error); return; }
    setText("");
    setMsgs((m) => (m.some((x) => x.id === data.message.id) ? m : [...m, { ...data.message, createdAt: data.message.createdAt }]));
  }

  return (
    <div className="flex h-[min(72dvh,660px)] flex-col overflow-hidden rounded-3xl border border-line bg-brand-soft/70">
      <div ref={box} className="flex-1 space-y-2.5 overflow-y-auto p-4" aria-live="polite" aria-label="Mensagens">
        {msgs.map((m) => {
          const time = new Date(m.createdAt).toLocaleTimeString("pt-BR", { hour: "2-digit", minute: "2-digit", timeZone: "America/Sao_Paulo" });
          if (m.kind === "PROPOSAL") return <ProposalCard key={m.id} m={m} meId={meId} dealId={dealId} onDone={(state) => { setMsgs((all) => all.map((x) => (x.id === m.id ? { ...x, meta: { ...x.meta, state } } : x))); router.refresh(); }} />;
          if (m.isSystem && /^(🔒|✅)/.test(m.content)) return (
            <div key={m.id} className="mx-auto my-3 flex max-w-sm flex-col items-center gap-2 rounded-2xl bg-white p-4 text-center shadow-sm ring-1 ring-line">
              <span className="grid size-14 place-items-center rounded-full bg-jade-soft text-2xl">{m.content.startsWith("🔒") ? "💵" : "🤝"}</span>
              <p className="font-extrabold">{m.content.startsWith("🔒") ? "Pagamento efetuado!" : "Parceria concluída!"}</p>
              <p className="text-[.82rem] text-ink-soft">{m.content.replace(/^(🔒|✅)\s*/, "")}</p>
            </div>
          );
          if (m.isSystem) return (
            <p key={m.id} className="mx-auto max-w-[90%] rounded-xl bg-white/70 px-3 py-2 text-center text-[.82rem] text-ink-soft">{m.content}</p>
          );
          // "meu lado" inclui a agência do influenciador: as mensagens dela ficam do lado dele, com o nome de quem escreveu
          const mine = !!m.senderId && (sideIds ?? [meId]).includes(m.senderId);
          return (
            <div key={m.id} className={`flex flex-col ${mine ? "items-end" : "items-start"}`}>
              <div className={`max-w-[80%] rounded-2xl px-3.5 py-2 ${mine ? "rounded-br-md bg-brand-deep text-white" : "rounded-bl-md bg-white text-ink shadow-sm"} ${m.flagged ? "ring-2 ring-alert" : ""}`}>
                {m.sender && m.senderId !== meId && <p className={`text-xs font-bold ${mine ? "text-white/80" : "text-plum"}`}>{m.sender.name}{mine && !m.sender.name.includes("·") ? " · agência" : ""}</p>}
                <p className="whitespace-pre-wrap break-words">{m.content}</p>
              </div>
              <span className="mt-0.5 text-[.7rem] text-mute">
                {time}{m.flagged && <b className="ml-1 text-alert">· sinalizada: {m.flagReason}</b>}
              </span>
            </div>
          );
        })}
      </div>
      {blockedUntil ? (
        <p role="alert" className="border-t border-line bg-danger-soft p-3 text-center text-sm text-danger">
          Seu chat está bloqueado até {new Date(blockedUntil).toLocaleString("pt-BR", { dateStyle: "short", timeStyle: "short", timeZone: "America/Sao_Paulo" })} por tentativas de levar a negociação para fora da Influ.
        </p>
      ) : canWrite ? (
        <form onSubmit={send} className="border-t border-line bg-white p-3">
          {error && <p role="alert" className="mb-2 text-sm text-danger">{error}</p>}
          {preview?.masked && (
            <p role="status" className="mb-2 rounded-xl bg-alert-soft px-3 py-2 text-sm text-alert">
              Essa mensagem tem {preview.reasons[0]}. Se enviar, o contato será ocultado e você recebe uma advertência. Combinados e pagamentos só são protegidos aqui dentro.
            </p>
          )}
          <div className="flex gap-2">
            <label htmlFor="msg" className="sr-only">Mensagem</label>
            <input id="msg" value={text} onChange={(e) => setText(e.target.value)} className="input rounded-full" placeholder="Digite uma mensagem..." autoComplete="off" />
            <button className="btn" disabled={sending || !text.trim()}>Enviar</button>
          </div>
        </form>
      ) : <p className="border-t border-line p-3 text-center text-sm text-mute">Chat somente leitura.</p>}
    </div>
  );
}

/** Cartão "Atenção! Fulano gostaria de fechar por R$ X — Aceitar / Rejeitar" (Figma) */
function ProposalCard({ m, meId, dealId, onDone }: { m: Msg; meId: string; dealId: string; onDone: (state: string) => void }) {
  const [state, action, pending] = useActionState(async (prev: { error?: string } | undefined, fd: FormData) => {
    const r = await answerProposalAction(undefined, fd);
    if (r?.error) return { error: r.error };
    onDone(fd.get("answer") === "aceitar" ? "aceita" : "recusada");
    return {};
  }, undefined);
  const st = m.meta?.state ?? "aberta";
  const mineProposal = m.meta?.by === meId;
  return (
    <div className="mx-auto my-3 flex max-w-sm flex-col items-center gap-2 rounded-2xl bg-white p-4 text-center shadow-sm ring-1 ring-line">
      <span className="grid size-12 place-items-center rounded-full bg-alert-soft text-2xl" aria-hidden>⚠️</span>
      <p className="font-extrabold">{st === "aberta" ? "Atenção!" : st === "aceita" ? "Proposta aceita" : st === "recusada" ? "Proposta recusada" : "Proposta substituída"}</p>
      <p className="text-sm text-ink-soft">{m.content}</p>
      {m.meta?.amount != null && <p className="display text-xl font-extrabold text-jade">{brl(m.meta.amount)}</p>}
      {st === "aberta" && !mineProposal && (
        <form action={action} className="mt-1 flex w-full flex-col items-center gap-1.5">
          <input type="hidden" name="dealId" value={dealId} /><input type="hidden" name="messageId" value={m.id} />
          <p className="text-sm font-bold">Deseja confirmar essa proposta?</p>
          <button name="answer" value="aceitar" disabled={pending} className="btn btn-hot w-40">Aceitar</button>
          <span className="text-xs text-mute">ou</span>
          <button name="answer" value="rejeitar" disabled={pending} className="btn btn-ghost w-40">Rejeitar</button>
        </form>
      )}
      {st === "aberta" && mineProposal && <p className="text-xs text-mute">Aguardando a resposta da outra parte.</p>}
      {state?.error && <p role="alert" className="text-xs text-danger">{state.error}</p>}
    </div>
  );
}
