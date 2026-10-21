// ============================================================
// TELEGRAM (canais): não tem "login" para isso. O jeito oficial é pelo robô (Bot API):
// 1. O criador adiciona o robô da Influ (TELEGRAM_BOT_USERNAME) como ADMINISTRADOR do canal.
// 2. Clica em "Verificar": conferimos que o robô é admin (só um admin do canal consegue fazer isso)
//    e lemos o número de inscritos. Selo ✓ verificado; a tarefa diária atualiza o número.
// O robô só precisa da permissão mínima; ele não posta nada.
// ============================================================
import "server-only";
import { and, eq } from "drizzle-orm";
import { db, socialAccounts } from "@/db";
import { DealError } from "./deals";

const T = process.env.SOCIAL_TEST_BASE?.replace(/\/$/, "");
export const telegramEnabled = () => Boolean(process.env.TELEGRAM_BOT_TOKEN && process.env.TELEGRAM_BOT_USERNAME);
export const botUsername = () => (process.env.TELEGRAM_BOT_USERNAME ?? "").replace(/^@/, "");

async function call(method: string, params: Record<string, string>) {
  const base = T ? `${T}/telegram` : `https://api.telegram.org/bot${process.env.TELEGRAM_BOT_TOKEN}`;
  const r = await fetch(`${base}/${method}?${new URLSearchParams(params)}`, { signal: AbortSignal.timeout(15000), cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!j.ok) throw new DealError(j.description?.includes("chat not found") ? "Canal não encontrado. Confira o @ (o canal precisa ser público)." : `O Telegram recusou: ${j.description ?? r.status}`);
  return j.result;
}

/** Confere que o robô é admin do canal e lê os inscritos */
async function read(chat: string) {
  const c = await call("getChat", { chat_id: chat });
  if (c.type !== "channel" && c.type !== "supergroup") throw new DealError("Isso não é um canal ou grupo público do Telegram.");
  const admins = (await call("getChatAdministrators", { chat_id: String(c.id) }).catch(() => [])) as { user: { username?: string } }[];
  if (!admins.some((a) => a.user.username?.toLowerCase() === botUsername().toLowerCase()))
    throw new DealError(`Adicione @${botUsername()} como administrador do canal e tente de novo.`);
  const n = Number(await call("getChatMemberCount", { chat_id: String(c.id) }));
  return { id: String(c.id), handle: c.username ? `@${c.username}` : c.title, url: c.username ? `https://t.me/${c.username}` : null, followers: n };
}

export async function verifyChannel(userId: string, channelRaw: string) {
  if (!telegramEnabled()) throw new DealError("A conexão com o Telegram ainda não está ativa.");
  const handle = channelRaw.trim().replace(/^https?:\/\/t\.me\//, "").replace(/^@/, "");
  if (!/^[A-Za-z0-9_]{4,64}$/.test(handle)) throw new DealError("Informe o @ do canal (ex.: @meucanal).");
  const r = await read(`@${handle}`);
  const [other] = await db.select({ userId: socialAccounts.userId }).from(socialAccounts).where(and(eq(socialAccounts.platform, "TELEGRAM"), eq(socialAccounts.providerUserId, r.id)));
  if (other && other.userId !== userId) throw new DealError("Esse canal já está ligado a outro perfil da Influ.");
  const values = { handle: r.handle, url: r.url, followers: r.followers, verified: true, providerUserId: r.id, verifiedAt: new Date(), lastSyncAt: new Date(), syncError: null, accessToken: null };
  await db.insert(socialAccounts).values({ userId, platform: "TELEGRAM", ...values })
    .onConflictDoUpdate({ target: [socialAccounts.userId, socialAccounts.platform], set: values });
  const { recomputeProfile } = await import("./social-connect");
  await recomputeProfile(userId);
  return r;
}

/** Tarefa diária: atualiza os inscritos dos canais verificados */
export async function syncTelegram(row: typeof socialAccounts.$inferSelect) {
  if (!telegramEnabled() || !row.providerUserId) return;
  try {
    const n = Number(await call("getChatMemberCount", { chat_id: row.providerUserId }));
    await db.update(socialAccounts).set({ followers: n, lastSyncAt: new Date(), syncError: null }).where(eq(socialAccounts.id, row.id));
  } catch (e) {
    await db.update(socialAccounts).set({ syncError: (e as Error).message.slice(0, 200), lastSyncAt: new Date() }).where(eq(socialAccounts.id, row.id));
  }
  const { recomputeProfile } = await import("./social-connect");
  await recomputeProfile(row.userId);
}
