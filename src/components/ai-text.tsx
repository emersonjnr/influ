"use client";
// Campo de texto com o botão "✨ Melhorar com IA".
// A IA organiza o rascunho (sem inventar nada) e, se houver campo de resumo, preenche o "Sobre".
// Fica DENTRO do formulário principal, por isso chama a ação direto (não dá para ter form dentro de form).
import { useState, useTransition } from "react";
import { formatTextAction } from "@/app/actions";

export function AiTextArea({ name, label, defaultValue = "", kind, summary, placeholder, rows = 5, hint, max }: {
  name: string; label: string; defaultValue?: string; kind: "campanha" | "servico"; max?: number;
  summary?: { name: string; label: string; defaultValue?: string }; placeholder?: string; rows?: number; hint?: string;
}) {
  const [text, setText] = useState(defaultValue);
  const [sum, setSum] = useState(summary?.defaultValue ?? "");
  const [undo, setUndo] = useState<{ text: string; sum: string } | null>(null);
  const [msg, setMsg] = useState<{ ok?: string; error?: string } | null>(null);
  const [pending, start] = useTransition();

  function improve() {
    const fd = new FormData();
    fd.set("text", text); fd.set("kind", kind);
    start(async () => {
      const r = await formatTextAction(undefined, fd);
      setMsg(r ?? null);
      const d = r?.data as { text?: string; summary?: string } | undefined;
      if (d?.text) {
        setUndo({ text, sum });
        setText(max ? d.text.slice(0, max) : d.text);
        if (summary && d.summary) setSum(d.summary);
      }
    });
  }

  return (
    <div className="flex flex-col gap-3">
      {summary && (
        <label className="field">
          <span>{summary.label} <small className="font-normal text-mute">({sum.length}/200 · aparece nos cards)</small></span>
          <input className="input" name={summary.name} value={sum} maxLength={200} onChange={(e) => setSum(e.target.value)}
            placeholder="Uma frase que resume a campanha" />
        </label>
      )}
      <label className="field">
        <span>{label}</span>
        <textarea className="input" name={name} rows={rows} value={text} maxLength={max} onChange={(e) => setText(e.target.value)} placeholder={placeholder} />
        {max && <span className="self-end text-xs font-semibold text-mute">{text.length} / {max}</span>}
      </label>
      <div className="-mt-1 flex flex-wrap items-center gap-2">
        <button type="button" onClick={improve} disabled={pending || text.trim().length < 15}
          className="btn btn-sm rounded-full btn-pro disabled:opacity-50" data-testid="ai-format">
          {pending ? "Melhorando…" : "✨ Melhorar com IA"}
        </button>
        {undo && !pending && (
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => { setText(undo.text); setSum(undo.sum); setUndo(null); setMsg(null); }}>
            Desfazer
          </button>
        )}
        <span className="text-xs text-mute">{hint ?? "Escreva do seu jeito; a IA organiza sem inventar nada."}</span>
      </div>
      {msg?.error && <p role="alert" className="rounded-xl bg-danger-soft px-3 py-2 text-sm text-danger">{msg.error}</p>}
      {msg?.ok && <p role="status" className="rounded-xl bg-jade-soft px-3 py-2 text-sm text-jade">{msg.ok}</p>}
    </div>
  );
}

/** Caixa "Agendar publicação" (só Pro). Fora do Pro mostra o convite. */
export function ScheduleField({ allowed, min }: { allowed: boolean; min: string }) {
  const [on, setOn] = useState(false);
  if (!allowed) {
    return (
      <p className="rounded-2xl border border-dashed border-line p-3 text-sm text-mute">
        🗓️ <b className="text-ink-soft">Agendar publicação</b> — deixe a campanha pronta e ela aparece sozinha no dia e hora escolhidos.{" "}
        <a href="/planos" className="font-semibold text-violet underline">Recurso do Pro</a>
      </p>
    );
  }
  return (
    <div className="rounded-2xl border border-line p-3">
      <label className="flex items-center gap-2 text-sm font-semibold">
        <input type="checkbox" name="agendar" checked={on} onChange={(e) => setOn(e.target.checked)} className="size-4 accent-plum" />
        🗓️ Agendar publicação
      </label>
      {on && (
        <label className="field mt-2">
          <span>Publicar em (horário de Brasília)</span>
          <input type="datetime-local" name="publishAt" className="input" min={min} required />
          <small className="text-mute">Até lá, só você vê a campanha. Ela aparece sozinha para os criadores na hora marcada.</small>
        </label>
      )}
    </div>
  );
}
