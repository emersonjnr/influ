import Link from "next/link";

export const metadata = { title: "Página não encontrada" };

export default function NotFound() {
  return (
    <div className="mx-auto flex min-h-[70svh] max-w-md flex-col items-center justify-center gap-3 px-4 text-center">
      <p className="display text-[4rem] font-extrabold leading-none text-brand">404</p>
      <h1 className="text-2xl font-extrabold">Essa página não existe (ou saiu do ar)</h1>
      <p className="text-ink-soft">O link pode estar errado, ou o perfil/campanha foi removido.</p>
      <div className="mt-2 flex gap-2">
        <Link href="/painel" className="btn btn-hot">Ir para o início</Link>
        <Link href="/explorar" className="btn btn-ghost">Explorar</Link>
      </div>
    </div>
  );
}
