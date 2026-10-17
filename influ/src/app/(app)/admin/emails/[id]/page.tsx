import Link from "next/link";
import { notFound } from "next/navigation";
import { eq } from "drizzle-orm";
import { db, emailOutbox } from "@/db";
import { requireUser } from "@/lib/auth";
import { dateBR } from "@/lib/constants";

export default async function EmailPreview({ params }: { params: Promise<{ id: string }> }) {
  await requireUser("ADMIN");
  const { id } = await params;
  const [m] = await db.select().from(emailOutbox).where(eq(emailOutbox.id, id));
  if (!m) notFound();
  return (
    <div className="mx-auto max-w-3xl">
      <Link href="/admin/emails" className="text-sm font-semibold text-brand-deep">← Todos os e-mails</Link>
      <div className="panel mt-3 p-4 text-sm">
        <p><b>Assunto:</b> {m.subject}</p>
        <p><b>Para:</b> {m.to} · <b>Status:</b> {m.status} · {dateBR(m.createdAt, true)}</p>
        {m.error && <p className="mt-1 text-danger">{m.error}</p>}
      </div>
      {/* sandbox: o HTML do e-mail roda isolado, sem scripts e sem acesso ao site */}
      <iframe title="Prévia do e-mail" sandbox="" srcDoc={m.html} className="mt-4 h-[720px] w-full rounded-2xl border border-line bg-white" />
    </div>
  );
}
