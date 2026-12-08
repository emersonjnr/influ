// CLIENTE DO ASAAS (pagamentos reais: Pix, boleto, cartão e transferências Pix)
// Documentação: https://docs.asaas.com
//
// Variáveis de ambiente:
//   ASAAS_API_KEY        chave de API (sandbox começa com $aact_hmlg_, produção com $aact_prod_)
//   ASAAS_ENV            "sandbox" (padrão) ou "production"
//   ASAAS_WEBHOOK_TOKEN  senha que o Asaas manda no cabeçalho "asaas-access-token" dos avisos
//   ASAAS_BASE_URL       (só para testes) aponta para um Asaas falso
// Sem ASAAS_API_KEY, a Influ continua no modo simulado de sempre.
import "server-only";

export const asaasEnabled = () => Boolean(process.env.ASAAS_API_KEY);
/**
 * Site de verdade (produção fora da demonstração) ainda sem o Asaas ligado: nenhum dinheiro
 * simulado entra ou sai. Dá para criar perfil, conversar e combinar; pagar abre depois.
 * PAYMENTS_CLOSED=1 força esse modo (útil para testar no PC).
 */
export const paymentsClosed = () =>
  process.env.PAYMENTS_CLOSED === "1" ||
  (process.env.VERCEL_ENV === "production" && process.env.DEMO_MODE !== "1" && !asaasEnabled());
export const PAYMENTS_SOON = "Os pagamentos pela Influ abrem em breve. Até lá você já pode montar o perfil, conversar e combinar a parceria.";
export const asaasSandbox = () => (process.env.ASAAS_ENV ?? "sandbox") !== "production";

function baseUrl() {
  if (process.env.ASAAS_BASE_URL) return process.env.ASAAS_BASE_URL.replace(/\/$/, "");
  return asaasSandbox() ? "https://api-sandbox.asaas.com/v3" : "https://api.asaas.com/v3";
}

export class AsaasError extends Error {
  constructor(message: string, public status: number, public detail?: unknown) { super(message); }
}

async function call<T>(method: "GET" | "POST" | "PUT" | "DELETE", path: string, body?: unknown): Promise<T> {
  const key = process.env.ASAAS_API_KEY;
  if (!key) throw new AsaasError("Pagamentos reais não configurados (ASAAS_API_KEY).", 500);
  let res: Response;
  try {
    res = await fetch(baseUrl() + path, {
      method, cache: "no-store", signal: AbortSignal.timeout(15000),
      headers: { "Content-Type": "application/json", "User-Agent": "Influ", access_token: key },
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch (e) {
    throw new AsaasError("Não conseguimos falar com o provedor de pagamentos agora. Tente de novo em instantes.", 503, String(e));
  }
  const text = await res.text();
  const data = text ? JSON.parse(text) : {};
  if (!res.ok) {
    // o Asaas devolve { errors: [{ code, description }] }
    const msg = (data as { errors?: { description: string }[] }).errors?.map((e) => e.description).join(" ") || `Erro ${res.status} no provedor de pagamentos.`;
    throw new AsaasError(msg, res.status, data);
  }
  return data as T;
}

export type AsaasPayment = {
  id: string; status: string; value: number; netValue?: number; billingType: string; invoiceUrl: string;
  dueDate: string; externalReference?: string | null; paymentDate?: string | null; confirmedDate?: string | null;
};
export type AsaasTransfer = { id: string; status: string; value: number; failReason?: string | null; externalReference?: string | null };

export const asaas = {
  createCustomer: (c: { name: string; cpfCnpj: string; email: string; externalReference: string; notificationDisabled?: boolean }) =>
    call<{ id: string }>("POST", "/customers", { ...c, notificationDisabled: c.notificationDisabled ?? true }),
  /** billingType UNDEFINED = a pessoa escolhe Pix, boleto ou cartão na página do Asaas */
  createPayment: (p: { customer: string; value: number; dueDate: string; description: string; externalReference: string; billingType?: "UNDEFINED" | "PIX" | "BOLETO" | "CREDIT_CARD" }) =>
    call<AsaasPayment>("POST", "/payments", { billingType: "UNDEFINED", ...p }),
  getPayment: (id: string) => call<AsaasPayment>("GET", `/payments/${id}`),
  pixQrCode: (id: string) => call<{ encodedImage: string; payload: string; expirationDate: string }>("GET", `/payments/${id}/pixQrCode`),
  deletePayment: (id: string) => call<{ deleted: boolean }>("DELETE", `/payments/${id}`),
  createPixTransfer: (t: { value: number; pixAddressKey: string; pixAddressKeyType: string; description: string; externalReference?: string }) =>
    call<AsaasTransfer>("POST", "/transfers", { operationType: "PIX", ...t }),
  getTransfer: (id: string) => call<AsaasTransfer>("GET", `/transfers/${id}`),
  /** saldo da conta (usado no diagnóstico para testar se a chave funciona) */
  balance: () => call<{ balance: number }>("GET", "/finance/balance"),
  /** só no sandbox: confirma o recebimento em dinheiro (serve para testar sem pagar de verdade) */
  receiveInCash: (id: string, value: number) =>
    call<AsaasPayment>("POST", `/payments/${id}/receiveInCash`, { paymentDate: new Date().toISOString().slice(0, 10), value, notifyCustomer: false }),
};

/** Status do Asaas que significam "dinheiro garantido" */
export const PAID_STATUSES = new Set(["RECEIVED", "CONFIRMED", "RECEIVED_IN_CASH"]);
export const DEAD_STATUSES: Record<string, string> = {
  OVERDUE: "VENCIDO", REFUNDED: "ESTORNADO", REFUND_REQUESTED: "ESTORNADO", CHARGEBACK_REQUESTED: "ESTORNADO", DELETED: "CANCELADO",
};
