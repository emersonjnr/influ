import Link from "next/link";
/** Moldura simples das páginas do responsável (sem login) */
export function GuardianShell({ children }: { children: React.ReactNode }) {
  return (
    <div className="min-h-dvh bg-bg">
      <header className="border-b border-line bg-white"><div className="mx-auto flex h-16 max-w-2xl items-center px-4"><Link href="/" className="display text-[1.75rem] font-extrabold text-brand">influ</Link></div></header>
      <main className="mx-auto max-w-2xl px-4 py-8">{children}</main>
    </div>
  );
}
