// ============================================================
// PAGAMENTOS REAIS (Asaas)
//
// Como o dinheiro anda (modelo do MVP):
//  1. A marca paga uma COBRANÇA (Pix, boleto ou cartão) gerada pelo Asaas.
//  2. Quando o Asaas avisa que caiu (webhook) — ou quando a tela confere sozinha —
//     o valor entra no saldo da marca na Influ e, se a cobrança era de uma parceria,
//     o depósito retido é feito automaticamente (a mesma regra de sempre: payEscrow).
//  3. Na aprovação da entrega, o valor vai para o saldo do influenciador (e da agência).
//  4. O influenciador SACA por Pix: a Influ manda uma transferência do Asaas para a chave dele.
//
// Tudo é idempotente: o mesmo aviso do Asaas pode chegar duas vezes e só é processado uma.
// Sem ASAAS_API_KEY, nada disso é usado e a carteira continua simulada.
// ============================================================
import "server-only";
import { and, desc, eq, gte, inArray, lt, ne, or, sql } from "drizzle-orm";
import { db, users, deals, payments, payouts, providerEvents, transactions } from "@/db";
import type { CurrentUser } from "./auth";
import { asaas, asaasEnabled, AsaasError, PAID_STATUSES, DEAD_STATUSES } from "./asaas";
import { normalizePixKey, onlyDigits, validTaxId, maskPixKey } from "./br-docs";
import { DealError, payEscrow } from "./deals";
import { notify, notifyAdmins } from "./notify";
import { barterFee, brl } from "./constants";

export const paymentsLive = asaasEnabled;
export const MIN_CHARGE = 1000;   // R$ 10
export const MIN_PAYOUT = 5000;   // R$ 50 (evita muitos saques pequenos, que custam tarifa)
export const PAYOUT_FEE = 200;    // R$ 2 por saque extra na mesma semana (o Asaas cobra isso depois de 30 Pix/mês)
export const FREE_PAYOUTS_PER_WEEK = 1;

/** Quantos saques a pessoa já fez nesta semana (segunda a domingo, horário de Brasília) */
export async function payoutsThisWeek(userId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(payouts).where(and(eq(payouts.userId, userId),
    inArray(payouts.status, ["PROCESSANDO", "CONCLUIDO"]),
    sql`${payouts.createdAt} >= date_trunc('week', now() at time zone 'America/Sao_Paulo') at time zone 'America/Sao_Paulo'`));
  return r?.n ?? 0;
}
export async function nextPayoutFee(userId: string) {
  return (await payoutsThisWeek(userId)) >= FREE_PAYOUTS_PER_WEEK ? PAYOUT_FEE : 0;
}

const reais = (cents: number) => Math.round(cents) / 100;
const cents = (reaisValue: number) => Math.round(reaisValue * 100);
const today = (plusDays = 0) => new Date(Date.now() + plusDays * 86400_000).toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
const wrap = async <T,>(fn: () => Promise<T>) => {
  try { return await fn(); } catch (e) { if (e instanceof AsaasError) throw new DealError(e.message); throw e; }
};

/** Valor total que a marca precisa depositar numa parceria (dinheiro + taxa da permuta) */
export function dealTotal(d: { amount: number; paymentType: string; barterValue: number }) {
  return d.amount + (d.paymentType !== "DINHEIRO" ? barterFee(d.barterValue) : 0);
}

// ---------------- dados de quem paga / recebe ----------------
export async function saveTaxId(me: CurrentUser, raw: string) {
  if (!validTaxId(raw)) throw new DealError("CPF ou CNPJ inválido. Confira os números.");
  await db.update(users).set({ taxId: onlyDigits(raw), asaasCustomerId: null }).where(eq(users.id, me.id));
}
export async function savePixKey(me: CurrentUser, type: string, key: string) {
  const r = normalizePixKey(type, key);
  if ("error" in r) throw new DealError(r.error);
  await db.update(users).set({ pixKey: r.key, pixKeyType: type }).where(eq(users.id, me.id));
}

async function customerFor(userId: string) {
  const u = await db.query.users.findFirst({ where: eq(users.id, userId), with: { brand: true, agency: true } });
  if (!u) throw new DealError("Conta não encontrada.");
  if (!u.taxId) throw new DealError("Informe o CPF ou CNPJ de quem vai pagar.");
  if (u.asaasCustomerId) return u.asaasCustomerId;
  const c = await wrap(() => asaas.createCustomer({ name: u.brand?.companyName ?? u.agency?.agencyName ?? u.name, cpfCnpj: u.taxId!, email: u.email, externalReference: `user:${u.id}` }));
  await db.update(users).set({ asaasCustomerId: c.id }).where(eq(users.id, u.id));
  return c.id;
}

// ---------------- cobranças ----------------
/** Cria (ou reaproveita) a cobrança: DEPOSITO de uma parceria ou RECARGA da carteira */
export async function startCharge(me: CurrentUser, opts: { kind: "DEPOSITO"; dealId: string } | { kind: "RECARGA"; value: number }) {
  if (!paymentsLive()) throw new DealError("Pagamentos reais ainda não estão ligados.");
  if (me.role === "ADMIN") throw new DealError("A conta de administrador não faz pagamentos.");
  let value: number, dealId: string | null = null, description: string;
  if (opts.kind === "DEPOSITO") {
    const d = await db.query.deals.findFirst({ where: eq(deals.id, opts.dealId) });
    if (!d || d.brandId !== me.id) throw new DealError("Parceria não encontrada.");
    if (d.status !== "AGUARDANDO_PAGAMENTO") throw new DealError("Esta parceria não está esperando depósito.");
    value = dealTotal(d); dealId = d.id; description = `Influ · depósito protegido: ${d.title}`.slice(0, 500);
    // já existe uma cobrança aberta com o mesmo valor? usa a mesma (evita cobrança duplicada)
    const [open] = await db.select().from(payments).where(and(eq(payments.dealId, d.id), eq(payments.status, "PENDENTE"), eq(payments.value, value)));
    if (open) return open;
  } else {
    value = opts.value; description = "Influ · recarga de saldo";
    if (value < MIN_CHARGE || value > 10_000_000) throw new DealError(`Valor entre ${brl(MIN_CHARGE)} e ${brl(10_000_000)}.`);
  }
  const customer = await customerFor(me.id);
  const rowId = crypto.randomUUID();
  const p = await wrap(() => asaas.createPayment({ customer, value: reais(value), dueDate: today(2), description, externalReference: `influ:${rowId}` }));
  // QR Code Pix na própria tela (se a conta Asaas tiver chave Pix; senão a pessoa paga pelo link)
  const qr = await fetchQr(p.id);
  const [row] = await db.insert(payments).values({
    id: rowId, userId: me.id, dealId, kind: opts.kind, providerId: p.id, value, invoiceUrl: p.invoiceUrl,
    pixPayload: qr?.payload ?? null, pixImage: qr?.encodedImage ?? null, dueDate: p.dueDate,
  }).returning();
  return row;
}

/** QR Code Pix da cobrança. Se falhar (ex.: QR ainda não pronto ou conta sem chave Pix), registra o motivo
 *  em Admin → Erros e a tela tenta de novo sozinha nas próximas atualizações. */
async function fetchQr(providerId: string) {
  try { return await asaas.pixQrCode(providerId); } catch (e) {
    const { logError } = await import("./errors");
    await logError({ source: "server", path: "Asaas pixQrCode", message: `QR Code Pix indisponível (${providerId}): ${(e as Error).message}` }).catch(() => undefined);
    return null;
  }
}

export async function pendingCharges(userId: string, dealId?: string) {
  return db.select().from(payments).where(and(eq(payments.userId, userId), eq(payments.status, "PENDENTE"), dealId ? eq(payments.dealId, dealId) : undefined))
    .orderBy(desc(payments.createdAt)).limit(5);
}
export async function recentCharges(userId: string) {
  return db.select().from(payments).where(eq(payments.userId, userId)).orderBy(desc(payments.createdAt)).limit(10);
}

/** Pagamento confirmado: entra no saldo e, se for de parceria, faz o depósito retido. Seguro contra repetição. */
export async function markPaid(rowId: string) {
  const [row] = await db.update(payments).set({ status: "PAGO", paidAt: new Date() })
    .where(and(eq(payments.id, rowId), ne(payments.status, "PAGO"))).returning();
  if (!row) return false; // já tinha sido processado
  await db.transaction(async (tx) => {
    await tx.update(users).set({ balance: sql`${users.balance} + ${row.value}` }).where(eq(users.id, row.userId));
    await tx.insert(transactions).values({ userId: row.userId, dealId: row.dealId, type: "RECARGA", amount: row.value,
      description: row.kind === "DEPOSITO" ? "Pagamento recebido (Asaas) para o depósito da parceria" : "Recarga recebida (Asaas)" });
  });
  let deposited = false;
  if (row.dealId) {
    const d = await db.query.deals.findFirst({ where: eq(deals.id, row.dealId) });
    const brand = await db.query.users.findFirst({ where: eq(users.id, row.userId), with: { influencer: true, brand: true, agency: true } });
    if (d && brand && d.status === "AGUARDANDO_PAGAMENTO" && brand.balance >= dealTotal(d)) {
      try { await payEscrow(d, brand); deposited = true; } catch (e) { console.error("depósito automático falhou", e); }
    }
  }
  await notify({
    userId: row.userId, kind: "PAGAMENTO", dealId: row.dealId ?? undefined, link: row.dealId ? `/parcerias/${row.dealId}` : "/carteira",
    title: deposited ? "Pagamento confirmado e depósito feito ✅" : "Pagamento confirmado ✅",
    body: deposited ? `${brl(row.value)} recebidos e retidos na parceria.` : `${brl(row.value)} entraram no seu saldo.`,
  });
  return true;
}

async function markDead(rowId: string, status: string) {
  const [row] = await db.update(payments).set({ status }).where(and(eq(payments.id, rowId), eq(payments.status, "PENDENTE"))).returning();
  return !!row;
}

/** Confere no Asaas (para quando o aviso automático ainda não chegou). No máximo a cada 8 segundos por cobrança. */
export async function syncCharge(rowId: string) {
  if (!paymentsLive()) return;
  const [row] = await db.update(payments).set({ checkedAt: new Date() })
    .where(and(eq(payments.id, rowId), eq(payments.status, "PENDENTE"), or(sql`${payments.checkedAt} is null`, lt(payments.checkedAt, new Date(Date.now() - 8000)))))
    .returning();
  if (!row) return;
  if (!row.pixImage) {
    const qr = await fetchQr(row.providerId);
    if (qr) await db.update(payments).set({ pixImage: qr.encodedImage, pixPayload: qr.payload }).where(eq(payments.id, row.id));
  }
  const p = await asaas.getPayment(row.providerId).catch(() => null);
  if (!p) return;
  if (PAID_STATUSES.has(p.status)) await markPaid(row.id);
  else if (DEAD_STATUSES[p.status]) await markDead(row.id, DEAD_STATUSES[p.status]);
}
export async function syncPending(userId: string, dealId?: string) {
  for (const r of await pendingCharges(userId, dealId)) await syncCharge(r.id);
}

/** Cancela uma cobrança que a pessoa desistiu de pagar */
export async function cancelCharge(me: CurrentUser, rowId: string) {
  const [row] = await db.select().from(payments).where(and(eq(payments.id, rowId), eq(payments.userId, me.id), eq(payments.status, "PENDENTE")));
  if (!row) throw new DealError("Cobrança não encontrada.");
  await syncCharge(row.id);
  await wrap(() => asaas.deletePayment(row.providerId));
  await markDead(row.id, "CANCELADO");
}

// ---------------- saques (Pix) ----------------
async function refundPayout(payoutId: string, reason: string, status: "FALHOU" | "CANCELADO") {
  const [p] = await db.update(payouts).set({ status, failReason: reason.slice(0, 300), doneAt: new Date() })
    .where(and(eq(payouts.id, payoutId), eq(payouts.status, "PROCESSANDO"))).returning();
  if (!p) return;
  await db.transaction(async (tx) => {
    await tx.update(users).set({ balance: sql`${users.balance} + ${p.value}` }).where(eq(users.id, p.userId));
    await tx.insert(transactions).values({ userId: p.userId, type: "ESTORNO", amount: p.value, description: `Saque não concluído, valor devolvido ao saldo (${reason})`.slice(0, 300) });
    if (p.fee) await tx.insert(transactions).values({ userId: null, type: "TAXA", amount: -p.fee, description: "Tarifa de saque devolvida (saque não concluído)" });
  });
  await notify({ userId: p.userId, kind: "PAGAMENTO", link: "/carteira", title: "Saque não concluído", body: `${brl(p.value)} voltaram para o seu saldo. Confira sua chave Pix.` });
}
async function finishPayout(payoutId: string) {
  const [p] = await db.update(payouts).set({ status: "CONCLUIDO", doneAt: new Date() })
    .where(and(eq(payouts.id, payoutId), eq(payouts.status, "PROCESSANDO"))).returning();
  if (p) await notify({ userId: p.userId, kind: "RECEBIDO", link: "/carteira", title: "Saque enviado 💸", body: `${brl(p.value)} enviados para a sua chave Pix.` });
}

export async function requestPayout(me: CurrentUser, value: number) {
  if (!paymentsLive()) throw new DealError("Pagamentos reais ainda não estão ligados.");
  const u = await db.query.users.findFirst({ where: eq(users.id, me.id) });
  if (!u?.pixKey || !u.pixKeyType) throw new DealError("Cadastre sua chave Pix antes de sacar.");
  if (value < MIN_PAYOUT) throw new DealError(`Saque mínimo de ${brl(MIN_PAYOUT)}.`);
  const fee = await nextPayoutFee(me.id);
  // reserva o valor ANTES de pedir ao Asaas (assim ninguém saca o mesmo saldo duas vezes)
  const payoutId = crypto.randomUUID();
  await db.transaction(async (tx) => {
    const ok = await tx.update(users).set({ balance: sql`${users.balance} - ${value}` })
      .where(and(eq(users.id, me.id), gte(users.balance, value))).returning({ id: users.id });
    if (!ok.length) throw new DealError("Saldo insuficiente.");
    await tx.insert(payouts).values({ id: payoutId, userId: me.id, value, fee, pixKey: u.pixKey!, pixKeyType: u.pixKeyType! });
    await tx.insert(transactions).values({ userId: me.id, type: "SAQUE", amount: -value,
      description: `Saque Pix para ${maskPixKey(u.pixKeyType!, u.pixKey!)}${fee ? ` (inclui tarifa de ${brl(fee)} por saque extra na semana)` : ""}` });
    if (fee) await tx.insert(transactions).values({ userId: null, type: "TAXA", amount: fee, description: "Tarifa de saque extra" });
  });
  try {
    const t = await asaas.createPixTransfer({ value: reais(value - fee), pixAddressKey: u.pixKey, pixAddressKeyType: u.pixKeyType, description: "Influ · saque", externalReference: `influ-payout:${payoutId}` });
    await db.update(payouts).set({ providerId: t.id }).where(eq(payouts.id, payoutId));
    if (t.status === "DONE") await finishPayout(payoutId);
    else if (t.status === "FAILED" || t.status === "CANCELLED") await refundPayout(payoutId, t.failReason ?? "recusado pelo banco", t.status === "FAILED" ? "FALHOU" : "CANCELADO");
  } catch (e) {
    await refundPayout(payoutId, e instanceof AsaasError ? e.message : "erro no provedor", "FALHOU");
    throw new DealError(e instanceof AsaasError ? `Não foi possível sacar: ${e.message}` : "Não foi possível sacar agora. O valor voltou para o seu saldo.");
  }
  return payoutId;
}

export async function syncPayouts(userId: string) {
  if (!paymentsLive()) return;
  const open = await db.select().from(payouts).where(and(eq(payouts.userId, userId), eq(payouts.status, "PROCESSANDO"),
    or(sql`${payouts.checkedAt} is null`, lt(payouts.checkedAt, new Date(Date.now() - 8000))))).limit(5);
  for (const p of open) {
    await db.update(payouts).set({ checkedAt: new Date() }).where(eq(payouts.id, p.id));
    if (!p.providerId) continue;
    const t = await asaas.getTransfer(p.providerId).catch(() => null);
    if (t?.status === "DONE") await finishPayout(p.id);
    else if (t?.status === "FAILED" || t?.status === "CANCELLED") await refundPayout(p.id, t.failReason ?? "recusado pelo banco", t.status === "FAILED" ? "FALHOU" : "CANCELADO");
  }
}
export async function recentPayouts(userId: string) {
  return db.select().from(payouts).where(eq(payouts.userId, userId)).orderBy(desc(payouts.createdAt)).limit(10);
}

// ---------------- avisos do Asaas (webhook) ----------------
type WebhookBody = {
  id?: string; event?: string;
  payment?: { id: string; status: string; externalReference?: string | null };
  transfer?: { id: string; status: string; failReason?: string | null; externalReference?: string | null };
};

export async function handleWebhook(body: WebhookBody) {
  if (!body.event) return "ignorado";
  // idempotência: cada aviso tem um id; se já vimos, não fazemos nada de novo
  if (body.id) {
    const ins = await db.insert(providerEvents).values({ id: body.id, event: body.event }).onConflictDoNothing().returning();
    if (!ins.length) return "repetido";
  }
  if (body.payment) {
    const ref = body.payment.externalReference?.startsWith("influ:") ? body.payment.externalReference.slice(6) : null;
    const [row] = await db.select().from(payments).where(ref ? eq(payments.id, ref) : eq(payments.providerId, body.payment.id));
    if (!row) return "cobrança desconhecida";
    if (PAID_STATUSES.has(body.payment.status) || body.event === "PAYMENT_RECEIVED" || body.event === "PAYMENT_CONFIRMED") { await markPaid(row.id); return "pago"; }
    if (["PAYMENT_REFUNDED", "PAYMENT_CHARGEBACK_REQUESTED", "PAYMENT_CHARGEBACK_DISPUTE"].includes(body.event) && row.status === "PAGO") {
      await db.update(payments).set({ status: "ESTORNADO" }).where(eq(payments.id, row.id));
      // dinheiro que já entrou e foi devolvido/contestado: o admin decide o que fazer com o saldo
      await notifyAdmins({ kind: "DISPUTA", link: "/admin", title: "⚠️ Pagamento estornado/contestado no Asaas", body: `${brl(row.value)} · cobrança ${row.providerId}. Revise o saldo da conta.` });
      return "estorno";
    }
    if (DEAD_STATUSES[body.payment.status]) { await markDead(row.id, DEAD_STATUSES[body.payment.status]); return "encerrada"; }
    return "ok";
  }
  if (body.transfer) {
    const ref = body.transfer.externalReference?.startsWith("influ-payout:") ? body.transfer.externalReference.slice(13) : null;
    const [p] = await db.select().from(payouts).where(ref ? eq(payouts.id, ref) : eq(payouts.providerId, body.transfer.id));
    if (!p) return "saque desconhecido";
    if (body.event === "TRANSFER_DONE" || body.transfer.status === "DONE") await finishPayout(p.id);
    else if (body.event === "TRANSFER_FAILED" || body.event === "TRANSFER_CANCELLED")
      await refundPayout(p.id, body.transfer.failReason ?? "recusado pelo banco", body.event === "TRANSFER_FAILED" ? "FALHOU" : "CANCELADO");
    return "ok";
  }
  return "ignorado";
}

/** Validação de saque (mecanismo de segurança do Asaas): só aprovamos transferências que a própria Influ pediu */
export async function approveOutgoing(body: { type?: string; transfer?: { id?: string; value?: number; externalReference?: string | null } }) {
  if (body.type !== "TRANSFER" || !body.transfer) return { status: "REFUSED", refuseReason: "Operação não reconhecida pela Influ." };
  const t = body.transfer;
  const ref = t.externalReference?.startsWith("influ-payout:") ? t.externalReference.slice(13) : null;
  const [p] = await db.select().from(payouts).where(and(
    ref ? eq(payouts.id, ref) : eq(payouts.providerId, t.id ?? "-"), inArray(payouts.status, ["PROCESSANDO"])));
  if (!p || (t.value !== undefined && cents(t.value) !== p.value - p.fee)) return { status: "REFUSED", refuseReason: "Saque não encontrado ou valor diferente." };
  return { status: "APPROVED" };
}
