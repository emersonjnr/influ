// ============================================================
// Notificações: o "sino" do app + e-mail para os momentos importantes.
//
// Regra de ouro: um aviso NUNCA pode quebrar a ação principal.
// Se o banco de avisos ou o e-mail falhar, a parceria segue normalmente.
// ============================================================
import "server-only";
import { and, eq, isNull, desc, sql, inArray } from "drizzle-orm";
import { db, notifications, users } from "@/db";
import { emailLayout, sendEmail, appUrl, esc } from "./email";

export type NoticeKind =
  | "PROPOSTA" | "MENSAGEM" | "CONTRATO" | "PAGAMENTO" | "ENTREGA" | "RECEBIDO"
  | "DISPUTA" | "CANCELADA" | "AVALIACAO" | "CURTIDA" | "COMENTARIO" | "SEGUIDOR" | "CONTA";

export const NOTICE_ICON: Record<string, string> = {
  PROPOSTA: "🤝", MENSAGEM: "💬", CONTRATO: "📄", PAGAMENTO: "🔒", ENTREGA: "📦", RECEBIDO: "💰",
  DISPUTA: "⚖️", CANCELADA: "🚫", AVALIACAO: "⭐", CURTIDA: "❤️", COMENTARIO: "💭", SEGUIDOR: "👋", CONTA: "✨",
};

type Notice = {
  userId: string;
  kind: NoticeKind;
  title: string;
  body?: string;
  link?: string;
  dealId?: string | null;
  /** agrupa com um aviso igual ainda não lido (ex.: 5 mensagens viram "5 novas mensagens") */
  group?: boolean;
  /** também manda e-mail? (só nos momentos que importam: dinheiro, contrato, proposta) */
  email?: { subject: string; paragraphs: string[]; cta: string; note?: string };
};

export async function notify(n: Notice) {
  try {
    if (n.group) {
      const [open] = await db.select({ id: notifications.id }).from(notifications).where(and(
        eq(notifications.userId, n.userId), eq(notifications.kind, n.kind), isNull(notifications.readAt),
        n.dealId ? eq(notifications.dealId, n.dealId) : isNull(notifications.dealId),
      )).limit(1);
      if (open) {
        // já existe um aviso não lido: só atualiza (e não manda outro e-mail)
        await db.update(notifications).set({
          count: sql`${notifications.count} + 1`, title: n.title, body: n.body ?? "", createdAt: new Date(),
        }).where(eq(notifications.id, open.id));
        return;
      }
    }
    await db.insert(notifications).values({
      userId: n.userId, kind: n.kind, title: n.title, body: n.body ?? "", link: n.link ?? null, dealId: n.dealId ?? null,
    });

    if (n.email) {
      const [u] = await db.select({ email: users.email, name: users.name }).from(users).where(eq(users.id, n.userId));
      if (!u) return;
      const html = emailLayout({
        title: n.email.subject,
        paragraphs: [`Oi, ${esc(u.name.split(" ")[0])}!`, ...n.email.paragraphs],
        cta: { label: n.email.cta, url: appUrl() + (n.link ?? "/painel") },
        note: n.email.note,
      });
      sendEmail({ to: u.email, subject: n.email.subject, html, kind: n.kind, userId: n.userId });
      // os mesmos momentos importantes também vão por WhatsApp, para quem aceitou
      const { sendWhatsApp } = await import("./whatsapp");
      sendWhatsApp(n.userId, `${n.title}${n.body ? ` — ${n.body}` : ""}. Abra: ${appUrl()}${n.link ?? "/painel"}`, n.kind);
    }
  } catch (e) {
    console.error("[notify]", e);
  }
}

/** Avisa todos os administradores (ex.: nova disputa para analisar) */
export async function notifyAdmins(n: Omit<Notice, "userId">) {
  const admins = await db.select({ id: users.id }).from(users).where(eq(users.role, "ADMIN"));
  for (const a of admins) await notify({ ...n, userId: a.id });
}

// ---------------- leitura (para o sino e a página de avisos) ----------------
export async function unreadCount(userId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(notifications)
    .where(and(eq(notifications.userId, userId), isNull(notifications.readAt)));
  return r?.n ?? 0;
}

export async function listNotifications(userId: string, limit = 50) {
  return db.select().from(notifications).where(eq(notifications.userId, userId))
    .orderBy(desc(notifications.createdAt)).limit(limit);
}

export async function markRead(userId: string, ids?: string[]) {
  await db.update(notifications).set({ readAt: new Date() }).where(and(
    eq(notifications.userId, userId), isNull(notifications.readAt),
    ...(ids?.length ? [inArray(notifications.id, ids)] : []),
  ));
}

/** Boas-vindas logo após o cadastro (aviso no sino + e-mail com os próximos passos) */
export async function welcome(userId: string, role: "INFLUENCER" | "BRAND" | "AGENCY") {
  if (role === "AGENCY") {
    return notify({ userId, kind: "CONTA", link: "/agencia", title: "Bem-vindo à Influ! 🎉", body: "Compartilhe o código da agência com o seu time.",
      email: { subject: "Sua agência está na Influ", paragraphs: ["Seu painel já está pronto. Compartilhe o <b>código da agência</b> com seus influenciadores ou convide pelo e-mail.", "Você acompanha as parcerias e o desempenho de todo o time em um só lugar."], cta: "Abrir o painel da agência" } });
  }
  const steps = role === "INFLUENCER"
    ? ["Complete seu perfil com foto, capa e o público de cada rede.", "Cadastre seus <b>serviços</b> com preço e prazo: é o seu \"cardápio\" na vitrine.", "Responda rápido às propostas: marcas preferem quem conversa logo."]
    : ["Complete o perfil da marca com logo e o que você procura.", "Explore a vitrine e contrate um serviço com poucos cliques, ou publique uma <b>campanha</b>.", "Seu pagamento fica retido e só é liberado depois que você aprovar a entrega."];
  await notify({
    userId, kind: "CONTA", link: role === "INFLUENCER" ? "/perfil/servicos" : "/explorar",
    title: "Bem-vindo à Influ! 🎉", body: role === "INFLUENCER" ? "Cadastre seus serviços para aparecer na vitrine." : "Encontre influenciadores do seu nível na vitrine.",
    email: {
      subject: "Bem-vindo à Influ! Seus primeiros passos",
      paragraphs: ["Que bom ter você aqui. Em três passos você já está pronto para fechar a primeira parceria:",
        `<ol style="margin:0;padding-left:20px">${steps.map((s) => `<li style="margin-bottom:6px">${s}</li>`).join("")}</ol>`],
      cta: role === "INFLUENCER" ? "Cadastrar meus serviços" : "Explorar a vitrine",
    },
  });
}
