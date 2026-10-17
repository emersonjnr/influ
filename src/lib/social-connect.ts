// ============================================================
// REDES SOCIAIS CONECTADAS DE VERDADE (OAuth oficial)
//
// O criador clica em "Conectar", faz login na própria rede e autoriza a Influ a LER
// os números públicos da conta. A partir daí os seguidores vêm da API (selo ✓ verificado),
// são atualizados todo dia e o criador não consegue mais "editar" esse número.
//
//  - YouTube:   login Google (escopo youtube.readonly) → inscritos, views, vídeos
//  - Instagram: "Instagram API com login do Instagram" (conta profissional: criador ou empresa)
//  - TikTok:    Login Kit + Display API (escopos user.info.basic, user.info.stats)
//
// Cada rede só aparece quando as chaves do app estão configuradas (veja DEPLOY.md 8.8).
// Os tokens ficam CRIPTOGRAFADOS no banco. Só pedimos permissão de leitura.
// ============================================================
import "server-only";
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "crypto";
import { and, eq, isNotNull, lt, or, sql } from "drizzle-orm";
import { db, socialAccounts, influencerProfiles } from "@/db";
import { appUrl } from "./email";
import { influencerTier } from "./constants";
import { DealError } from "./deals";

export type Provider = "YOUTUBE" | "INSTAGRAM" | "TIKTOK";
type Stats = { providerUserId: string; handle: string; url: string; followers: number; stats: { posts?: number; likes?: number; views?: number; following?: number } };
type Tokens = { access: string; refresh?: string | null; expiresIn?: number | null };

// Em testes, tudo aponta para um servidor falso (SOCIAL_TEST_BASE)
const T = process.env.SOCIAL_TEST_BASE?.replace(/\/$/, "");
const url = (real: string, fake: string) => (T ? `${T}${fake}` : real);

const CFG = {
  YOUTUBE: {
    id: () => process.env.GOOGLE_CLIENT_ID, secret: () => process.env.GOOGLE_CLIENT_SECRET,
    authorize: () => url("https://accounts.google.com/o/oauth2/v2/auth", "/google/auth"),
    token: () => url("https://oauth2.googleapis.com/token", "/google/token"),
    scope: "https://www.googleapis.com/auth/youtube.readonly",
  },
  INSTAGRAM: {
    id: () => process.env.INSTAGRAM_APP_ID, secret: () => process.env.INSTAGRAM_APP_SECRET,
    authorize: () => url("https://www.instagram.com/oauth/authorize", "/instagram/auth"),
    token: () => url("https://api.instagram.com/oauth/access_token", "/instagram/token"),
    scope: "instagram_business_basic",
  },
  TIKTOK: {
    id: () => process.env.TIKTOK_CLIENT_KEY, secret: () => process.env.TIKTOK_CLIENT_SECRET,
    authorize: () => url("https://www.tiktok.com/v2/auth/authorize/", "/tiktok/auth"),
    token: () => url("https://open.tiktokapis.com/v2/oauth/token/", "/tiktok/token"),
    scope: "user.info.basic,user.info.profile,user.info.stats",
  },
} as const;

export const PROVIDERS: Provider[] = ["INSTAGRAM", "TIKTOK", "YOUTUBE"];
export const providerEnabled = (p: Provider) => Boolean(CFG[p].id() && CFG[p].secret());
export const enabledProviders = () => PROVIDERS.filter(providerEnabled);
export const redirectUri = (p: Provider) => `${appUrl()}/api/social/callback/${p.toLowerCase()}`;

// ---------------- criptografia dos tokens ----------------
const key = () => createHash("sha256").update(process.env.SOCIAL_TOKEN_KEY || `${process.env.AUTH_SECRET ?? "dev"}:redes`).digest();
export function seal(plain: string) {
  const iv = randomBytes(12); const c = createCipheriv("aes-256-gcm", key(), iv);
  const enc = Buffer.concat([c.update(plain, "utf8"), c.final()]);
  return `v1:${iv.toString("base64url")}:${c.getAuthTag().toString("base64url")}:${enc.toString("base64url")}`;
}
export function open(sealed: string | null | undefined) {
  if (!sealed) return null;
  try {
    const [, iv, tag, enc] = sealed.split(":");
    const d = createDecipheriv("aes-256-gcm", key(), Buffer.from(iv, "base64url"));
    d.setAuthTag(Buffer.from(tag, "base64url"));
    return Buffer.concat([d.update(Buffer.from(enc, "base64url")), d.final()]).toString("utf8");
  } catch { return null; }
}

// ---------------- passo 1: mandar para o login da rede ----------------
export function authorizeUrl(p: Provider, state: string) {
  const c = CFG[p];
  const q = new URLSearchParams(p === "TIKTOK"
    ? { client_key: c.id()!, scope: c.scope, response_type: "code", redirect_uri: redirectUri(p), state }
    : { client_id: c.id()!, redirect_uri: redirectUri(p), response_type: "code", scope: c.scope, state,
        ...(p === "YOUTUBE" ? { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } : {}) });
  return `${c.authorize()}?${q}`;
}

async function form(u: string, body: Record<string, string>) {
  const r = await fetch(u, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams(body), signal: AbortSignal.timeout(15000) });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || j.error) throw new DealError(`A rede recusou a conexão (${j.error_description ?? j.error?.message ?? j.error ?? r.status}).`);
  return j;
}
async function getJson(u: string, headers: Record<string, string> = {}) {
  const r = await fetch(u, { headers, signal: AbortSignal.timeout(15000), cache: "no-store" });
  const j = await r.json().catch(() => ({}));
  if (!r.ok) throw new DealError(`Não conseguimos ler os dados da rede (${j.error?.message ?? r.status}).`);
  return j;
}

// ---------------- passo 2: trocar o código por tokens ----------------
async function exchange(p: Provider, code: string): Promise<Tokens> {
  const c = CFG[p];
  if (p === "TIKTOK") {
    const j = await form(c.token(), { client_key: c.id()!, client_secret: c.secret()!, code, grant_type: "authorization_code", redirect_uri: redirectUri(p) });
    return { access: j.access_token, refresh: j.refresh_token, expiresIn: j.expires_in };
  }
  if (p === "INSTAGRAM") {
    const short = await form(c.token(), { client_id: c.id()!, client_secret: c.secret()!, grant_type: "authorization_code", redirect_uri: redirectUri(p), code: code.replace(/#_$/, "") });
    // troca o token curto (1h) por um longo (60 dias)
    const long = await getJson(`${url("https://graph.instagram.com/access_token", "/instagram/long")}?${new URLSearchParams({ grant_type: "ig_exchange_token", client_secret: c.secret()!, access_token: short.access_token })}`);
    return { access: long.access_token, expiresIn: long.expires_in };
  }
  const j = await form(c.token(), { client_id: c.id()!, client_secret: c.secret()!, code, grant_type: "authorization_code", redirect_uri: redirectUri(p) });
  return { access: j.access_token, refresh: j.refresh_token, expiresIn: j.expires_in };
}

async function refresh(p: Provider, row: typeof socialAccounts.$inferSelect): Promise<Tokens | null> {
  const c = CFG[p];
  const rt = open(row.refreshToken), at = open(row.accessToken);
  if (p === "INSTAGRAM" && at) {
    const j = await getJson(`${url("https://graph.instagram.com/refresh_access_token", "/instagram/refresh")}?${new URLSearchParams({ grant_type: "ig_refresh_token", access_token: at })}`);
    return { access: j.access_token, expiresIn: j.expires_in };
  }
  if (!rt) return null;
  const j = p === "TIKTOK"
    ? await form(c.token(), { client_key: c.id()!, client_secret: c.secret()!, grant_type: "refresh_token", refresh_token: rt })
    : await form(c.token(), { client_id: c.id()!, client_secret: c.secret()!, grant_type: "refresh_token", refresh_token: rt });
  return { access: j.access_token, refresh: j.refresh_token ?? rt, expiresIn: j.expires_in };
}

// ---------------- passo 3: ler os números ----------------
async function fetchStats(p: Provider, access: string): Promise<Stats> {
  if (p === "YOUTUBE") {
    const j = await getJson(`${url("https://www.googleapis.com/youtube/v3/channels", "/youtube/channels")}?part=snippet,statistics&mine=true`, { Authorization: `Bearer ${access}` });
    const ch = j.items?.[0];
    if (!ch) throw new DealError("Essa conta Google não tem um canal do YouTube.");
    const handle = ch.snippet?.customUrl ? (ch.snippet.customUrl.startsWith("@") ? ch.snippet.customUrl : `@${ch.snippet.customUrl}`) : ch.snippet?.title ?? "canal";
    return { providerUserId: ch.id, handle, url: `https://youtube.com/${ch.snippet?.customUrl ? handle : `channel/${ch.id}`}`,
      followers: Number(ch.statistics?.subscriberCount ?? 0), stats: { views: Number(ch.statistics?.viewCount ?? 0), posts: Number(ch.statistics?.videoCount ?? 0) } };
  }
  if (p === "INSTAGRAM") {
    const j = await getJson(`${url("https://graph.instagram.com/me", "/instagram/me")}?fields=user_id,username,followers_count,follows_count,media_count,account_type&access_token=${encodeURIComponent(access)}`);
    return { providerUserId: String(j.user_id ?? j.id), handle: `@${j.username}`, url: `https://instagram.com/${j.username}`,
      followers: Number(j.followers_count ?? 0), stats: { posts: j.media_count, following: j.follows_count } };
  }
  const j = await getJson(`${url("https://open.tiktokapis.com/v2/user/info/", "/tiktok/me")}?fields=open_id,username,display_name,follower_count,following_count,likes_count,video_count`, { Authorization: `Bearer ${access}` });
  const u = j.data?.user;
  if (!u) throw new DealError("O TikTok não devolveu os dados da conta.");
  const handle = `@${u.username ?? u.display_name}`;
  return { providerUserId: u.open_id, handle, url: `https://tiktok.com/${handle}`, followers: Number(u.follower_count ?? 0),
    stats: { likes: u.likes_count, posts: u.video_count, following: u.following_count } };
}

/** Recalcula seguidores totais, redes e nível do criador a partir das contas */
export async function recomputeProfile(userId: string) {
  const accs = await db.select().from(socialAccounts).where(eq(socialAccounts.userId, userId));
  if (!accs.length) return;
  const total = accs.reduce((a, b) => a + b.followers, 0);
  await db.update(influencerProfiles).set({
    followers: total, tier: influencerTier(total), platforms: accs.map((a) => a.platform),
    socialLinks: Object.fromEntries(accs.filter((a) => a.url).map((a) => [a.platform, a.url!])),
  }).where(eq(influencerProfiles.userId, userId));
}

/** Callback: guarda os tokens (criptografados), lê os números e marca como verificado */
export async function connect(userId: string, p: Provider, code: string) {
  const tokens = await exchange(p, code);
  const s = await fetchStats(p, tokens.access);
  // a mesma conta da rede não pode estar ligada em dois perfis da Influ
  const [other] = await db.select({ userId: socialAccounts.userId }).from(socialAccounts)
    .where(and(eq(socialAccounts.platform, p), eq(socialAccounts.providerUserId, s.providerUserId)));
  if (other && other.userId !== userId) throw new DealError("Essa conta já está conectada a outro perfil da Influ.");
  const values = {
    handle: s.handle, url: s.url, followers: s.followers, stats: s.stats, verified: true, providerUserId: s.providerUserId,
    accessToken: seal(tokens.access), refreshToken: tokens.refresh ? seal(tokens.refresh) : null,
    tokenExpiresAt: tokens.expiresIn ? new Date(Date.now() + tokens.expiresIn * 1000) : null,
    verifiedAt: new Date(), lastSyncAt: new Date(), syncError: null,
  };
  await db.insert(socialAccounts).values({ userId, platform: p, ...values })
    .onConflictDoUpdate({ target: [socialAccounts.userId, socialAccounts.platform], set: values });
  await recomputeProfile(userId);
  return s;
}

/** Atualiza os números de uma conta conectada (renova o token se precisar) */
export async function syncAccount(row: typeof socialAccounts.$inferSelect) {
  const p = row.platform as Provider;
  if (!row.verified || !PROVIDERS.includes(p) || !providerEnabled(p)) return;
  try {
    let access = open(row.accessToken);
    const soon = row.tokenExpiresAt && row.tokenExpiresAt.getTime() - Date.now() < (p === "INSTAGRAM" ? 7 * 86400_000 : 10 * 60_000);
    let patch: Partial<typeof socialAccounts.$inferInsert> = {};
    if (!access || soon) {
      const t = await refresh(p, row);
      if (!t) throw new DealError("A conexão expirou. Conecte de novo.");
      access = t.access;
      patch = { accessToken: seal(t.access), ...(t.refresh ? { refreshToken: seal(t.refresh) } : {}), tokenExpiresAt: t.expiresIn ? new Date(Date.now() + t.expiresIn * 1000) : null };
    }
    const s = await fetchStats(p, access!);
    await db.update(socialAccounts).set({ ...patch, followers: s.followers, stats: s.stats, handle: s.handle, url: s.url, lastSyncAt: new Date(), syncError: null })
      .where(eq(socialAccounts.id, row.id));
  } catch (e) {
    await db.update(socialAccounts).set({ syncError: (e as Error).message.slice(0, 200), lastSyncAt: new Date() }).where(eq(socialAccounts.id, row.id));
  }
  await recomputeProfile(row.userId);
}

/** Tarefa diária: atualiza as contas conectadas há mais de 20 horas (até 200 por vez) */
export async function syncAllDue() {
  const due = await db.select().from(socialAccounts).where(and(eq(socialAccounts.verified, true), isNotNull(socialAccounts.accessToken),
    or(sql`${socialAccounts.lastSyncAt} is null`, lt(socialAccounts.lastSyncAt, new Date(Date.now() - 20 * 3600_000))))).limit(200);
  // 8 de cada vez, para caber no tempo da tarefa diária
  for (let i = 0; i < due.length; i += 8) await Promise.all(due.slice(i, i + 8).map(syncAccount));
  return due.length;
}

/** Desconectar: apaga os tokens e volta a ser "informado pelo criador" */
export async function disconnect(userId: string, p: Provider) {
  await db.update(socialAccounts).set({ verified: false, accessToken: null, refreshToken: null, tokenExpiresAt: null, providerUserId: null, verifiedAt: null, syncError: null })
    .where(and(eq(socialAccounts.userId, userId), eq(socialAccounts.platform, p)));
}
