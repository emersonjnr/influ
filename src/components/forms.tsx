"use client";
// Formulário que chama uma Server Action e mostra erro/sucesso automaticamente.
import { useActionState, useEffect, useRef, useSyncExternalStore } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";

// true só depois que o React assumiu a página. Antes disso, um clique faria o navegador
// enviar o formulário "à moda antiga" e a página de resposta quebraria a hidratação (#418).
const noop = () => () => {};
export const useHydrated = () => useSyncExternalStore(noop, () => true, () => false);

export function SubmitButton({ children, className = "btn", pending: pendingText }: { children: React.ReactNode; className?: string; pending?: string }) {
  const { pending } = useFormStatus();
  const hydrated = useHydrated();
  return (
    <button type="submit" className={className} disabled={pending || !hydrated} aria-busy={pending}>
      {pending ? pendingText ?? "Aguarde…" : children}
    </button>
  );
}

export function ActionForm({
  action, children, className, hidden, id,
}: {
  id?: string;
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  hidden?: Record<string, string>;
}) {
  const [state, formAction] = useActionState(action, undefined);
  // O React 19 limpa o formulário depois de enviar. Quando a resposta é um ERRO, devolvemos
  // o que a pessoa tinha digitado (ninguém merece preencher o cadastro inteiro de novo).
  const formRef = useRef<HTMLFormElement>(null);
  const sent = useRef<[string, FormDataEntryValue][]>([]);
  useEffect(() => {
    const f = formRef.current;
    if (!state?.error || !f) return;
    const byName = new Map<string, string[]>();
    for (const [k, v] of sent.current) if (typeof v === "string") byName.set(k, [...(byName.get(k) ?? []), v]);
    for (const el of Array.from(f.elements) as (HTMLInputElement | HTMLTextAreaElement | HTMLSelectElement)[]) {
      if (!el.name || (el as HTMLInputElement).type === "hidden" || (el as HTMLInputElement).type === "file") continue;
      const vals = byName.get(el.name) ?? [];
      if (el instanceof HTMLInputElement && (el.type === "checkbox" || el.type === "radio")) el.checked = vals.includes(el.value);
      else if (vals.length) el.value = vals[0];
    }
  }, [state]);
  return (
    <form ref={formRef} id={id} action={formAction} className={className} onSubmit={(e) => { sent.current = [...new FormData(e.currentTarget).entries()]; }}>
      {hidden && Object.entries(hidden).map(([k, v]) => <input key={k} type="hidden" name={k} value={v} />)}
      {children}
      <FormMessage state={state} />
    </form>
  );
}

export function FormMessage({ state }: { state: ActionState }) {
  if (!state?.error && !state?.ok) return null;
  return (
    <p role={state.error ? "alert" : "status"}
      className={`mt-3 rounded-xl px-3 py-2 text-sm ${state.error ? "bg-danger-soft text-danger" : "bg-jade-soft text-jade"}`}>
      {state.error ?? state.ok}
    </p>
  );
}

export function ChipGroup({ name, options, labels, defaultValue = [] }: { name: string; options: readonly string[]; labels?: Record<string, string>; defaultValue?: string[] }) {
  return (
    <div className="flex flex-wrap gap-1.5">
      {options.map((o) => (
        <label key={o} className="chip">
          <input type="checkbox" name={name} value={o} defaultChecked={defaultValue.includes(o)} />
          <span>{labels?.[o] ?? o}</span>
        </label>
      ))}
    </div>
  );
}
