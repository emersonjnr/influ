// ============================================================
// "Esqueci minha senha"
//
// 1. A pessoa informa o e-mail. Geramos um código aleatório e mandamos
//    um link com ele. No banco guardamos só o HASH (como uma senha):
//    quem vir o banco não consegue usar o link.
// 2. O link vale 1 hora e só pode ser usado uma vez.
// 3. A resposta é sempre a mesma, exista o e-mail ou não — assim ninguém
//    usa essa tela para descobrir quem tem conta na Influ.
// ============================================================
import "server-only";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { and, eq, gt, isNull, sql } from "drizzle-orm";
import { db, passwordResets, users, loginAttempts } from "@/db";
import { appUrl, emailLayout, sendEmail } from "./email";
import { notify } from "./notify";
import { DealError } from "./deals";

const TTL_MINUTES = 60;
const MAX_PER_HOUR = 3;
const hash = (token: string) => createHash("sha256").update(token).digest("hex");

export async function requestReset(emailRaw: string) {
  const email = emailRaw.trim().toLowerCase();
  const [u] = await db.select({ id: users.id, name: users.name, email: users.email }).from(users).where(eq(users.email, email));
  if (!u) return; // não revelamos que a conta não existe

  // limite: no máximo 3 links por hora para o mesmo usuário
  const [recent] = await db.select({ n: sql<number>`count(*)::int` }).from(passwordResets)
    .where(and(eq(passwordResets.userId, u.id), gt(passwordResets.createdAt, new Date(Date.now() - 3600_000))));
  if (recent.n >= MAX_PER_HOUR) return;

  const token = randomBytes(32).toString("base64url");
  await db.insert(passwordResets).values({ userId: u.id, tokenHash: hash(token), expiresAt: new Date(Date.now() + TTL_MINUTES * 60_000) });
  const url = `${appUrl()}/redefinir-senha?token=${token}`;
  sendEmail({
    to: u.email, userId: u.id, kind: "SENHA", subject: "Redefina sua senha da Influ",
    html: emailLayout({
      title: "Vamos criar uma senha nova?",
      paragraphs: [`Oi, ${u.name.split(" ")[0]}! Recebemos um pedido para redefinir a senha da sua conta.`,
        `O link abaixo vale por <b>${TTL_MINUTES} minutos</b> e só pode ser usado uma vez.`],
      cta: { label: "Criar nova senha", url },
      note: "Não foi você? Pode ignorar este e-mail: sua senha continua a mesma.",
    }),
  });
}

/** Confere se o link ainda é válido (para mostrar o formulário ou um aviso) */
export async function findValidReset(token: string) {
  if (!token) return null;
  const [r] = await db.select().from(passwordResets).where(and(
    eq(passwordResets.tokenHash, hash(token)), isNull(passwordResets.usedAt), gt(passwordResets.expiresAt, new Date()),
  ));
  return r ?? null;
}

export async function resetPassword(token: string, password: string) {
  if (password.length < 8) throw new DealError("A senha precisa de pelo menos 8 caracteres.");
  const r = await findValidReset(token);
  if (!r) throw new DealError("Este link expirou ou já foi usado. Peça um novo.");
  const passwordHash = await bcrypt.hash(password, 10);
  const user = await db.transaction(async (tx) => {
    // marca como usado só se ainda não foi (evita usar o mesmo link duas vezes ao mesmo tempo)
    const used = await tx.update(passwordResets).set({ usedAt: new Date() })
      .where(and(eq(passwordResets.id, r.id), isNull(passwordResets.usedAt))).returning({ id: passwordResets.id });
    if (!used.length) throw new DealError("Este link já foi usado. Peça um novo.");
    // invalida qualquer outro link pendente do mesmo usuário
    await tx.update(passwordResets).set({ usedAt: new Date() }).where(and(eq(passwordResets.userId, r.userId), isNull(passwordResets.usedAt)));
    const [u] = await tx.update(users).set({ passwordHash, sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, r.userId)).returning({ id: users.id, role: users.role, email: users.email });
    await tx.delete(loginAttempts).where(eq(loginAttempts.email, u.email)); // destrava o login, se estava bloqueado
    return u;
  });
  await notify({
    userId: user.id, kind: "CONTA", link: "/perfil", title: "Sua senha foi alterada", body: "Se não foi você, fale com o suporte.",
    email: { subject: "Sua senha da Influ foi alterada", paragraphs: ["A senha da sua conta acabou de ser alterada.", "Se foi você, está tudo certo. Se não foi, redefina a senha de novo e fale com a gente."], cta: "Entrar na Influ" },
  });
  return user;
}
