// ASAAS FALSO para os testes (não sai nada para a internet).
// Imita só o que a Influ usa: clientes, cobranças, QR Code Pix, transferências e o envio de webhooks.
// Uso: node tests/e2e/fake_asaas.mjs   (porta 4010; APP_WEBHOOK_URL e WEBHOOK_TOKEN por variável)
// Rotas de controle do teste:
//   POST /__pay/:id?webhook=0|1         marca a cobrança como paga (e manda o aviso, se webhook=1)
//   POST /__transfer/:id?status=DONE|FAILED&webhook=1
//   POST /__resend/:eventId             reenvia um aviso já enviado (testa idempotência)
//   GET  /__state                       tudo o que foi criado
import http from "node:http";

const PORT = Number(process.env.FAKE_ASAAS_PORT ?? 4010);
const KEY = process.env.FAKE_ASAAS_KEY ?? "$aact_hmlg_fake";
const HOOK = process.env.APP_WEBHOOK_URL ?? "http://127.0.0.1:3001/api/webhooks/asaas";
const TOKEN = process.env.WEBHOOK_TOKEN ?? "token-de-teste";
// PNG 1x1 (o suficiente para a tela mostrar "um QR")
const PNG = "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=";

const db = { customers: {}, payments: {}, transfers: {}, events: {} };
let seq = 1000;
const RUN = Date.now().toString(36); // ids únicos entre execuções (como no Asaas de verdade)
const nid = (p) => `${p}_${RUN}${++seq}`;

async function sendHook(event, key, obj) {
  const id = nid("evt");
  const body = { id, event, dateCreated: new Date().toISOString(), [key]: obj };
  db.events[id] = body;
  const r = await fetch(HOOK, { method: "POST", headers: { "Content-Type": "application/json", "asaas-access-token": TOKEN }, body: JSON.stringify(body) })
    .then((r) => r.status).catch((e) => String(e));
  return { id, status: r };
}

const json = (res, code, data) => { res.writeHead(code, { "Content-Type": "application/json" }); res.end(JSON.stringify(data)); };

http.createServer(async (req, res) => {
  const url = new URL(req.url, "http://x");
  const p = url.pathname;
  let body = "";
  for await (const c of req) body += c;
  const data = body ? JSON.parse(body) : {};

  // ---- controle do teste
  if (p === "/__state") return json(res, 200, db);
  let m;
  if ((m = p.match(/^\/__pay\/(.+)$/))) {
    const pay = db.payments[m[1]]; if (!pay) return json(res, 404, {});
    pay.status = "RECEIVED"; pay.paymentDate = new Date().toISOString().slice(0, 10);
    const hook = url.searchParams.get("webhook") !== "0" ? await sendHook("PAYMENT_RECEIVED", "payment", pay) : null;
    return json(res, 200, { pay, hook });
  }
  if ((m = p.match(/^\/__transfer\/(.+)$/))) {
    const t = db.transfers[m[1]]; if (!t) return json(res, 404, {});
    t.status = url.searchParams.get("status") ?? "DONE";
    if (t.status === "FAILED") t.failReason = "Chave Pix não encontrada";
    const hook = url.searchParams.get("webhook") !== "0" ? await sendHook(`TRANSFER_${t.status === "DONE" ? "DONE" : t.status}`, "transfer", t) : null;
    return json(res, 200, { t, hook });
  }
  if ((m = p.match(/^\/__resend\/(.+)$/))) {
    const ev = db.events[m[1]]; if (!ev) return json(res, 404, {});
    const r = await fetch(HOOK, { method: "POST", headers: { "Content-Type": "application/json", "asaas-access-token": TOKEN }, body: JSON.stringify(ev) });
    return json(res, 200, { status: r.status, body: await r.json() });
  }

  // ---- API "de verdade"
  if (req.headers["access_token"] !== KEY) return json(res, 401, { errors: [{ code: "invalid_access_token", description: "Chave de API inválida" }] });
  if (!req.headers["user-agent"]) return json(res, 400, { errors: [{ description: "User-Agent obrigatório" }] });

  if (p === "/v3/finance/balance") return json(res, 200, { balance: 1234.5 });
  if (req.method === "POST" && p === "/v3/customers") {
    if (!data.cpfCnpj) return json(res, 400, { errors: [{ description: "CPF/CNPJ obrigatório" }] });
    const c = { id: nid("cus"), ...data }; db.customers[c.id] = c; return json(res, 200, c);
  }
  if (req.method === "POST" && p === "/v3/payments") {
    if (!db.customers[data.customer]) return json(res, 400, { errors: [{ description: "Cliente inexistente" }] });
    if (data.value < 5) return json(res, 400, { errors: [{ description: "O valor mínimo é R$ 5,00" }] });
    const id = nid("pay");
    const pay = { id, status: "PENDING", value: data.value, netValue: Math.round(data.value * 0.99 * 100) / 100, billingType: data.billingType, dueDate: data.dueDate,
      description: data.description, externalReference: data.externalReference, invoiceUrl: `http://127.0.0.1:${PORT}/i/${id}` };
    db.payments[id] = pay; return json(res, 200, pay);
  }
  if ((m = p.match(/^\/v3\/payments\/([^/]+)\/pixQrCode$/))) return json(res, 200, { encodedImage: PNG, payload: `00020126FAKEPIX${m[1]}5204000053039865802BR6304ABCD`, expirationDate: "2030-01-01 23:59:59" });
  if ((m = p.match(/^\/v3\/payments\/([^/]+)$/))) {
    const pay = db.payments[m[1]]; if (!pay) return json(res, 404, { errors: [{ description: "Cobrança não encontrada" }] });
    if (req.method === "DELETE") { pay.status = "DELETED"; return json(res, 200, { deleted: true, id: pay.id }); }
    return json(res, 200, pay);
  }
  if (req.method === "POST" && p === "/v3/transfers") {
    if (!data.pixAddressKey) return json(res, 400, { errors: [{ description: "Chave Pix obrigatória" }] });
    const t = { id: nid("tra"), status: "PENDING", ...data }; db.transfers[t.id] = t; return json(res, 200, t);
  }
  if ((m = p.match(/^\/v3\/transfers\/([^/]+)$/))) return db.transfers[m[1]] ? json(res, 200, db.transfers[m[1]]) : json(res, 404, {});
  json(res, 404, { errors: [{ description: `rota falsa não implementada: ${req.method} ${p}` }] });
}).listen(PORT, () => console.log(`Asaas falso em http://127.0.0.1:${PORT}`));
