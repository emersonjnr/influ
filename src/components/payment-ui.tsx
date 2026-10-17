// Peças de tela dos pagamentos reais (Asaas): cobrança com QR Code Pix, CPF/CNPJ e chave Pix.
import type { InferSelectModel } from "drizzle-orm";
import type { payments } from "@/db";
import { brl, dateBR } from "@/lib/constants";
import { formatTaxId, maskPixKey, PIX_TYPES } from "@/lib/br-docs";
import { ActionForm, SubmitButton } from "@/components/forms";
import { CopyButton } from "@/components/copy-button";
import { AutoRefresh } from "@/components/auto-refresh";
import { cancelChargeAction, saveTaxIdAction, savePixKeyAction } from "@/app/actions";

type Charge = InferSelectModel<typeof payments>;

/** Cobrança aberta: QR Code Pix + copia e cola + link (cartão/boleto). A tela se atualiza sozinha até cair. */
export function ChargeCard({ c, sandbox }: { c: Charge; sandbox: boolean }) {
  return (
    <div className="@container rounded-2xl bg-white p-4 text-ink ring-1 ring-line" data-charge={c.id}>
      <AutoRefresh seconds={6} />
      <div className="flex items-center justify-between gap-2">
        <p className="font-bold">Pague {brl(c.value)}</p>
        <span className="flex items-center gap-1.5 text-xs font-semibold text-mute"><span className="size-2 animate-pulse rounded-full bg-amber-400" aria-hidden />Aguardando pagamento</span>
      </div>
      <div className="mt-3 flex flex-col items-center gap-3 @md:flex-row @md:items-start">
        {c.pixImage ? <img src={`data:image/png;base64,${c.pixImage}`} alt="QR Code Pix" className="size-40 shrink-0 rounded-xl ring-1 ring-line" />
          : <div className="grid size-40 shrink-0 place-items-center rounded-xl bg-bg p-3 text-center text-xs text-mute">Pix pelo link ao lado</div>}
        <div className="flex w-full min-w-0 flex-1 flex-col gap-2 text-sm">
          <p className="text-ink-soft">Abra o app do banco e escaneie o QR Code{c.pixPayload ? " ou use o Pix copia e cola" : ""}. A confirmação aparece aqui sozinha.</p>
          {c.pixPayload && (
            <div className="flex items-center gap-2 rounded-xl bg-bg p-2">
              <code className="min-w-0 flex-1 truncate text-xs">{c.pixPayload}</code>
              <CopyButton text={c.pixPayload} label="Copiar Pix" />
            </div>
          )}
          {c.invoiceUrl && <a href={c.invoiceUrl} target="_blank" rel="noopener noreferrer" className="btn btn-ghost btn-sm w-full @md:w-fit">Pagar com cartão ou boleto ↗</a>}
          <p className="text-xs text-mute">Vence em {c.dueDate ? dateBR(new Date(c.dueDate + "T12:00:00")) : "2 dias"} · pagamento processado pelo Asaas{sandbox ? " (ambiente de testes)" : ""}.</p>
          <ActionForm action={cancelChargeAction} hidden={{ paymentId: c.id, ...(c.dealId ? { dealId: c.dealId } : {}) }}>
            <SubmitButton className="text-xs font-semibold text-mute underline" pending="Cancelando…">Cancelar esta cobrança</SubmitButton>
          </ActionForm>
        </div>
      </div>
    </div>
  );
}

export function TaxIdForm({ current, dealId, compact }: { current: string | null; dealId?: string; compact?: boolean }) {
  return (
    <ActionForm action={saveTaxIdAction} hidden={dealId ? { dealId } : undefined} className="flex flex-col gap-2">
      {!compact && <p className="text-sm text-ink-soft">Para gerar Pix, boleto ou cartão, o banco exige o <b>CPF ou CNPJ</b> de quem paga (vai na nota e no comprovante).</p>}
      <div className="flex gap-2">
        <label className="sr-only" htmlFor="taxId">CPF ou CNPJ</label>
        <input id="taxId" name="taxId" className="input" inputMode="numeric" placeholder="CPF ou CNPJ" defaultValue={current ? formatTaxId(current) : ""} required />
        <SubmitButton className="btn shrink-0" pending="Salvando…">Salvar</SubmitButton>
      </div>
    </ActionForm>
  );
}

export function PixKeyForm({ type, value }: { type: string | null; value: string | null }) {
  return (
    <ActionForm action={savePixKeyAction} className="flex flex-col gap-2">
      {type && value && <p className="text-sm">Chave atual: <b>{PIX_TYPES[type as keyof typeof PIX_TYPES]} · {maskPixKey(type, value)}</b></p>}
      <div className="grid grid-cols-[8.5rem_1fr_auto] gap-2">
        <label className="sr-only" htmlFor="pixKeyType">Tipo da chave</label>
        <select id="pixKeyType" name="pixKeyType" className="input" defaultValue={type ?? "CPF"}>
          {Object.entries(PIX_TYPES).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
        </select>
        <label className="sr-only" htmlFor="pixKey">Chave Pix</label>
        <input id="pixKey" name="pixKey" className="input" placeholder="Sua chave Pix" required autoComplete="off" />
        <SubmitButton className="btn" pending="Salvando…">{value ? "Trocar chave" : "Salvar chave"}</SubmitButton>
      </div>
      <p className="text-xs text-mute">A chave precisa estar no seu nome (CPF ou CNPJ da sua conta).</p>
    </ActionForm>
  );
}
