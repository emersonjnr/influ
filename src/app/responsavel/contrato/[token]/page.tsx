// O RESPONSÁVEL ASSINA O CONTRATO DO MENOR (link do e-mail)
import { findGuardianDeal } from "@/lib/minors";
import { brl, dealPrice } from "@/lib/constants";
import { GuardianShell } from "@/components/guardian-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { guardianSignAction } from "@/app/actions";

export const metadata = { title: "Assinatura do responsável", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function GuardianSign({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const d = await findGuardianDeal(token);
  if (!d) return <GuardianShell><h1 className="text-2xl font-extrabold">Link inválido ou contrato já assinado</h1><p className="mt-2 text-ink-soft">Se você já assinou, está tudo certo. Se não, peça um novo link.</p></GuardianShell>;
  const brand = d.brand.brand?.companyName ?? d.brand.name;
  return (
    <GuardianShell>
      <p className="text-sm font-semibold text-violet">Assinatura do responsável legal</p>
      <h1 className="mt-1 text-[2rem] font-extrabold leading-tight">{d.title}</h1>
      <p className="mt-1 text-ink-soft">{d.influencer.name} × {brand} · <b>{dealPrice(d)}</b>{d.amount > 0 && <> (o valor fica guardado pela Influ e é liberado depois da entrega)</>}</p>
      <p className="mt-2 text-sm text-mute">{d.brandSignedAt && d.influencerSignedAt ? "A marca e o(a) criador(a) já assinaram. Falta você." : "Você está assinando antes das outras partes."}</p>
      <details className="panel mt-5 p-5" open>
        <summary className="cursor-pointer font-extrabold">Ler o contrato</summary>
        <pre className="mt-3 max-h-[50vh] overflow-auto whitespace-pre-wrap rounded-xl bg-bg p-4 font-sans text-sm text-ink-soft">{d.contractText}</pre>
      </details>
      <ActionForm action={guardianSignAction} hidden={{ token }} className="panel mt-5 flex flex-col gap-3 p-5">
        <label className="field"><span>Seu CPF (para confirmar que é você)</span><input name="cpf" className="input" inputMode="numeric" required /></label>
        <label className="flex items-start gap-3 text-sm text-ink-soft">
          <input type="checkbox" name="accept" required className="mt-0.5 size-5 shrink-0" />
          <span>Sou {d.influencer.guardianName}, responsável legal de {d.influencer.name}, li o contrato e concordo com ele.</span>
        </label>
        <SubmitButton className="btn btn-vivid" pending="Assinando…">Assinar o contrato</SubmitButton>
      </ActionForm>
      <p className="mt-3 text-xs text-mute">Valor em dinheiro: {brl(d.amount)}. Registramos data, hora e IP desta assinatura.</p>
    </GuardianShell>
  );
}
