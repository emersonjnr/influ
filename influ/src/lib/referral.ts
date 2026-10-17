// ============================================================
// Indique e ganhe
//  - Cada conta tem um código (ex.: LARI-7K2P). O link é /cadastro?ref=LARI-7K2P
//  - Quem chega indicado ganha +5 candidaturas extras no cadastro.
//  - Quem indicou ganha +10 quando o indicado CONCLUI a primeira parceria
//    (bônus por cadastro vazio seria convite para fraude; por parceria real, não).
// ============================================================
import "server-only";
import { randomBytes } from "crypto";
import { and, eq, isNull, isNotNull, sql } from "drizzle-orm";
import { db, users } from "@/db";
import { notify } from "./notify";

export const REFERRAL_WELCOME = 5;   // para quem chega
export const REFERRAL_REWARD = 10;   // para quem indicou, após a 1ª parceria concluída do indicado

const A = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";
function makeCode(name: string) {
  const base = name.normalize("NFD").replace(/[^A-Za-z]/g, "").toUpperCase().slice(0, 6) || "INFLU";
  return `${base}-${Array.from(randomBytes(4), (b) => A[b % A.length]).join("")}`;
}

/** Garante que o usuário tem um código (contas antigas ganham na primeira visita à página) */
export async function ensureReferralCode(userId: string, name: string) {
  const [u] = await db.select({ code: users.referralCode }).from(users).where(eq(users.id, userId));
  if (u?.code) return u.code;
  for (let i = 0; i < 5; i++) {
    const code = makeCode(name);
    const ok = await db.update(users).set({ referralCode: code }).where(and(eq(users.id, userId), isNull(users.referralCode))).returning({ c: users.referralCode }).catch(() => []);
    if (ok.length) return code;
  }
  throw new Error("Não foi possível gerar o código de indicação.");
}

export async function findReferrer(code: string) {
  if (!code) return null;
  const [u] = await db.select({ id: users.id, name: users.name }).from(users).where(eq(users.referralCode, code.trim().toUpperCase()));
  return u ?? null;
}

/** Chamado quando uma parceria conclui: se for a 1ª do indicado, premia quem indicou (uma vez só) */
export async function rewardReferrer(userId: string) {
  try {
    const [u] = await db.update(users).set({ referralRewardedAt: new Date() })
      .where(and(eq(users.id, userId), isNotNull(users.referredById), isNull(users.referralRewardedAt)))
      .returning({ referredById: users.referredById, name: users.name });
    if (!u?.referredById) return;
    await db.update(users).set({ extraCredits: sql`${users.extraCredits} + ${REFERRAL_REWARD}` }).where(eq(users.id, u.referredById));
    await notify({ userId: u.referredById, kind: "CONTA", link: "/indique", title: `Você ganhou +${REFERRAL_REWARD} candidaturas extras 🎉`, body: `${u.name}, que você indicou, concluiu a primeira parceria.`,
      email: { subject: `🎉 +${REFERRAL_REWARD} candidaturas extras pela sua indicação`, paragraphs: [`<b>${u.name}</b>, que entrou pelo seu link, acabou de concluir a primeira parceria na Influ.`, `Como agradecimento, você ganhou <b>${REFERRAL_REWARD} candidaturas extras</b>. Continue indicando!`], cta: "Ver minhas indicações" } });
  } catch (e) { console.error("[referral]", e); }
}

export async function referralStats(userId: string) {
  const [r] = await db.select({
    signed: sql<number>`count(*)::int`,
    active: sql<number>`count(*) filter (where ${users.referralRewardedAt} is not null)::int`,
  }).from(users).where(eq(users.referredById, userId));
  return { signed: r?.signed ?? 0, active: r?.active ?? 0, earned: (r?.active ?? 0) * REFERRAL_REWARD };
}
