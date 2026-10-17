// ============================================================
// Rede social do Influ: publicações, curtidas, comentários, compartilhar e seguir.
// Os contadores ficam gravados no próprio post (likesCount...) para o feed
// carregar rápido, e são atualizados junto com cada ação.
// ============================================================
import { visibleUserId } from "./visible";
import "server-only";
import { and, desc, eq, inArray, lt, sql } from "drizzle-orm";
import { db, posts, postLikes, postComments, follows, offers, campaigns } from "@/db";
import { cleanText } from "./moderation";
import { DealError } from "./deals";
import type { CurrentUser } from "./auth";
import { notify } from "./notify";

const profileHref = (u: CurrentUser) => (u.role === "BRAND" ? `/marcas/${u.id}` : `/influenciadores/${u.id}`);
async function postAuthor(postId: string) {
  const [p] = await db.select({ authorId: posts.authorId, text: posts.text }).from(posts).where(eq(posts.id, postId));
  return p;
}

export async function createPost(me: CurrentUser, text: string, imageUrl: string | null, link?: { offerId?: string | null; campaignId?: string | null }) {
  const clean = cleanText(text.trim()).slice(0, 2000);
  if (!clean && !imageUrl) throw new DealError("Escreva algo ou adicione uma imagem.");
  const [p] = await db.insert(posts).values({
    authorId: me.id, text: clean, imageUrl, offerId: link?.offerId ?? null, campaignId: link?.campaignId ?? null,
  }).returning();
  return p;
}

export async function deletePost(me: CurrentUser, postId: string) {
  const p = await db.query.posts.findFirst({ where: eq(posts.id, postId) });
  if (p && (p.authorId === me.id || me.role === "ADMIN")) await db.delete(posts).where(eq(posts.id, postId));
}

/** Curtir/descurtir. Retorna o novo estado e o total. */
export async function toggleLike(me: CurrentUser, postId: string) {
  const res = await db.transaction(async (tx) => {
    const removed = await tx.delete(postLikes).where(and(eq(postLikes.postId, postId), eq(postLikes.userId, me.id))).returning();
    if (!removed.length) await tx.insert(postLikes).values({ postId, userId: me.id }).onConflictDoNothing();
    const delta = removed.length ? -1 : 1;
    const [p] = await tx.update(posts).set({ likesCount: sql`greatest(${posts.likesCount} + ${delta}, 0)` })
      .where(eq(posts.id, postId)).returning({ likes: posts.likesCount });
    return { liked: !removed.length, likes: p?.likes ?? 0 };
  });
  if (res.liked) {
    const p = await postAuthor(postId);
    if (p && p.authorId !== me.id)
      await notify({ userId: p.authorId, kind: "CURTIDA", link: "/feed", group: true,
        title: `${me.name} curtiu sua publicação`, body: p.text.slice(0, 80) });
  }
  return res;
}

export async function addComment(me: CurrentUser, postId: string, text: string) {
  const clean = cleanText(text.trim()).slice(0, 600);
  if (!clean) throw new DealError("Comentário vazio.");
  const comment = await db.transaction(async (tx) => {
    const [c] = await tx.insert(postComments).values({ postId, userId: me.id, text: clean }).returning();
    await tx.update(posts).set({ commentsCount: sql`${posts.commentsCount} + 1` }).where(eq(posts.id, postId));
    return c;
  });
  const p = await postAuthor(postId);
  if (p && p.authorId !== me.id)
    await notify({ userId: p.authorId, kind: "COMENTARIO", link: "/feed", group: true,
      title: `${me.name} comentou na sua publicação`, body: clean.slice(0, 120) });
  return comment;
}

export async function listComments(postId: string) {
  return db.query.postComments.findMany({
    where: eq(postComments.postId, postId), orderBy: desc(postComments.createdAt), limit: 50,
    with: { user: { columns: { id: true, name: true, avatarUrl: true, role: true }, with: { brand: { columns: { companyName: true } } } } },
  });
}

export async function sharePost(postId: string) {
  const [p] = await db.update(posts).set({ sharesCount: sql`${posts.sharesCount} + 1` }).where(eq(posts.id, postId)).returning({ shares: posts.sharesCount });
  return p?.shares ?? 0;
}

export async function toggleFollow(me: CurrentUser, targetId: string) {
  if (targetId === me.id) throw new DealError("Você não pode seguir a si mesmo.");
  const removed = await db.delete(follows).where(and(eq(follows.followerId, me.id), eq(follows.followingId, targetId))).returning();
  if (!removed.length) {
    await db.insert(follows).values({ followerId: me.id, followingId: targetId }).onConflictDoNothing();
    await notify({ userId: targetId, kind: "SEGUIDOR", link: profileHref(me), title: `${me.name} começou a seguir você`, body: "Veja o perfil e siga de volta." });
  }
  return !removed.length;
}

export async function followingIds(userId: string) {
  const rows = await db.select({ id: follows.followingId }).from(follows).where(eq(follows.followerId, userId));
  return new Set(rows.map((r) => r.id));
}
export async function followersCount(userId: string) {
  const [r] = await db.select({ n: sql<number>`count(*)::int` }).from(follows).where(eq(follows.followingId, userId));
  return r.n;
}

/** Feed: mais recentes primeiro. `onlyFollowing` mostra só quem a pessoa segue. */
export async function getFeed(me: CurrentUser, opts: { onlyFollowing?: boolean; authorId?: string; before?: Date; limit?: number } = {}) {
  const where = [];
  if (opts.authorId) where.push(eq(posts.authorId, opts.authorId));
  if (opts.onlyFollowing) {
    const ids = [...(await followingIds(me.id)), me.id];
    where.push(inArray(posts.authorId, ids));
  }
  if (opts.before) where.push(lt(posts.createdAt, opts.before));
  where.push(visibleUserId(posts.authorId));
  const rows = await db.query.posts.findMany({
    where: where.length ? and(...where) : undefined, orderBy: desc(posts.createdAt), limit: opts.limit ?? 20,
    with: {
      author: { columns: { id: true, name: true, avatarUrl: true, role: true, city: true, state: true }, with: { brand: { columns: { companyName: true, tier: true } }, influencer: { columns: { handle: true, tier: true } } } },
      comments: { orderBy: desc(postComments.createdAt), limit: 1, with: { user: { columns: { name: true }, with: { brand: { columns: { companyName: true } } } } } },
    },
  });
  if (!rows.length) return [];
  const ids = rows.map((r) => r.id);
  const liked = new Set((await db.select({ p: postLikes.postId }).from(postLikes)
    .where(and(eq(postLikes.userId, me.id), inArray(postLikes.postId, ids)))).map((r) => r.p));
  const following = await followingIds(me.id);
  // serviço/campanha ligados ao post (para o botão "Ver serviço" / "Ver campanha")
  const offerIds = rows.map((r) => r.offerId).filter(Boolean) as string[];
  const campIds = rows.map((r) => r.campaignId).filter(Boolean) as string[];
  const offerMap = new Map((offerIds.length ? await db.select({ id: offers.id, title: offers.title, price: offers.price }).from(offers).where(inArray(offers.id, offerIds)) : []).map((o) => [o.id, o]));
  const campMap = new Map((campIds.length ? await db.select({ id: campaigns.id, title: campaigns.title, budget: campaigns.budget }).from(campaigns).where(inArray(campaigns.id, campIds)) : []).map((c) => [c.id, c]));
  return rows.map((r) => ({
    ...r,
    authorName: r.author.brand?.companyName ?? r.author.name,
    authorRole: r.author.role,
    tier: r.author.influencer?.tier ?? r.author.brand?.tier ?? null,
    likedByMe: liked.has(r.id),
    followingAuthor: following.has(r.authorId),
    lastComment: r.comments[0] ? { name: r.comments[0].user.brand?.companyName ?? r.comments[0].user.name, text: r.comments[0].text } : null,
    offer: r.offerId ? offerMap.get(r.offerId) ?? null : null,
    campaign: r.campaignId ? campMap.get(r.campaignId) ?? null : null,
  }));
}
export type FeedPost = Awaited<ReturnType<typeof getFeed>>[number];

