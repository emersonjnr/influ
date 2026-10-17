"use client";
// Formulário que chama uma Server Action e mostra erro/sucesso automaticamente.
import { useActionState } from "react";
import { useFormStatus } from "react-dom";
import type { ActionState } from "@/app/actions";

export function SubmitButton({ children, className = "btn", pending: pendingText }: { children: React.ReactNode; className?: string; pending?: string }) {
  const { pending } = useFormStatus();
  return (
    <button type="submit" className={className} disabled={pending} aria-busy={pending}>
      {pending ? pendingText ?? "Aguarde…" : children}
    </button>
  );
}

export function ActionForm({
  action, children, className, hidden,
}: {
  action: (s: ActionState, fd: FormData) => Promise<ActionState>;
  children: React.ReactNode;
  className?: string;
  hidden?: Record<string, string>;
}) {
  const [state, formAction] = useActionState(action, undefined);
  return (
    <form action={formAction} className={className}>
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
