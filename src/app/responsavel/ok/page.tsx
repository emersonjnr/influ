import { GuardianShell } from "@/components/guardian-shell";
export const metadata = { title: "Pronto", robots: { index: false } };
export default async function Ok({ searchParams }: { searchParams: Promise<{ tipo?: string }> }) {
  const { tipo } = await searchParams;
  return (
    <GuardianShell>
      <p className="text-5xl" aria-hidden>✅</p>
      <h1 className="mt-3 text-[2rem] font-extrabold">{tipo === "contrato" ? "Contrato assinado" : "Conta autorizada"}</h1>
      <p className="mt-2 text-ink-soft">{tipo === "contrato" ? "Obrigado! A parceria segue para o pagamento. Você recebe um e-mail a cada novo contrato." : "Obrigado! O perfil já aparece para as marcas. Você vai receber um e-mail para assinar junto cada contrato."}</p>
      <p className="mt-4 text-sm text-mute">Pode fechar esta página.</p>
    </GuardianShell>
  );
}
