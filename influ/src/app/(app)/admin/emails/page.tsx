import Link from "next/link";
import { desc, sql } from "drizzle-orm";
import { db, emailOutbox } from "@/db";
import { requireUser } from "@/lib/auth";
import { PageTitle } from "@/components/ui";
import { dateBR } from "@/lib/constants";

export const metadata = { title: "E-mails enviados" };
export const dynamic = "force-dynamic";

const STATUS: Record<string, [string, string]> = {
  ENVIADO: ["Enviado", "bg-jade-soft text-jade"],
  SIMULADO: ["Simulado", "bg-violet-soft text-violet"],
  FALHOU: ["Falhou", "bg-danger-soft text-danger"],
};

export default async function Emails() {
  await requireUser("ADMIN");
  const rows = await db.select({ id: emailOutbox.id, to: emailOutbox.to, subject: emailOutbox.subject, kind: emailOutbox.kind,
    status: emailOutbox.status, error: emailOutbox.error, createdAt: emailOutbox.createdAt }).from(emailOutbox)
    .orderBy(desc(emailOutbox.createdAt)).limit(100);
  const [c] = await db.select({
    total: sql<number>`count(*)::int`, sent: sql<number>`count(*) filter (where status = 'ENVIADO')::int`,
    failed: sql<number>`count(*) filter (where status = 'FALHOU')::int`,
  }).from(emailOutbox);
  const live = !!(process.env.RESEND_API_KEY && process.env.EMAIL_FROM);

  return (
    <div>
      <PageTitle title="Mensagens da plataforma" sub="Tudo o que a Influ mandou por e-mail e WhatsApp. Clique para ver exatamente como chegou."
        action={<Link href="/admin" className="btn btn-ghost btn-sm">← Painel</Link>} />
      <div className="mb-5 flex flex-wrap gap-2 text-sm">
        <span className={`badge ${live ? "bg-jade-soft text-jade" : "bg-violet-soft text-violet"}`}>
          {live ? "● Envio real ligado (Resend)" : "● Modo simulado: configure RESEND_API_KEY para enviar de verdade"}
        </span>
        <span className={`badge ${process.env.WHATSAPP_TOKEN ? "bg-jade-soft text-jade" : "bg-violet-soft text-violet"}`}>{process.env.WHATSAPP_TOKEN ? "● WhatsApp real ligado" : "● WhatsApp simulado"}</span>
        {process.env.EMAIL_REDIRECT_TO && <span className="badge bg-sun/20 text-ink">Tudo redirecionado para {process.env.EMAIL_REDIRECT_TO}</span>}
        <span className="badge bg-brand-soft text-brand-deep">{c.total} no total · {c.sent} enviados · {c.failed} falhas</span>
      </div>
      <div className="panel overflow-hidden">
        {rows.length === 0 && <p className="p-8 text-center text-mute">Nenhum e-mail ainda. Faça uma parceria na demo e eles aparecem aqui.</p>}
        <ul className="divide-y divide-line">
          {rows.map((r) => (
            <li key={r.id}>
              <Link href={`/admin/emails/${r.id}`} className="flex flex-wrap items-center gap-x-4 gap-y-1 p-3 hover:bg-brand-soft">
                <span className={`badge ${STATUS[r.status]?.[1] ?? ""}`}>{STATUS[r.status]?.[0] ?? r.status}</span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate font-semibold">{r.subject}</span>
                  <span className="block truncate text-xs text-mute">para {r.to} · {r.kind}{r.error ? ` · ${r.error}` : ""}</span>
                </span>
                <span className="text-xs text-mute">{dateBR(r.createdAt, true)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </div>
    </div>
  );
}
