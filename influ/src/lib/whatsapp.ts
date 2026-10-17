// ============================================================
// Avisos por WhatsApp (API oficial da Meta — WhatsApp Cloud API)
//
// Regras do WhatsApp para empresas:
//  - só pode mandar para quem DEU CONSENTIMENTO (opt-in) → checkbox no perfil;
//  - mensagens iniciadas pela empresa usam um MODELO (template) aprovado pela Meta.
//    Crie no WhatsApp Manager um modelo, ex.: "influ_aviso", com o texto:
//      "Influ: {{1}}"  (o {{1}} recebe o aviso completo)
//
// Sem as variáveis WHATSAPP_* configuradas → modo SIMULADO: a mensagem só
// aparece na caixa de saída do admin (junto com os e-mails).
// ============================================================
import "server-only";
import { after } from "next/server";
import { eq } from "drizzle-orm";
import { db, users, emailOutbox } from "@/db";

export function normalizePhone(raw: string) {
  const d = raw.replace(/\D/g, "");
  if (!d) return null;
  const full = d.startsWith("55") ? d : `55${d}`;   // Brasil por padrão
  return full.length >= 12 && full.length <= 13 ? full : null; // 55 + DDD + 8/9 dígitos
}

async function deliver(userId: string, text: string, kind: string) {
  const [u] = await db.select({ phone: users.phone, optIn: users.whatsappOptIn }).from(users).where(eq(users.id, userId));
  if (!u?.phone || !u.optIn) return;
  const { WHATSAPP_TOKEN: token, WHATSAPP_PHONE_ID: phoneId } = process.env;
  const template = process.env.WHATSAPP_TEMPLATE || "influ_aviso";
  const version = process.env.WHATSAPP_API_VERSION || "v21.0";
  let status = "SIMULADO", error: string | null = null;
  if (token && phoneId) {
    try {
      const res = await fetch(`https://graph.facebook.com/${version}/${phoneId}/messages`, {
        method: "POST", headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
        body: JSON.stringify({
          messaging_product: "whatsapp", to: u.phone, type: "template",
          template: { name: template, language: { code: "pt_BR" }, components: [{ type: "body", parameters: [{ type: "text", text: text.slice(0, 900) }] }] },
        }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) status = "ENVIADO"; else { status = "FALHOU"; error = `${res.status}: ${(await res.text()).slice(0, 300)}`; }
    } catch (e) { status = "FALHOU"; error = String(e).slice(0, 300); }
  }
  await db.insert(emailOutbox).values({ userId, to: `whatsapp:+${u.phone}`, subject: text.slice(0, 200), html: `<p style="font-family:sans-serif;white-space:pre-wrap">${text.replace(/</g, "&lt;")}</p>`, kind: `WHATSAPP · ${kind}`, status, error });
}

/** Agenda o envio para depois da resposta (não atrasa o clique do usuário) */
export function sendWhatsApp(userId: string, text: string, kind: string) {
  const job = () => deliver(userId, text, kind).catch((e) => console.error("[whatsapp]", e));
  try { after(job); } catch { void job(); }
}
