// HISTÓRICO DA PROPOSTA (tela "Progresso" do Figma): linha do tempo vertical da parceria.
import Link from "next/link";
import { notFound } from "next/navigation";
import { eq, sql } from "drizzle-orm";
import { db, messages } from "@/db";
import { requireUser } from "@/lib/auth";
import { loadDeal } from "@/lib/deals";
import { AUTO_RELEASE_DAYS, brl, dateBR, dealPrice } from "@/lib/constants";

export const metadata = { title: "Histórico da proposta" };

export default async function Historico({ params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const me = await requireUser();
  const d = await loadDeal(id, me);
  if (!d) notFound();
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(messages).where(eq(messages.dealId, d.id));
  const late = d.deadline && !d.deliveredAt && d.deadline < new Date() && ["EM_EXECUCAO", "AGUARDANDO_PAGAMENTO"].includes(d.status);
  const signed = d.brandSignedAt && d.influencerSignedAt;
  const steps: { icon: string; title: string; text: string; at?: Date | null; done: boolean; warn?: boolean }[] = [
    { icon: "🎬", title: "Solicitação de proposta", text: `"${d.title}" — ${dealPrice(d)}`, at: d.createdAt, done: true },
    { icon: "💬", title: "Discussão dos detalhes", text: `${n} mensagens trocadas entre as partes`, done: n > 1 },
    { icon: "⏳", title: "Acertamento de prazo e valores", text: d.contractHash ? "Contrato gerado a partir do que foi combinado" : "Ainda em negociação", done: !!d.contractHash },
    { icon: "✍️", title: "Proposta aceita por ambas as partes", text: signed ? "Contrato assinado pelas duas partes" : "Aguardando assinaturas", at: signed ? (d.brandSignedAt! > d.influencerSignedAt! ? d.brandSignedAt : d.influencerSignedAt) : null, done: !!signed },
    { icon: "💰", title: "Pagamento efetuado! Esperando a entrega", text: "O pagamento está guardado conosco. Se o acordo for cancelado, o valor é devolvido.", at: d.paidAt, done: !!d.paidAt },
    { icon: "🛠️", title: "Anúncio sendo feito…", text: d.deadline ? `Prazo combinado: ${dateBR(d.deadline)}` : "Atenção às dúvidas da marca e ao prazo", done: !!d.paidAt },
    ...(late ? [{ icon: "⏰", title: "Tempo esgotado!", text: "O prazo passou sem entrega. Combine um novo prazo no chat ou a marca pode cancelar.", done: true, warn: true }] : []),
    { icon: "📦", title: "Entrega enviada", text: d.deliveredAt ? `A marca tem ${AUTO_RELEASE_DAYS} dias para aprovar` : "Aguardando a publicação", at: d.deliveredAt, done: !!d.deliveredAt },
    { icon: "🤝", title: "Parabéns! Proposta finalizada", text: "Ambas as partes confirmaram que o acordo foi cumprido", at: d.completedAt, done: d.status === "CONCLUIDA" },
    { icon: "🧾", title: "Pagamento liberado. Muito obrigado!", text: "Valor transferido para a carteira do influenciador", at: d.completedAt, done: d.status === "CONCLUIDA" },
  ];
  if (d.status === "CANCELADA") steps.push({ icon: "🚫", title: "Parceria cancelada", text: d.escrowAmount ? "Valor estornado" : "Nenhum valor ficou retido", done: true, warn: true });
  if (d.status === "DISPUTA") steps.splice(steps.length - 2, 0, { icon: "⚖️", title: "Em disputa", text: d.disputeReason ?? "A equipe Influ está analisando", done: true, warn: true });

  return (
    <div className="mx-auto max-w-lg">
      <Link href={`/parcerias/${d.id}`} className="text-sm text-mute hover:text-ink">← Voltar para a conversa</Link>
      <h1 className="mt-2 text-[1.7rem] text-brand-deep">Histórico da proposta</h1>
      <p className="text-sm text-mute">{d.title}</p>
      <ol className="relative mt-6 rounded-3xl bg-brand-soft/70 p-6">
        {steps.map((s, i) => (
          <li key={i} className="relative flex gap-4 pb-8 last:pb-0">
            {i < steps.length - 1 && <span aria-hidden className={`absolute left-[27px] top-14 h-[calc(100%-3.5rem)] w-0.5 ${s.done && steps[i + 1].done ? "bg-brand" : "border-l-2 border-dotted border-mute/40 bg-transparent"}`} />}
            <span className={`relative grid size-14 shrink-0 place-items-center rounded-2xl text-2xl ${s.warn ? "bg-alert-soft" : s.done ? "bg-white shadow" : "bg-white/50 opacity-50 grayscale"}`}>{s.icon}</span>
            <div className={s.done ? "" : "opacity-55"}>
              <p className={`font-extrabold ${s.warn ? "text-alert" : ""}`}>{s.title}</p>
              <p className="text-sm text-ink-soft">{s.text}</p>
              {s.at && <p className="mt-0.5 text-xs text-mute">{dateBR(s.at, true)}</p>}
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
