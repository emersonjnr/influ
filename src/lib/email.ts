// ============================================================
// E-mails do Influ
//
// Todo e-mail passa por aqui e fica registrado na "caixa de saída"
// (tabela email_outbox), visível no painel do admin.
//
//  - Com RESEND_API_KEY + EMAIL_FROM configurados → envia de verdade (Resend).
//  - Sem eles → modo SIMULADO: o e-mail só aparece na caixa de saída.
//  - Contas de demonstração (@influ.app) nunca recebem e-mail de verdade,
//    a não ser que EMAIL_REDIRECT_TO esteja ligado (veja abaixo).
//
// 💡 Demo para investidor: coloque EMAIL_REDIRECT_TO=seu@email.com na Vercel.
//    Todos os e-mails passam a chegar no SEU celular durante a apresentação.
// ============================================================
import "server-only";
import { after } from "next/server";
import { db, emailOutbox } from "@/db";

const DEMO_DOMAIN = "@influ.app";

export function appUrl() {
  if (process.env.APP_URL) return process.env.APP_URL.replace(/\/$/, "");
  // a Vercel informa sozinha o domínio de produção do projeto
  if (process.env.VERCEL_PROJECT_PRODUCTION_URL) return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  return "http://localhost:3000";
}

/** Escapa texto digitado por usuários antes de colocar no HTML (evita injeção de código no e-mail) */
export const esc = (s: string) =>
  s.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");

// ---------------- modelo visual (HTML de e-mail usa tabelas e estilos "inline") ----------------
export function emailLayout(o: { title: string; paragraphs: string[]; cta?: { label: string; url: string }; note?: string }) {
  const p = o.paragraphs.map((t) => `<p style="margin:0 0 14px;font-size:16px;line-height:1.55;color:#3e5559">${t}</p>`).join("");
  const button = o.cta
    ? `<table role="presentation" cellspacing="0" cellpadding="0" style="margin:22px 0 6px"><tr><td style="border-radius:999px;background:#f2295b">
         <a href="${o.cta.url}" style="display:inline-block;padding:14px 28px;font-weight:700;font-size:16px;color:#ffffff;text-decoration:none;border-radius:999px;background:linear-gradient(90deg,#7c3aed,#f2295b 55%,#ff6a13)">${o.cta.label}</a>
       </td></tr></table>`
    : "";
  return `<!doctype html><html lang="pt-BR"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${o.title}</title></head>
<body style="margin:0;padding:0;background:#f4fbfb;font-family:'Plus Jakarta Sans',Segoe UI,Helvetica,Arial,sans-serif">
<table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="background:#f4fbfb;padding:24px 12px"><tr><td align="center">
  <table role="presentation" width="100%" cellspacing="0" cellpadding="0" style="max-width:560px;background:#ffffff;border-radius:24px;overflow:hidden;box-shadow:0 10px 30px rgba(16,39,43,.08)">
    <tr><td bgcolor="#7c3aed" style="padding:26px 28px;background:linear-gradient(120deg,#00b2bd 0%,#7c3aed 45%,#f2295b 80%,#ff6a13 100%)">
      <span style="font-size:30px;font-weight:800;letter-spacing:-1px;color:#ffffff">influ</span>
    </td></tr>
    <tr><td style="padding:28px">
      <h1 style="margin:0 0 16px;font-size:24px;line-height:1.25;color:#10272b">${o.title}</h1>
      ${p}${button}
      ${o.note ? `<p style="margin:18px 0 0;font-size:13px;color:#6e8286">${o.note}</p>` : ""}
    </td></tr>
    <tr><td style="padding:18px 28px;background:#f4fbfb;font-size:12px;color:#6e8286">
      Você recebeu este aviso porque tem uma conta na Influ. Negocie e pague sempre dentro do app: é assim que seu dinheiro fica protegido.
    </td></tr>
  </table>
</td></tr></table></body></html>`;
}

// ---------------- envio ----------------
type Mail = { to: string; subject: string; html: string; kind: string; userId?: string | null };

async function deliver(m: Mail) {
  const key = process.env.RESEND_API_KEY, from = process.env.EMAIL_FROM;
  const redirect = process.env.EMAIL_REDIRECT_TO;
  const isDemo = m.to.endsWith(DEMO_DOMAIN);
  const to = redirect || m.to;
  const subject = redirect ? `[para ${m.to}] ${m.subject}` : m.subject;

  let status = "SIMULADO", error: string | null = null;
  if (key && from && (!isDemo || redirect)) {
    try {
      const res = await fetch("https://api.resend.com/emails", {
        method: "POST",
        headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
        body: JSON.stringify({ from, to: [to], subject, html: m.html }),
        signal: AbortSignal.timeout(8000),
      });
      if (res.ok) status = "ENVIADO";
      else { status = "FALHOU"; error = `${res.status}: ${(await res.text()).slice(0, 300)}`; }
    } catch (e) {
      status = "FALHOU"; error = String(e).slice(0, 300);
    }
  }
  await db.insert(emailOutbox).values({ to: m.to, subject: m.subject, html: m.html, kind: m.kind, status, error, userId: m.userId ?? null });
  if (status === "FALHOU") console.error("[email] falhou", m.kind, error);
}

/**
 * Agenda o envio para DEPOIS que a resposta já foi entregue ao usuário
 * (assim o clique em "Aprovar entrega" não fica esperando o servidor de e-mail).
 */
export function sendEmail(m: Mail) {
  const job = () => deliver(m).catch((e) => console.error("[email]", e));
  try { after(job); } catch { void job(); } // fora de uma requisição (ex.: scripts), envia na hora
}
