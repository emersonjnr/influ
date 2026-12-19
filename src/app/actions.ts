"use server";
// Server Actions: funções que rodam no servidor e são chamadas direto pelos formulários.
// Cada uma valida a entrada, aplica a regra de negócio e devolve { error } ou { ok }.
import bcrypt from "bcryptjs";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { and, eq, sql } from "drizzle-orm";
import { z } from "zod";
import { db, users, agencyProfiles, loginAttempts, influencerProfiles, brandProfiles, campaigns, offers, portfolioItems, socialAccounts, favorites, brandProducts } from "@/db";
import { cleanText } from "@/lib/moderation";
import type { SocialLinks } from "@/db/schema";
import { createSession, destroySession, requireUser, type CurrentUser } from "@/lib/auth";
import { AGE_BANDS, brandTier, influencerTier, NICHES, PLATFORMS, PLATFORM_LABEL, SOCIAL_FIELDS, BOOST_PLANS, VIDEO_FORMATS, brl, SOCIAL_URL, isSeedBy } from "@/lib/constants";
import { saveImage } from "@/lib/media";
import { buyBoost } from "@/lib/boosts";
import * as D from "@/lib/deals";
import * as S from "@/lib/social";
import { generateBriefing, formatDescription } from "@/lib/ai";
import { welcome, markRead } from "@/lib/notify";
import { requestReset, resetPassword } from "@/lib/password-reset";
import { buyCreditPack, CREDIT_PACK } from "@/lib/quota";
import { findReferrer, ensureReferralCode, REFERRAL_WELCOME } from "@/lib/referral";
import * as CP from "@/lib/coupons";
import * as CL from "@/lib/collabs";
import { normalizePhone } from "@/lib/whatsapp";
import * as AG from "@/lib/agency";
import { newInviteCode } from "@/lib/agency";
import { TERMS_VERSION } from "@/lib/legal";
import { deleteAccount } from "@/lib/account";
import * as PAY from "@/lib/payments";
import { clientIp, rateLimit, safeHttpUrl } from "@/lib/security";
import { isBlocked, blockedMessage } from "@/lib/account-status";
import * as MOD from "@/lib/moderation-admin";
import { planLimits } from "@/lib/plans";
import * as SUB from "@/lib/subscription";
import * as HY from "@/lib/hype";
import * as PEER from "@/lib/peer";
import * as PROD from "@/lib/products";
import * as DIST from "@/lib/distributed";
import * as CH from "@/lib/challenges";
import * as AFF from "@/lib/affiliates";

export type ActionState = { error?: string; ok?: string; data?: Record<string, unknown> } | undefined;

const toCents = (v: FormDataEntryValue | null) => Math.round(Number(String(v ?? "0").replace(/\./g, "").replace(",", ".")) * 100);
const list = (fd: FormData, k: string) => fd.getAll(k).map(String).filter(Boolean);
const str = (fd: FormData, k: string) => String(fd.get(k) ?? "").trim();

async function guard(fn: () => Promise<ActionState | void>): Promise<ActionState> {
  try {
    return (await fn()) ?? { ok: "Feito!" };
  } catch (e) {
    if (e instanceof D.DealError || e instanceof z.ZodError) {
      return { error: e instanceof z.ZodError ? e.issues[0].message : e.message };
    }
    // redirect() do Next funciona lançando um erro especial: deixamos passar
    if ((e as { digest?: string })?.digest?.startsWith("NEXT_REDIRECT")) throw e;
    console.error(e);
    return { error: "Algo deu errado. Tente de novo." };
  }
}

// ======================= AUTENTICAÇÃO =======================
const MAX_LOGIN_FAILURES = 5;
const LOCK_MINUTES = 15;

export async function loginAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const email = str(fd, "email").toLowerCase();
  // além do bloqueio por e-mail, um freio por IP (robô testando muitos e-mails)
  if (!(await rateLimit(`login:ip:${await clientIp()}`, 40, 900))) return { error: "Muitas tentativas a partir desta rede. Espere alguns minutos." };
  const [attempt] = await db.select().from(loginAttempts).where(eq(loginAttempts.email, email));
  if (attempt?.lockedUntil && attempt.lockedUntil > new Date()) {
    const min = Math.ceil((+attempt.lockedUntil - Date.now()) / 60000);
    return { error: `Muitas tentativas erradas. Tente de novo em ${min} minuto${min > 1 ? "s" : ""}.` };
  }
  const user = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!user || user.deletedAt || !(await bcrypt.compare(str(fd, "password"), user.passwordHash))) {
    const failures = (attempt?.failures ?? 0) + 1;
    const lock = failures >= MAX_LOGIN_FAILURES;
    await db.insert(loginAttempts).values({ email, failures: lock ? 0 : failures, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null })
      .onConflictDoUpdate({ target: loginAttempts.email, set: { failures: lock ? 0 : failures, lockedUntil: lock ? new Date(Date.now() + LOCK_MINUTES * 60000) : null, updatedAt: new Date() } });
    return { error: lock ? `Muitas tentativas erradas. Login bloqueado por ${LOCK_MINUTES} minutos.` : "E-mail ou senha incorretos." };
  }
  if (attempt) await db.delete(loginAttempts).where(eq(loginAttempts.email, email));
  if (isBlocked(user)) return { error: blockedMessage(user) };
  await createSession({ userId: user.id, role: user.role });
  redirect(user.role === "ADMIN" ? "/admin" : user.role === "AGENCY" ? "/agencia" : "/painel");
}

// ----- entrar na demonstração com 1 clique (só com DEMO_MODE=1) -----
// Sem senha à mostra: quem chega pelo link do projeto escolhe o papel e entra.
// Só as contas de demonstração abaixo (nunca o admin).
const DEMO_ACCOUNTS = { marca: "marca@influ.app", criador: "influencer@influ.app", agencia: "agencia@influ.app" } as const;

export async function demoLoginAction(fd: FormData) {
  if (process.env.DEMO_MODE !== "1") redirect("/login");
  const email = DEMO_ACCOUNTS[str(fd, "papel") as keyof typeof DEMO_ACCOUNTS];
  if (!email) redirect("/login");
  if (!(await rateLimit(`demo:ip:${await clientIp()}`, 30, 900))) redirect("/login?demo=limite");
  const user = await db.query.users.findFirst({ where: eq(users.email, email) });
  if (!user || user.deletedAt || isBlocked(user)) redirect("/login");
  await createSession({ userId: user.id, role: user.role });
  redirect(user.role === "AGENCY" ? "/agencia" : "/painel");
}

// ----- esqueci minha senha -----
export async function requestResetAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const email = z.string().email("Informe um e-mail válido.").parse(str(fd, "email"));
    if (!(await rateLimit(`reset:ip:${await clientIp()}`, 10, 3600))) return { error: "Muitos pedidos. Tente de novo em uma hora." };
    await requestReset(email);
    // mesma resposta exista a conta ou não (não revelamos quem é cliente)
    return { ok: "Se existir uma conta com esse e-mail, enviamos um link para criar uma nova senha. Confira sua caixa de entrada (e o spam)." };
  });
}

export async function resetPasswordAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const password = str(fd, "password");
    if (password !== str(fd, "confirm")) return { error: "As duas senhas não são iguais." };
    const u = await resetPassword(str(fd, "token"), password);
    await createSession({ userId: u.id, role: u.role });
    redirect(u.role === "ADMIN" ? "/admin" : "/painel");
  });
}

export async function logoutAction() {
  await destroySession();
  redirect("/");
}

const signupSchema = z.object({
  role: z.enum(["INFLUENCER", "BRAND", "AGENCY"]),
  name: z.string().min(2, "Informe seu nome."),
  email: z.string().email("E-mail inválido."),
  password: z.string().min(8, "A senha precisa de pelo menos 8 caracteres."),
  city: z.string().min(2, "Informe a cidade."),
  state: z.string().length(2, "Escolha o estado."),
});

export async function signupAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    if (process.env.WAITLIST_MODE === "1") return { error: "Estamos em pré-lançamento: entre na lista de espera e sua conta é criada no dia." };
    const base = signupSchema.parse(Object.fromEntries(fd));
    if (!(await rateLimit(`signup:ip:${await clientIp()}`, 10, 3600))) return { error: "Muitos cadastros a partir desta rede. Tente de novo mais tarde." };
    if (fd.get("terms") !== "on") return { error: "Para criar a conta, aceite os Termos de Uso e a Política de Privacidade." };
    const accepted = { termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() };
    const referrer = await findReferrer(str(fd, "ref"));
    const signupSource = (await cookies()).get("influ_origem")?.value ?? (referrer ? "indicacao" : null);
    const exists = await db.query.users.findFirst({ where: eq(users.email, base.email.toLowerCase()) });
    if (exists) return { error: "Já existe uma conta com esse e-mail." };

    if (base.role === "AGENCY") {
      const agencyName = cleanText(str(fd, "agencyName"));
      if (agencyName.length < 2) return { error: "Informe o nome da agência." };
      const id = await db.transaction(async (tx) => {
        const [u] = await tx.insert(users).values({
          email: base.email.toLowerCase(), passwordHash: await bcrypt.hash(base.password, 10),
          name: base.name, role: "AGENCY", city: base.city, state: base.state, ...accepted, referredById: referrer?.id ?? null, signupSource,
        }).returning();
        await tx.insert(agencyProfiles).values({
          userId: u.id, agencyName, description: cleanText(str(fd, "description")), website: safeHttpUrl(str(fd, "website")), inviteCode: newInviteCode(),
        });
        return u.id;
      });
      await createSession({ userId: id, role: "AGENCY" });
      await welcome(id, "AGENCY");
      await ensureReferralCode(id, base.name);
      redirect("/agencia");
    }
    if (base.role === "INFLUENCER") {
      // seguidores informados rede por rede (campos followers_INSTAGRAM, followers_TIKTOK...)
      const niches = list(fd, "niches"), platforms = list(fd, "platforms").filter((p) => (PLATFORMS as readonly string[]).includes(p));
      if (!niches.length || !platforms.length) return { error: "Escolha pelo menos um nicho e uma rede social." };
      const perNetwork = platforms.map((p) => ({ platform: p, followers: Number(str(fd, `followers_${p}`).replace(/\D/g, "")) }));
      if (perNetwork.some((n) => !n.followers)) return { error: "Informe os seguidores de cada rede escolhida." };
      const followers = perNetwork.reduce((a, b) => a + b.followers, 0);
      // idade: 13+ obrigatório; de 13 a 17, dados do responsável (autoriza por e-mail)
      const { ageFrom, checkGuardian, MIN_AGE, ADULT_AGE } = await import("@/lib/minors");
      const birthDate = str(fd, "birthDate"); const age = ageFrom(birthDate);
      if (age === null || age > 110) return { error: "Informe sua data de nascimento." };
      if (age < MIN_AGE) return { error: "A Influ é para quem tem 13 anos ou mais." };
      const guardian = age < ADULT_AGE ? checkGuardian({ name: str(fd, "guardianName"), email: str(fd, "guardianEmail"), taxId: str(fd, "guardianTaxId"), relation: str(fd, "guardianRelation") }, base.email) : {};
      const handle = "@" + (str(fd, "handle") || base.name.toLowerCase().replace(/\s/g, "")).replace(/^@/, "");
      const id = await db.transaction(async (tx) => {
        const [u] = await tx.insert(users).values({
          email: base.email.toLowerCase(), passwordHash: await bcrypt.hash(base.password, 10),
          name: base.name, role: "INFLUENCER", city: base.city, state: base.state, ...accepted, birthDate, ...guardian,
          referredById: referrer?.id ?? null, extraCredits: referrer ? REFERRAL_WELCOME : 0, signupSource,
        }).returning();
        await tx.insert(influencerProfiles).values({
          userId: u.id, handle,
          bio: cleanText(str(fd, "bio")) || "Criador de conteúdo na Influ.", niches, platforms,
          contentTypes: ["Reels", "Stories"], followers, engagementRate: Number(str(fd, "engagement").replace(",", ".")) || 3,
          priceFrom: toCents(fd.get("priceFrom")) || 10000, tier: influencerTier(followers),
          socialLinks: Object.fromEntries(platforms.map((p) => [p, SOCIAL_URL[p] + handle.slice(1)])),
          seed: isSeedBy(perNetwork), // 🌱 sem 3.000 numa rede principal: entra como Semente
        });
        await tx.insert(socialAccounts).values(perNetwork.map((n) => ({
          userId: u.id, platform: n.platform, handle, url: SOCIAL_URL[n.platform] + handle.slice(1), followers: n.followers,
        })));
        return u.id;
      });
      await createSession({ userId: id, role: "INFLUENCER" });
      await welcome(id, "INFLUENCER");
      if (age < ADULT_AGE) { const { sendGuardianConsent } = await import("@/lib/minors"); await sendGuardianConsent(id); }
      await ensureReferralCode(id, base.name);
    } else {
      const budget = toCents(fd.get("monthlyBudget"));
      if (!str(fd, "companyName")) return { error: "Informe o nome da empresa." };
      if (budget < 10000) return { error: "Informe a verba mensal de marketing (mínimo R$ 100)." };
      const id = await db.transaction(async (tx) => {
        const [u] = await tx.insert(users).values({
          email: base.email.toLowerCase(), passwordHash: await bcrypt.hash(base.password, 10),
          name: base.name, role: "BRAND", city: base.city, state: base.state, ...accepted,
          referredById: referrer?.id ?? null, extraCredits: referrer ? REFERRAL_WELCOME : 0, signupSource,
        }).returning();
        await tx.insert(brandProfiles).values({
          userId: u.id, companyName: str(fd, "companyName"), segment: str(fd, "segment") || "lifestyle",
          description: str(fd, "description") || "Marca na Influ.", website: safeHttpUrl(str(fd, "website")),
          monthlyBudget: budget, tier: brandTier(budget),
        });
        return u.id;
      });
      await createSession({ userId: id, role: "BRAND" });
      await welcome(id, "BRAND");
      await ensureReferralCode(id, base.name);
    }
    redirect("/painel");
  });
}

// ======================= PERFIL =======================
const sortedJson = (o: Record<string, number>) => JSON.stringify(Object.entries(o).sort(([x], [y]) => x.localeCompare(y)));
function audienceFields(fd: FormData) {
  const pctRaw = str(fd, "audienceFemalePct").replace(/\D/g, "");
  const female = pctRaw ? Math.max(0, Math.min(100, Number(pctRaw))) : null;
  const ages: Record<string, number> = {};
  for (const band of AGE_BANDS) {
    const v = Number(str(fd, `age_${band}`).replace(/\D/g, ""));
    if (v > 0) ages[band] = Math.min(100, v);
  }
  const topAge = Object.entries(ages).sort((a, b) => b[1] - a[1])[0]?.[0];
  return {
    audienceFemalePct: female, audienceAges: ages,
    audienceGender: female == null ? null : female >= 50 ? `${female}% mulheres` : `${100 - female}% homens`,
    audienceAge: topAge ? `${topAge} anos` : null,
  };
}

/** Lê os links de redes sociais do formulário (campos social_INSTAGRAM, social_TIKTOK...) */
function socialLinks(fd: FormData): SocialLinks {
  const out: SocialLinks = {};
  for (const k of SOCIAL_FIELDS) {
    let v = str(fd, `social_${k}`);
    if (!v) continue;
    const url = safeHttpUrl(v.replace(/^@/, ""));
    if (url) out[k] = url;
  }
  return out;
}

export async function updateProfileAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const avatarUrl = (await saveImage(me.id, fd.get("avatar"))) ?? me.avatarUrl;
    const coverUrl = (await saveImage(me.id, fd.get("cover"))) ?? me.coverUrl;
    await db.update(users).set({
      name: str(fd, "name") || me.name, city: str(fd, "city") || null, state: str(fd, "state") || null, avatarUrl, coverUrl,
    }).where(eq(users.id, me.id));
    if (me.influencer) {
      const inf = me.influencer;
      // público: % feminino e faixa etária alimentam as Estatísticas e os filtros "sexo" e "idade".
      // Vindo da API do Instagram, fica travado; editado à mão, deixa de ser "lido do print".
      const aud = { ...audienceFields(fd), audienceTopCity: str(fd, "audienceTopCity") || null };
      const audChanged = aud.audienceFemalePct !== inf.audienceFemalePct || aud.audienceTopCity !== inf.audienceTopCity
        || sortedJson(aud.audienceAges) !== sortedJson(inf.audienceAges ?? {});
      const audPatch = inf.audienceSource === "INSTAGRAM" ? {}
        : audChanged ? { ...aud, audienceSource: "MANUAL", audienceUpdatedAt: new Date() } : {};
      const eng = Number(str(fd, "engagement").replace(",", "."));
      // seguidores, redes e nível vêm da aba "Redes sociais" (syncFollowers)
      await db.update(influencerProfiles).set({
        handle: str(fd, "handle"), bio: cleanText(str(fd, "bio")), niches: list(fd, "niches"),
        contentTypes: str(fd, "contentTypes").split(",").map((x) => x.trim()).filter(Boolean),
        ...(inf.engagementSource === "INSTAGRAM" ? {} : { engagementRate: eng || inf.engagementRate, ...(eng && eng !== inf.engagementRate ? { engagementSource: "MANUAL" } : {}) }),
        priceFrom: toCents(fd.get("priceFrom")) || inf.priceFrom,
        ...audPatch,
      }).where(eq(influencerProfiles.id, inf.id));
    }
    if (me.brand) {
      const budget = toCents(fd.get("monthlyBudget")) || me.brand.monthlyBudget;
      await db.update(brandProfiles).set({
        companyName: str(fd, "companyName"), segment: str(fd, "segment"), description: cleanText(str(fd, "description")),
        website: safeHttpUrl(str(fd, "website")), monthlyBudget: budget, tier: brandTier(budget),
        socialLinks: socialLinks(fd), lookingFor: cleanText(str(fd, "lookingFor")) || null,
      }).where(eq(brandProfiles.id, me.brand.id));
    }
    revalidatePath("/", "layout");
    return { ok: "Perfil salvo. Seu nível foi recalculado." };
  });
}

export async function addPortfolioAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    if (!str(fd, "title")) return { error: "Dê um título ao trabalho." };
    const maxP = planLimits(me).portfolio;
    const [{ n: nP }] = await db.select({ n: sql<number>`count(*)::int` }).from(portfolioItems).where(eq(portfolioItems.userId, me.id));
    if (nP >= maxP) return { error: `Seu plano mostra até ${maxP} trabalhos no portfólio. Apague um ou assine o Pro para mostrar até 30.` };
    const imageUrl = await saveImage(me.id, fd.get("image"));
    const url = safeHttpUrl(str(fd, "url"));
    await db.insert(portfolioItems).values({
      userId: me.id, title: cleanText(str(fd, "title")), partner: str(fd, "partner") || null, url: url || null,
      imageUrl, platform: str(fd, "platform") || null, results: cleanText(str(fd, "results")) || null,
    });
    revalidatePath("/perfil", "layout");
    return { ok: "Trabalho adicionado ao portfólio." };
  });
}

export async function deletePortfolioAction(fd: FormData) {
  const me = await requireUser();
  const item = await db.query.portfolioItems.findFirst({ where: eq(portfolioItems.id, str(fd, "id")) });
  if (item && item.userId === me.id) await db.delete(portfolioItems).where(eq(portfolioItems.id, item.id));
  revalidatePath("/perfil", "layout");
}

// ======================= DESTAQUE PAGO =======================
export async function buyBoostAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const days = Number(fd.get("days"));
    if (!BOOST_PLANS.some((p) => p.days === days)) return { error: "Escolha um plano." };
    // "target" = "PERFIL" ou o id de uma campanha da marca
    const target = str(fd, "target") || "PERFIL";
    const kind = target === "PERFIL" ? "PERFIL" : "CAMPANHA";
    const b = await buyBoost(me, kind, days, kind === "CAMPANHA" ? target : null);
    revalidatePath("/", "layout");
    const fmt = b.endsAt.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" });
    return { ok: `Destaque ativado! ${kind === "CAMPANHA" ? "Sua campanha" : "Seu perfil"} aparece no topo até ${fmt}.` };
  });
}

/** Lê a duração digitada: "30" segundos, ou "2:30" (minutos:segundos), ou "3 min" */
function parseDuration(v: string) {
  if (!v) return null;
  const mmss = v.match(/^(\d+):(\d{1,2})$/);
  if (mmss) return Number(mmss[1]) * 60 + Number(mmss[2]);
  const n = Number(v.replace(",", ".").replace(/[^\d.]/g, ""));
  if (!n) return null;
  return /min/i.test(v) ? Math.round(n * 60) : Math.round(n);
}

export async function saveOfferAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    if (!me.influencer) return { error: "Apenas influenciadores cadastram serviços." };
    const price = toCents(fd.get("price"));
    const format = str(fd, "format") || "Combo";
    const platform = str(fd, "platform") || me.influencer.platforms[0];
    const durationSec = VIDEO_FORMATS.includes(format) ? parseDuration(str(fd, "duration")) : null;
    if (price < 1000) return { error: "Informe o preço (mínimo R$ 10)." };
    if (VIDEO_FORMATS.includes(format) && !durationSec) return { error: "Informe a duração do vídeo (ex.: 30 s ou 2:30)." };
    const image = await saveImage(me.id, fd.get("image"));
    const tags = str(fd, "tags").split(",").map((t) => t.trim().replace(/^#/, "").toLowerCase()).filter(Boolean).slice(0, 8);
    const values = {
      ...(image ? { imageUrl: image } : {}), tags,
      title: cleanText(str(fd, "title")) || `${format} no ${PLATFORM_LABEL[platform] ?? platform}`,
      description: cleanText(str(fd, "description")), platform, format, durationSec, price,
      deliveryDays: Math.max(1, Math.min(90, Number(str(fd, "deliveryDays")) || 7)),
    };
    const id = str(fd, "id");
    if (id) {
      const o = await db.query.offers.findFirst({ where: eq(offers.id, id) });
      if (!o || o.influencerId !== me.influencer.id) return { error: "Serviço não encontrado." };
      await db.update(offers).set(values).where(eq(offers.id, id));
    } else {
      await assertOfferSlot(me);
      await db.insert(offers).values({ ...values, influencerId: me.influencer.id });
    }
    revalidatePath("/perfil", "layout");
    return { ok: id ? "Serviço atualizado." : "Serviço publicado no seu perfil." };
  });
}

/** Limite de serviços ATIVOS do plano (inativos não contam) */
async function assertOfferSlot(me: CurrentUser) {
  if (me.influencer?.seed) { const { SEED_BLOCK } = await import("@/lib/seed-level"); throw new D.DealError(SEED_BLOCK()); }
  const max = planLimits(me).activeOffers;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(offers).where(and(eq(offers.influencerId, me.influencer!.id), eq(offers.active, true)));
  if (n >= max) throw new D.DealError(`Seu plano deixa ${max} serviços ativos ao mesmo tempo. Pause um ou assine o Pro.`);
}

export async function toggleOfferAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    const o = await db.query.offers.findFirst({ where: eq(offers.id, str(fd, "id")) });
    if (!o || o.influencerId !== me.influencer?.id) return { error: "Serviço não encontrado." };
    if (!o.active) await assertOfferSlot(me);
    await db.update(offers).set({ active: !o.active }).where(eq(offers.id, o.id));
    revalidatePath("/perfil", "layout");
    return { ok: o.active ? "Serviço pausado." : "Serviço ativado." };
  });
}

// ======================= REDES SOCIAIS =======================
/** Recalcula seguidores totais, redes, nível e o status de Semente 🌱 a partir das contas cadastradas */
async function syncFollowers(userId: string) {
  const { recomputeProfile } = await import("@/lib/social-connect");
  await recomputeProfile(userId);
}


export async function saveSocialAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    const platform = str(fd, "platform");
    if (!(PLATFORMS as readonly string[]).includes(platform)) return { error: "Escolha a rede." };
    const handle = "@" + str(fd, "handle").replace(/^@/, "").replace(/\s/g, "");
    if (handle.length < 3) return { error: "Informe o @ da conta." };
    const followers = Number(str(fd, "followers").replace(/\D/g, ""));
    if (!followers) return { error: "Informe quantos seguidores tem nessa rede." };
    const url = safeHttpUrl(str(fd, "url")) ?? SOCIAL_URL[platform] + handle.slice(1);
    // conta conectada pela API: os números vêm da rede, não dá para editar à mão
    const [cur] = await db.select({ verified: socialAccounts.verified, followers: socialAccounts.followers, handle: socialAccounts.handle }).from(socialAccounts).where(and(eq(socialAccounts.userId, me.id), eq(socialAccounts.platform, platform)));
    if (cur?.verified) return { error: "Esta rede está conectada: os seguidores vêm direto dela. Use “Atualizar agora”." };
    // mudou o número ou o @: o selo "conferido pela Influ" (print) precisa ser refeito
    const changed = !cur || cur.followers !== followers || cur.handle !== handle;
    const proofReset = changed ? { proofStatus: null, proofUrl: null, proofReviewedAt: null } : {};
    await db.insert(socialAccounts).values({ userId: me.id, platform, handle, url, followers })
      .onConflictDoUpdate({ target: [socialAccounts.userId, socialAccounts.platform], set: { handle, url, followers, verified: false, ...proofReset } });
    await syncFollowers(me.id);
    revalidatePath("/", "layout");
    return { ok: `${PLATFORM_LABEL[platform]} salvo. Público total e nível recalculados.` };
  });
}

export async function deleteSocialAction(fd: FormData) {
  const me = await requireUser("INFLUENCER");
  const acc = await db.query.socialAccounts.findFirst({ where: eq(socialAccounts.id, str(fd, "id")) });
  if (acc && acc.userId === me.id) {
    await db.delete(socialAccounts).where(eq(socialAccounts.id, acc.id));
    await syncFollowers(me.id);
  }
  revalidatePath("/", "layout");
}

// ======================= FAVORITOS =======================
export async function toggleFavoriteAction(targetUserId: string) {
  const me = await requireUser();
  const existing = await db.query.favorites.findFirst({
    where: and(eq(favorites.userId, me.id), eq(favorites.targetUserId, targetUserId)),
  });
  if (existing) await db.delete(favorites).where(eq(favorites.id, existing.id));
  else {
    const max = planLimits(me).favorites;
    const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(favorites).where(eq(favorites.userId, me.id));
    if (n >= max) return { fav: false, error: `Seu plano guarda até ${max} favoritos. Remova algum ou assine o Pro.` };
    await db.insert(favorites).values({ userId: me.id, targetUserId }).onConflictDoNothing();
  }
  revalidatePath("/favoritos");
  return { fav: !existing };
}

// ======================= MODERAÇÃO (admin) =======================
export async function resetStrikesAction(fd: FormData) {
  const me = await requireUser("ADMIN");
  if (me.role !== "ADMIN") return;
  await db.update(users).set({ strikes: 0, chatBlockedUntil: null }).where(eq(users.id, str(fd, "userId")));
  revalidatePath("/admin");
}

export async function deleteOfferAction(fd: FormData) {
  const me = await requireUser("INFLUENCER");
  const id = str(fd, "id");
  const o = await db.query.offers.findFirst({ where: eq(offers.id, id) });
  if (o && o.influencerId === me.influencer?.id) await db.delete(offers).where(eq(offers.id, id));
  revalidatePath("/perfil", "layout");
}

// ======================= CAMPANHAS =======================
export async function briefingAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const idea = str(fd, "idea");
    if (idea.length < 10) return { error: "Descreva a ideia com pelo menos uma frase." };
    const b = await generateBriefing(idea, me.brand?.companyName ?? me.name, me.brand?.segment ?? "");
    return { ok: b.source === "ia" ? "Briefing gerado pela IA. Revise e publique." : "Rascunho gerado (IA desligada). Revise e publique.", data: b };
  });
}

/** Limite de campanhas ABERTAS ao mesmo tempo (agendadas contam; encerradas não) */
async function assertCampaignSlot(me: CurrentUser) {
  const max = planLimits(me).openCampaigns;
  const [{ n }] = await db.select({ n: sql<number>`count(*)::int` }).from(campaigns).where(and(eq(campaigns.brandId, me.brand!.id), eq(campaigns.open, true)));
  if (n >= max) throw new D.DealError(`Seu plano deixa ${max} campanhas abertas ao mesmo tempo. Encerre uma ou assine o Pro (até 20).`);
}

/** "2026-11-01T09:00" digitado no horário de Brasília → Date. Vazio = publicar agora. */
function parsePublishAt(me: CurrentUser, fd: FormData): Date | null {
  const raw = str(fd, "publishAt");
  if (!raw || fd.get("agendar") !== "on") return null;
  if (!planLimits(me).schedule) throw new D.DealError("Agendar campanhas é um recurso do plano Pro. Desmarque “Agendar” para publicar agora.");
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(raw)) throw new D.DealError("Data de publicação inválida.");
  const d = new Date(`${raw}:00-03:00`);
  if (d.getTime() < Date.now() + 5 * 60_000) throw new D.DealError("Agende para pelo menos 5 minutos a partir de agora.");
  if (d.getTime() > Date.now() + 90 * 86400_000) throw new D.DealError("Dá para agendar até 90 dias à frente.");
  return d;
}
const summaryOf = (fd: FormData) => cleanText(str(fd, "summary")).slice(0, 200) || null;

export async function createCampaignAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    if (!me.brand) return { error: "Complete o perfil da marca." };
    await assertCampaignSlot(me);
    const publishAt = parsePublishAt(me, fd);
    const budget = toCents(fd.get("budget"));
    const niches = list(fd, "niches").filter((n) => NICHES.includes(n));
    const platforms = list(fd, "platforms").filter((p) => (PLATFORMS as readonly string[]).includes(p));
    if (!str(fd, "title") || !str(fd, "deliverables")) return { error: "Preencha título e entregas." };
    if (budget < 1000) return { error: "Orçamento mínimo de R$ 10." };
    if (!platforms.length) return { error: "Escolha pelo menos uma rede social." };
    const local = fd.get("local") === "on";
    const [c] = await db.insert(campaigns).values({
      brandId: me.brand.id, title: cleanText(str(fd, "title")), description: cleanText(str(fd, "description")),
      deliverables: cleanText(str(fd, "deliverables")), niches, platforms, budget, tier: me.brand.tier,
      city: local ? me.city : null, state: local ? me.state : null, publishAt, summary: summaryOf(fd),
      productIds: await PROD.ownProductIds(me.brand.id, list(fd, "productIds")),
    }).returning();
    redirect(`/campanhas/${c.id}`);
  });
}

export async function toggleCampaignAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const c = await db.query.campaigns.findFirst({ where: eq(campaigns.id, str(fd, "id")) });
    if (!c || c.brandId !== me.brand?.id) return { error: "Campanha não encontrada." };
    if (!c.open) await assertCampaignSlot(me);
    await db.update(campaigns).set({ open: !c.open }).where(eq(campaigns.id, c.id));
    revalidatePath(`/campanhas/${c.id}`); revalidatePath("/perfil/campanhas");
    return { ok: c.open ? "Campanha encerrada." : "Campanha reaberta." };
  });
}

/** Publicar agora uma campanha agendada, ou mudar/cancelar o agendamento */
export async function rescheduleCampaignAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const c = await db.query.campaigns.findFirst({ where: eq(campaigns.id, str(fd, "id")) });
    if (!c || c.brandId !== me.brand?.id) return { error: "Campanha não encontrada." };
    const now = fd.get("now") === "1";
    const publishAt = now ? null : parsePublishAt(me, fd);
    if (!now && !publishAt) return { error: "Escolha a nova data ou clique em “Publicar agora”." };
    await db.update(campaigns).set({ publishAt }).where(eq(campaigns.id, c.id));
    revalidatePath(`/campanhas/${c.id}`); revalidatePath("/perfil/campanhas");
    return { ok: now ? "Campanha publicada! Já aparece para os criadores." : "Agendamento atualizado." };
  });
}

/** IA: transforma o rascunho do "Sobre"/descrição em texto claro e organizado (limite diário do plano) */
export async function formatTextAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const text = str(fd, "text").slice(0, 3000);
    const kind = str(fd, "kind") === "servico" ? "servico" : "campanha";
    if (text.length < 15) return { error: "Escreva pelo menos uma frase para a IA melhorar." };
    const max = planLimits(me).aiTexts;
    const day = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
    if (!(await rateLimit(`ai-text:${me.id}:${day}`, max, 86400))) {
      return { error: `Você usou os ${max} textos com IA de hoje. Amanhã renova${max < 30 ? ", ou assine o Pro (30 por dia)" : ""}.` };
    }
    const r = await formatDescription(text, kind, me.brand?.companyName ?? me.name);
    return { ok: r.source === "ia" ? "Pronto! Revise o texto e ajuste o que quiser." : "IA indisponível agora: organizamos o texto com regras simples. Revise.", data: r };
  });
}

// ======================= PARCERIAS =======================
/** Campos de pagamento: dinheiro, permuta (produto/serviço da marca) ou misto */
function barterFields(fd: FormData) {
  const t = str(fd, "paymentType");
  const paymentType = t === "PERMUTA" || t === "MISTO" ? t : "DINHEIRO";
  return {
    paymentType: paymentType as "DINHEIRO" | "PERMUTA" | "MISTO",
    barterDescription: paymentType === "DINHEIRO" ? null : str(fd, "barterDescription"),
    barterValue: paymentType === "DINHEIRO" ? 0 : toCents(fd.get("barterValue")),
    // opções da parceria: aprovar roteiro antes de publicar e renovação mensal (embaixador)
    scriptRequired: fd.get("scriptRequired") === "on",
    recurring: fd.get("recurring") === "on",
  };
}
export async function createDealAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const deadline = str(fd, "deadline");
    const deal = await D.createDeal({
      me, otherUserId: str(fd, "otherUserId"), campaignId: str(fd, "campaignId") || null,
      title: str(fd, "title"), deliverables: str(fd, "deliverables"), platform: str(fd, "platform"),
      amount: toCents(fd.get("amount")), deadline: deadline ? new Date(deadline + "T23:59:00-03:00") : null,
      message: str(fd, "message"), repeatOfId: str(fd, "repeatOfId") || null, ...barterFields(fd),
    });
    redirect(`/parcerias/${deal.id}`);
  });
}

/**
 * Toda ação numa parceria passa por aqui.
 * agency: o que a AGÊNCIA pode fazer nesta ação (se o influenciador liberou):
 *   "negotiate" = negociar · "sign" = assinar · undefined = só o influenciador/marca.
 * Quando a agência age, ela "veste" o influenciador (as regras são as dele), mas fica
 * registrada como autora, e o influenciador recebe um aviso.
 */
async function withDeal(fd: FormData, fn: (d: D.FullDeal, me: AG.Actor) => Promise<unknown>,
  agency?: { need: "negotiate" | "sign"; what: string }): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const d = await D.loadDeal(str(fd, "dealId"), me);
    if (!d) return { error: "Parceria não encontrada." };
    let actor: AG.Actor = me;
    if (me.role === "AGENCY") {
      if (!agency) return { error: "Esta ação é só do influenciador ou da marca." };
      actor = await AG.actAs(me, d.influencerId, agency.need);
    }
    await fn(d, actor);
    if (actor.actorId && agency) await AG.tellInfluencer(actor, d, agency.what);
    revalidatePath(`/parcerias/${d.id}`);
  });
}

export async function updateTermsAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.updateTerms(d, me, {
    amount: toCents(fd.get("amount")), deliverables: str(fd, "deliverables"), platform: str(fd, "platform"),
    deadline: str(fd, "deadline") ? new Date(str(fd, "deadline") + "T23:59:00-03:00") : null,
    ...barterFields(fd),
  }), { need: "negotiate", what: "alterou a proposta" });
}
export async function generateContractAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.generateContract(d, me), { need: "negotiate", what: "gerou o contrato" });
}
export async function signContractAction(_: ActionState, fd: FormData) {
  const h = await headers();
  const meta = `IP ${h.get("x-forwarded-for")?.split(",")[0] ?? "local"} · ${h.get("user-agent")?.slice(0, 120) ?? ""}`;
  return withDeal(fd, (d, me) => D.signContract(d, me, me.actorId ? `${meta} · assinado pela agência ${me.actorAgencyName} (usuário ${me.actorId}) com autorização do influenciador` : meta),
    { need: "sign", what: "assinou o contrato por você" });
}
export async function payEscrowAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.payEscrow(d, me));
}
export async function submitDeliveryAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.submitDelivery(d, me, str(fd, "url"), str(fd, "notes")), { need: "negotiate", what: "enviou a entrega" });
}
export async function approveDeliveryAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.approveDelivery(d, me));
}
export async function disputeAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.openDispute(d, me, str(fd, "reason")));
}
export async function resolveDisputeAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.resolveDispute(d, me, str(fd, "winner") === "brand" ? "brand" : "influencer"));
}
export async function cancelDealAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.cancelDeal(d, me), { need: "negotiate", what: "cancelou a parceria" });
}
export async function reviewAction(_: ActionState, fd: FormData) {
  const criteria: Record<string, number> = {};
  for (const [k, v] of fd.entries()) if (k.startsWith("c_")) criteria[k.slice(2)] = Number(v);
  return withDeal(fd, (d, me) => D.reviewDeal(d, me, criteria, str(fd, "comment"), fd.get("showcase") === "on"));
}

// ======================= CARTEIRA =======================
export async function topUpAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    await D.topUp(me, toCents(fd.get("amount")));
    revalidatePath("/carteira");
    return { ok: "Pix recebido! Saldo atualizado." };
  });
}
export async function withdrawAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    await D.withdraw(me, toCents(fd.get("amount")));
    revalidatePath("/carteira");
    return { ok: "Saque solicitado. Cai na sua conta em até 1 dia útil (simulado)." };
  });
}

// ======================= REDE SOCIAL =======================
export async function createPostAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const imageUrl = await saveImage(me.id, fd.get("image"));
    await S.createPost(me, str(fd, "text"), imageUrl, { offerId: str(fd, "offerId") || null, campaignId: str(fd, "campaignId") || null });
    revalidatePath("/feed"); revalidatePath("/painel");
    return { ok: "Publicado!" };
  });
}
export async function deletePostAction(fd: FormData) {
  const me = await requireUser();
  await S.deletePost(me, str(fd, "postId"));
  revalidatePath("/feed");
}
export async function toggleLikeAction(postId: string) {
  const me = await requireUser();
  return S.toggleLike(me, postId);
}
export async function addCommentAction(postId: string, text: string) {
  const me = await requireUser();
  try {
    const c = await S.addComment(me, postId, text);
    return { ok: true as const, comment: { id: c.id, text: c.text, name: me.brand?.companyName ?? me.name, avatarUrl: me.avatarUrl } };
  } catch (e) {
    return { ok: false as const, error: e instanceof D.DealError ? e.message : "Falha ao comentar." };
  }
}
export async function listCommentsAction(postId: string) {
  await requireUser();
  const rows = await S.listComments(postId);
  return rows.map((c) => ({ id: c.id, text: c.text, name: c.user.brand?.companyName ?? c.user.name, avatarUrl: c.user.avatarUrl, createdAt: c.createdAt.toISOString() }));
}
export async function sharePostAction(postId: string) {
  await requireUser();
  return S.sharePost(postId);
}
export async function toggleFollowAction(targetId: string) {
  const me = await requireUser();
  const v = await S.toggleFollow(me, targetId);
  revalidatePath("/feed");
  return v;
}

// ======================= CONTRATAR SERVIÇO (vitrine) =======================
export async function hireOfferAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const addonIdx = fd.getAll("addon").map(Number).filter((n) => Number.isInteger(n));
    const deal = await D.hireOffer(me, str(fd, "offerId"), addonIdx, str(fd, "platform") || null, str(fd, "message"));
    redirect(`/parcerias/${deal.id}`);
  });
}

export async function answerProposalAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.answerProposal(d, me, str(fd, "messageId"), str(fd, "answer") === "aceitar"),
    { need: "negotiate", what: str(fd, "answer") === "aceitar" ? "aceitou uma proposta" : "recusou uma proposta" });
}

// ======================= ANUNCIAR (assistente em 3 passos) =======================
/** Influenciador anuncia um serviço; marca anuncia uma campanha. Opcionalmente vira post no feed. */
export async function anunciarAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const title = cleanText(str(fd, "title"));
    const about = cleanText(str(fd, "about"));
    const price = toCents(fd.get("price"));
    const platforms = list(fd, "platforms").filter((p) => (PLATFORMS as readonly string[]).includes(p));
    const tags = str(fd, "tags").split(",").map((t) => t.trim().replace(/^#/, "").toLowerCase()).filter(Boolean).slice(0, 8);
    const addons = fd.getAll("addonName").map((n, i) => ({ name: cleanText(String(n)).trim(), price: toCents(fd.getAll("addonPrice")[i] ?? "0") }))
      .filter((a) => a.name && a.price >= 0);
    const amount = Number(str(fd, "prazo")) || 0;
    const hours = str(fd, "unidade") === "d" ? amount * 24 : amount;
    if (title.length < 4) return { error: "Dê um título ao anúncio (passo 1)." };
    if (!platforms.length) return { error: "Escolha ao menos uma plataforma (passo 2)." };
    if (price < 1000) return { error: "Informe o preço (mínimo R$ 10, passo 3)." };
    if (!hours) return { error: "Informe o prazo (passo 3)." };
    const imageUrl = await saveImage(me.id, fd.get("image"));
    let link: { offerId?: string; campaignId?: string } = {};

    if (me.influencer) await assertOfferSlot(me);
    if (me.brand) await assertCampaignSlot(me);
    const publishAt = me.brand ? parsePublishAt(me, fd) : null;

    if (me.influencer) {
      const format = str(fd, "format") || "Combo";
      const [o] = await db.insert(offers).values({
        influencerId: me.influencer.id, title, description: about, platform: platforms[0], format,
        durationSec: VIDEO_FORMATS.includes(format) ? parseDuration(str(fd, "duration")) : null,
        imageUrl, tags, addons, deliveryHours: hours, deliveryDays: Math.max(1, Math.ceil(hours / 24)), price,
      }).returning();
      link = { offerId: o.id };
    } else if (me.brand) {
      const [c] = await db.insert(campaigns).values({
        brandId: me.brand.id, title, description: about, imageUrl, tags,
        deliverables: [`- ${str(fd, "format") || "Divulgação"} em ${platforms.map((p) => PLATFORM_LABEL[p]).join(", ")}`,
          ...addons.map((a) => `- ${a.name}`), `- Prazo: ${hours % 24 === 0 ? hours / 24 + " dias" : hours + " horas"} após o depósito`].join("\n"),
        niches: tags.filter((t) => NICHES.includes(t)).length ? tags.filter((t) => NICHES.includes(t)) : [me.brand.segment],
        platforms, budget: price, tier: me.brand.tier, publishAt, summary: summaryOf(fd),
        productIds: await PROD.ownProductIds(me.brand.id, list(fd, "productIds")),
      }).returning();
      link = { campaignId: c.id };
    } else return { error: "Apenas influenciadores e marcas anunciam." };

    if (fd.get("publicar") === "on" && !publishAt) await S.createPost(me, `${title}\n\n${about}`.slice(0, 1500), imageUrl, link);
    revalidatePath("/", "layout");
    redirect(link.offerId ? `/servicos/${link.offerId}` : `/campanhas/${link.campaignId}`);
  });
}

// ======================= NOTIFICAÇÕES =======================
export async function markAllReadAction() {
  const me = await requireUser();
  await markRead(me.id);
  revalidatePath("/notificacoes");
}

// ======================= LIMITE DIÁRIO =======================
export async function buyCreditsAction(): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    if (me.role !== "INFLUENCER" && me.role !== "BRAND") return { error: "Disponível para influenciadores e marcas." };
    await buyCreditPack(me);
    revalidatePath("/carteira");
    return { ok: `Pronto! +${CREDIT_PACK.size} ${me.role === "BRAND" ? "propostas" : "candidaturas"} na sua conta.` };
  });
}

// ======================= AGÊNCIAS =======================
export async function agencyInviteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("AGENCY");
    await AG.inviteByEmail(me, z.string().email("Informe um e-mail válido.").parse(str(fd, "email")));
    revalidatePath("/agencia");
    return { ok: "Convite enviado! Assim que a pessoa aceitar, ela aparece no seu time." };
  });
}
export async function joinAgencyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    const ag = await AG.joinByCode(me, str(fd, "code"));
    revalidatePath("/perfil/agencia");
    return { ok: `Pronto! Agora você é gerenciado por ${ag.agencyName}.` };
  });
}
export async function respondAgencyInviteAction(fd: FormData) {
  const me = await requireUser("INFLUENCER");
  await AG.respondInvite(me, str(fd, "memberId"), str(fd, "answer") === "aceitar");
  revalidatePath("/perfil/agencia");
}
export async function endAgencyAction(fd: FormData) {
  const me = await requireUser();
  await AG.endMembership(me, str(fd, "memberId"));
  revalidatePath(me.role === "AGENCY" ? "/agencia" : "/perfil/agencia");
}

export async function agencyPermissionsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    await AG.setPermissions(me, { canNegotiate: fd.get("canNegotiate") === "on", canSign: fd.get("canSign") === "on" });
    revalidatePath("/perfil/agencia");
    return { ok: "Permissões salvas. A agência foi avisada." };
  });
}
export async function proposeSplitAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    await AG.proposeSplit(me, str(fd, "memberId"), Number(str(fd, "pct").replace(",", ".")));
    revalidatePath(me.role === "AGENCY" ? "/agencia" : "/perfil/agencia");
    return { ok: "Proposta enviada. A divisão vale quando o outro lado aceitar." };
  });
}
export async function answerSplitAction(fd: FormData) {
  const me = await requireUser();
  await AG.answerSplit(me, str(fd, "memberId"), str(fd, "answer") === "aceitar");
  revalidatePath(me.role === "AGENCY" ? "/agencia" : "/perfil/agencia");
}

// ======================= PERMUTA =======================
export async function barterSentAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.markBarterSent(d, me, str(fd, "proof")));
}
export async function validateVoucherAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.validateVoucher(d, me, str(fd, "code")));
}
export async function confirmBarterAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.confirmBarter(d, me));
}
export async function contestBarterAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.contestBarter(d, me, str(fd, "reason")));
}

// ======================= ROTEIRO, RESULTADOS E RENOVAÇÃO =======================
export async function scriptSubmitAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.submitScript(d, me, str(fd, "script")), { need: "negotiate", what: "enviou o roteiro" });
}
export async function scriptReviewAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.reviewScript(d, me, str(fd, "answer") === "aprovar", str(fd, "feedback")));
}
export async function metricsAction(_: ActionState, fd: FormData) {
  const n = (k: string) => Number(str(fd, k).replace(/\D/g, "") || 0);
  return withDeal(fd, async (d, me) => {
    const proofUrl = await saveImage(me.id, fd.get("proof"));
    await D.submitMetrics(d, me, { reach: n("reach"), views: n("views"), likes: n("likes"), comments: n("comments"), clicks: n("clicks"), proofUrl });
  }, { need: "negotiate", what: "enviou os resultados" });
}
export async function endRecurringAction(_: ActionState, fd: FormData) {
  return withDeal(fd, (d, me) => D.endRecurring(d, me), { need: "negotiate", what: "encerrou a renovação mensal" });
}

// ======================= CUPOM RASTREÁVEL =======================
export async function couponCreateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    await CP.createCoupon(me, str(fd, "dealId"), str(fd, "code"), str(fd, "benefit"));
    revalidatePath(`/parcerias/${str(fd, "dealId")}`);
    return { ok: "Cupom criado! O influenciador foi avisado para divulgar." };
  });
}
export async function couponUseAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    await CP.registerUseManual(me, str(fd, "couponId"), toCents(fd.get("amount")), str(fd, "note"));
    if (str(fd, "dealId")) revalidatePath(`/parcerias/${str(fd, "dealId")}`); else revalidatePath("/afiliados");
    return { ok: "Venda registrada." };
  });
}
export async function rotateApiKeyAction(): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    await CP.rotateApiKey(me);
    revalidatePath("/perfil/integracao");
    return { ok: "Nova chave gerada. A anterior parou de funcionar." };
  });
}

// ======================= COLLAB EM GRUPO =======================
export async function collabCreateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const date = str(fd, "eventDate");
    const c = await CL.createCollab(me, {
      title: str(fd, "title"), description: str(fd, "description"), deliverables: str(fd, "deliverables"),
      platform: str(fd, "platform") || "INSTAGRAM", amountPerSlot: toCents(fd.get("amount")), slots: Number(str(fd, "slots")),
      eventDate: date ? new Date(date + "T12:00:00-03:00") : null, local: fd.get("local") === "on",
    });
    redirect(`/collabs/${c.id}`);
  });
}
export async function collabApplyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    const deal = await CL.applyToCollab(me, str(fd, "collabId"), str(fd, "message"));
    redirect(`/parcerias/${deal.id}`);
  });
}
export async function collabMessageAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    if (!(await rateLimit(`chat:${me.id}`, 30, 60))) return { error: "Calma! Muitas mensagens em pouco tempo." };
    const masked = await CL.sendCollabMessage(me, str(fd, "collabId"), str(fd, "content"));
    revalidatePath(`/collabs/${str(fd, "collabId")}`);
    return masked ? { error: "Ocultamos um contato externo da sua mensagem. Combinem tudo por aqui." } : { ok: "" };
  });
}
export async function collabToggleAction(fd: FormData) {
  const me = await requireUser("BRAND");
  await CL.closeCollab(me, str(fd, "collabId"));
  revalidatePath(`/collabs/${str(fd, "collabId")}`);
}

// ======================= WHATSAPP =======================
export async function whatsappAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const raw = str(fd, "phone");
    const phone = raw ? normalizePhone(raw) : null;
    if (raw && !phone) return { error: "Número inválido. Use DDD + número, ex.: (47) 99999-1234." };
    const optIn = fd.get("optIn") === "on" && !!phone;
    await db.update(users).set({ phone, whatsappOptIn: optIn }).where(eq(users.id, me.id));
    revalidatePath("/perfil");
    return { ok: optIn ? "Pronto! Os avisos importantes também vão chegar no seu WhatsApp." : "Avisos por WhatsApp desligados." };
  });
}

// ======================= LGPD / PRIMEIROS PASSOS =======================
/** Aceite da versão atual dos Termos e da Política (quem entrou antes da versão nova passa por aqui) */
export async function acceptTermsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  const me = await requireUser();
  if (fd.get("terms") !== "on") return { error: "Marque a caixa para continuar." };
  await db.update(users).set({ termsVersion: TERMS_VERSION, termsAcceptedAt: new Date() }).where(eq(users.id, me.id));
  redirect(me.role === "AGENCY" ? "/agencia" : me.role === "ADMIN" ? "/admin" : "/painel");
}

export async function dismissOnboardingAction() {
  const me = await requireUser();
  await db.update(users).set({ onboardingDismissedAt: new Date() }).where(eq(users.id, me.id));
  revalidatePath("/painel"); revalidatePath("/agencia");
}

/** Excluir minha conta: pede a senha e a palavra EXCLUIR, para ninguém fazer isso sem querer */
export async function deleteAccountAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    if (str(fd, "confirm").trim().toUpperCase() !== "EXCLUIR") return { error: "Digite EXCLUIR para confirmar." };
    const full = await db.query.users.findFirst({ where: eq(users.id, me.id) });
    if (!full || !(await bcrypt.compare(str(fd, "password"), full.passwordHash))) return { error: "Senha incorreta." };
    await deleteAccount(me.id);
    await destroySession();
    redirect("/?conta=excluida");
  });
}

// ======================= PAGAMENTOS REAIS (Asaas) =======================
export async function saveTaxIdAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    await PAY.saveTaxId(me, str(fd, "taxId"));
    revalidatePath("/carteira"); const deal = str(fd, "dealId"); if (deal) revalidatePath(`/parcerias/${deal}`);
    return { ok: "Documento salvo." };
  });
}
export async function savePixKeyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    await PAY.savePixKey(me, str(fd, "pixKeyType"), str(fd, "pixKey"));
    revalidatePath("/carteira");
    return { ok: "Chave Pix salva." };
  });
}
/** Gera a cobrança (Pix/boleto/cartão) do depósito de uma parceria */
export async function chargeDealAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const dealId = str(fd, "dealId");
    if (!(await rateLimit(`charge:${me.id}`, 10, 600))) return { error: "Muitas cobranças em pouco tempo. Espere alguns minutos." };
    await PAY.startCharge(me, { kind: "DEPOSITO", dealId });
    revalidatePath(`/parcerias/${dealId}`);
  });
}
export async function chargeTopUpAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    if (!(await rateLimit(`charge:${me.id}`, 10, 600))) return { error: "Muitas cobranças em pouco tempo. Espere alguns minutos." };
    await PAY.startCharge(me, { kind: "RECARGA", value: toCents(fd.get("amount")) });
    revalidatePath("/carteira");
  });
}
export async function cancelChargeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    await PAY.cancelCharge(me, str(fd, "paymentId"));
    revalidatePath("/carteira"); const deal = str(fd, "dealId"); if (deal) revalidatePath(`/parcerias/${deal}`);
    return { ok: "Cobrança cancelada." };
  });
}
export async function payoutAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    if (!(await rateLimit(`payout:${me.id}`, 5, 600))) return { error: "Muitos saques em pouco tempo. Espere alguns minutos." };
    await PAY.requestPayout(me, toCents(fd.get("amount")));
    revalidatePath("/carteira");
    return { ok: "Saque pedido! Avisamos assim que cair na sua conta." };
  });
}

/** "Sair de todos os aparelhos": invalida todas as sessões e entra de novo só neste */
export async function logoutEverywhereAction() {
  const me = await requireUser();
  await db.update(users).set({ sessionVersion: sql`${users.sessionVersion} + 1` }).where(eq(users.id, me.id));
  await createSession({ userId: me.id, role: me.role });
  revalidatePath("/conta");
}

// ======================= MODERAÇÃO DE CONTAS (admin) =======================
async function modAction(fn: (admin: CurrentUser, id: string, reason: string) => Promise<void>, fd: FormData, ok: string): Promise<ActionState> {
  return guard(async () => {
    const admin = await requireUser("ADMIN");
    if (admin.role !== "ADMIN") return { error: "Apenas a equipe da Influ." };
    await fn(admin, str(fd, "userId"), str(fd, "reason"));
    revalidatePath(`/admin/usuarios/${str(fd, "userId")}`); revalidatePath("/admin/usuarios");
    return { ok };
  });
}
export async function warnUserAction(_: ActionState, fd: FormData) { return modAction(MOD.warn, fd, "Advertência registrada e enviada."); }
export async function clearWarningsAction(_: ActionState, fd: FormData) { return modAction(MOD.clearWarnings, fd, "Advertências zeradas."); }
export async function suspendUserAction(_: ActionState, fd: FormData) {
  return modAction((a, id, r) => MOD.suspend(a, id, Number(str(fd, "days")), r), fd, "Conta suspensa.");
}
export async function banUserAction(_: ActionState, fd: FormData) {
  if (str(fd, "confirm").trim().toUpperCase() !== "BANIR") return { error: "Digite BANIR para confirmar." };
  return modAction(MOD.ban, fd, "Conta encerrada.");
}
export async function reactivateUserAction(_: ActionState, fd: FormData) { return modAction(MOD.reactivate, fd, "Conta reativada."); }
export async function adminDeleteUserAction(_: ActionState, fd: FormData) {
  if (str(fd, "confirm").trim().toUpperCase() !== "EXCLUIR") return { error: "Digite EXCLUIR para confirmar." };
  const r = await modAction(MOD.adminDelete, fd, "Conta excluída (dados pessoais apagados).");
  if (r?.ok) redirect("/admin/usuarios?excluida=1");
  return r;
}

// ======================= RESPONSÁVEL LEGAL (menores) =======================
export async function resendGuardianAction(_: ActionState, _fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    if (!(await rateLimit(`guardian:${me.id}`, 3, 3600))) return { error: "Já reenviamos algumas vezes. Tente de novo em uma hora." };
    const { sendGuardianConsent } = await import("@/lib/minors");
    await sendGuardianConsent(me.id);
    return { ok: "E-mail reenviado para o seu responsável." };
  });
}
/** Página pública do responsável: autoriza a conta (nome + CPF + aceite) */
export async function guardianConsentAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    if (fd.get("accept") !== "on") return { error: "Marque a autorização para continuar." };
    if (!(await rateLimit(`guardian-confirm:${await clientIp()}`, 10, 3600))) return { error: "Muitas tentativas. Tente de novo mais tarde." };
    const h = await headers();
    const { confirmConsent } = await import("@/lib/minors");
    await confirmConsent(str(fd, "token"), str(fd, "name"), str(fd, "cpf"), `IP ${await clientIp()} · ${h.get("user-agent") ?? ""}`);
    redirect("/responsavel/ok?tipo=conta");
  });
}
export async function guardianSignAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    if (fd.get("accept") !== "on") return { error: "Marque que leu e concorda com o contrato." };
    if (!(await rateLimit(`guardian-confirm:${await clientIp()}`, 10, 3600))) return { error: "Muitas tentativas. Tente de novo mais tarde." };
    const h = await headers();
    await D.guardianSign(str(fd, "token"), str(fd, "cpf"), `IP ${await clientIp()} · ${h.get("user-agent") ?? ""}`);
    redirect("/responsavel/ok?tipo=contrato");
  });
}

// ======================= REDES CONECTADAS (OAuth) =======================
export async function syncSocialNowAction(fd: FormData) {
  const me = await requireUser("INFLUENCER");
  if (!(await rateLimit(`social-sync:${me.id}`, 6, 3600))) return;
  const { syncAccount } = await import("@/lib/social-connect");
  const [row] = await db.select().from(socialAccounts).where(and(eq(socialAccounts.userId, me.id), eq(socialAccounts.platform, str(fd, "platform"))));
  if (row) await syncAccount(row);
  revalidatePath("/perfil/redes");
}
export async function disconnectSocialAction(fd: FormData) {
  const me = await requireUser("INFLUENCER");
  const { disconnect } = await import("@/lib/social-connect");
  await disconnect(me.id, str(fd, "platform") as "INSTAGRAM");
  revalidatePath("/perfil/redes");
}

// ======================= PLANO PRO =======================
export async function subscribeProAction(_: ActionState, _fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const until = await SUB.subscribe(me);
    revalidatePath("/", "layout");
    return { ok: `Pronto! Você é Pro até ${until.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.` };
  });
}
export async function autoRenewAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const on = fd.get("on") === "1";
    await SUB.setAutoRenew(me.id, on);
    revalidatePath("/planos");
    return { ok: on ? "Renovação automática ligada." : "Renovação automática desligada. O Pro vale até o fim do período já pago." };
  });
}
export async function grantProAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("ADMIN");
    const until = await SUB.grantPro(me, str(fd, "userId"), Number(str(fd, "days")), str(fd, "reason"));
    revalidatePath(`/admin/usuarios/${str(fd, "userId")}`);
    return { ok: `Pro de cortesia ativo até ${until.toLocaleDateString("pt-BR", { timeZone: "America/Sao_Paulo" })}.` };
  });
}

// ======================= HYPE DA COMUNIDADE =======================
export async function toggleHypeAction(targetId: string): Promise<{ error?: string; status?: import("@/lib/hype").HypeStatus }> {
  const me = await requireUser();
  try {
    await HY.toggleHype(me, targetId, await clientIp());
  } catch (e) {
    if (e instanceof D.DealError) return { error: e.message, status: await HY.hypeStatus(me, targetId) };
    throw e;
  }
  revalidatePath("/painel");
  return { status: await HY.hypeStatus(me, targetId) };
}

// ======================= CONVERSA ENTRE CRIADORES =======================
export async function peerInviteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    if (!(await rateLimit(`peer:${me.id}`, 10, 3600))) return { error: "Muitos convites em pouco tempo. Espere um pouco." };
    const t = await PEER.invite(me, str(fd, "toId"), str(fd, "topic"));
    redirect(`/conversas/${t.id}`);
  });
}
export async function peerAnswerAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    const accept = fd.get("accept") === "1";
    await PEER.answer(me, str(fd, "id"), accept);
    revalidatePath(`/conversas/${str(fd, "id")}`);
    return { ok: accept ? "Convite aceito. Bora criar!" : "Convite recusado." };
  });
}
export async function peerSendAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    if (!(await rateLimit(`peer-msg:${me.id}`, 40, 600))) return { error: "Você está mandando mensagens rápido demais." };
    const masked = await PEER.send(me, str(fd, "id"), str(fd, "text"));
    revalidatePath(`/conversas/${str(fd, "id")}`);
    return masked ? { ok: "Enviada. Ocultamos um contato externo: combinem tudo por aqui." } : undefined;
  });
}
export async function peerCloseAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    await PEER.close(me, str(fd, "id"));
    revalidatePath(`/conversas/${str(fd, "id")}`);
    return { ok: "Conversa encerrada." };
  });
}

// ======================= CATÁLOGO DE PRODUTOS (marca) =======================
export async function saveProductAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    if (!me.brand) return { error: "Complete o perfil da marca." };
    const name = cleanText(str(fd, "name")).slice(0, 80);
    if (name.length < 2) return { error: "Dê um nome ao produto." };
    const priceRaw = str(fd, "price");
    const price = priceRaw ? toCents(priceRaw) : null;
    if (price !== null && (price < 0 || price > 100_000_000)) return { error: "Preço inválido." };
    const image = await saveImage(me.id, fd.get("image"));
    const values = {
      name, description: cleanText(str(fd, "description")).slice(0, 200) || null, price,
      url: safeHttpUrl(str(fd, "url")), ...(image ? { imageUrl: image } : {}),
    };
    const id = str(fd, "id");
    if (id) {
      const cur = await db.query.brandProducts.findFirst({ where: eq(brandProducts.id, id) });
      if (!cur || cur.brandId !== me.brand.id) return { error: "Produto não encontrado." };
      await db.update(brandProducts).set(values).where(eq(brandProducts.id, id));
    } else {
      await PROD.assertProductSlot(me, me.brand.id);
      await db.insert(brandProducts).values({ ...values, brandId: me.brand.id });
    }
    revalidatePath("/perfil/produtos");
    return { ok: id ? "Produto atualizado." : "Produto adicionado ao catálogo." };
  });
}
export async function toggleProductAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const cur = await db.query.brandProducts.findFirst({ where: eq(brandProducts.id, str(fd, "id")) });
    if (!cur || cur.brandId !== me.brand?.id) return { error: "Produto não encontrado." };
    if (fd.get("delete") === "1") {
      await db.delete(brandProducts).where(eq(brandProducts.id, cur.id));
      // tira o produto das campanhas que o citavam
      await db.execute(sql`update campaigns set product_ids = array_remove(product_ids, ${cur.id}) where brand_id = ${me.brand!.id}`);
    } else await db.update(brandProducts).set({ active: !cur.active }).where(eq(brandProducts.id, cur.id));
    revalidatePath("/perfil/produtos");
    return { ok: fd.get("delete") === "1" ? "Produto removido." : cur.active ? "Produto escondido." : "Produto visível de novo." };
  });
}

/** "Duplicar campanha": copia tudo (inclusive produtos) como nova campanha aberta. Bom para separar por produto. */
export async function duplicateCampaignAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const c = await db.query.campaigns.findFirst({ where: eq(campaigns.id, str(fd, "id")) });
    if (!c || c.brandId !== me.brand?.id) return { error: "Campanha não encontrada." };
    await assertCampaignSlot(me);
    const [n] = await db.insert(campaigns).values({
      brandId: c.brandId, title: `${c.title} (cópia)`.slice(0, 120), description: c.description, summary: c.summary, deliverables: c.deliverables,
      imageUrl: c.imageUrl, tags: c.tags, niches: c.niches, platforms: c.platforms, budget: c.budget, tier: me.brand!.tier,
      city: c.city, state: c.state, productIds: await PROD.ownProductIds(c.brandId, c.productIds),
    }).returning();
    redirect(`/campanhas/${n.id}?copia=1`);
  });
}

// ======================= CAMPANHA DISTRIBUÍDA =======================
async function signatureMeta() {
  const h = await headers();
  return `IP ${await clientIp()} · ${h.get("user-agent")?.slice(0, 120) ?? ""}`;
}
export async function createDistributedAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    if (fd.get("aceite") !== "on") return { error: "Leia e marque o aceite do termo de adesão." };
    const region = str(fd, "region");
    const dc = await DIST.createDistributed(me, {
      title: str(fd, "title"), summary: str(fd, "summary"), description: str(fd, "description"), deliverables: str(fd, "deliverables"),
      platforms: list(fd, "platforms").filter((p) => (PLATFORMS as readonly string[]).includes(p)),
      niches: list(fd, "niches").filter((n) => NICHES.includes(n)), productIds: list(fd, "productIds"),
      amountPerSlot: toCents(fd.get("amountPerSlot")), slots: Number(str(fd, "slots")) || 0, targetTiers: list(fd, "targetTiers"),
      region: region === "UF" || region === "CIDADE" ? region : "BR", approval: str(fd, "approval") === "MANUAL" ? "MANUAL" : "AUTO",
      deadlineDays: Number(str(fd, "deadlineDays")) || 10, imageUrl: await saveImage(me.id, fd.get("image")),
    }, await signatureMeta());
    revalidatePath("/", "layout");
    redirect(`/distribuidas/${dc.id}?nova=1`);
  });
}
export async function joinDistributedAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    if (fd.get("aceite") !== "on") return { error: "Leia e marque o aceite do termo de adesão." };
    if (!(await rateLimit(`dist-join:${me.id}`, 20, 3600))) return { error: "Muitas tentativas. Espere um pouco." };
    const r = await DIST.join(me, str(fd, "id"), await signatureMeta(), str(fd, "message"));
    if (r.deal) redirect(`/parcerias/${r.deal.id}`);
    revalidatePath(`/distribuidas/${str(fd, "id")}`);
    return { ok: "Candidatura enviada! A marca escolhe os participantes e você recebe um aviso." };
  });
}
export async function answerDistributedAppsAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const id = str(fd, "id"), ids = list(fd, "apps");
    if (!ids.length) return { error: "Marque pelo menos um candidato." };
    if (fd.get("decision") === "reject") {
      const n = await DIST.rejectApplications(me, id, ids);
      revalidatePath(`/distribuidas/${id}`); return { ok: `${n} candidatura(s) recusada(s).` };
    }
    const r = await DIST.approveApplications(me, id, ids, await signatureMeta());
    revalidatePath(`/distribuidas/${id}`);
    return { ok: `${r.ok} criador(es) aprovado(s) e com a vaga paga.${r.skipped.length ? ` ${r.skipped.length} não entraram: ${r.skipped[0]}` : ""}` };
  });
}
export async function distributedBulkAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const id = str(fd, "id"), what = str(fd, "what");
    let msg = "Feito!";
    if (what === "approveAll") { const n = await DIST.approveAllDelivered(me, id); msg = n ? `${n} entrega(s) aprovada(s) e paga(s).` : "Nenhuma entrega esperando aprovação."; }
    else if (what === "cancelLate") { await DIST.cancelLateSlot(me, id, str(fd, "dealId")); msg = "Vaga cancelada e valor devolvido para a sua carteira."; }
    else if (what === "close") { const r = await DIST.closeDistributed(me, id); msg = `Campanha encerrada.${r ? ` ${brl(r)} da verba não usada voltaram para a sua carteira.` : ""}`; }
    revalidatePath(`/distribuidas/${id}`); revalidatePath("/carteira");
    return { ok: msg };
  });
}

// ======================= LISTA DE ESPERA =======================
export async function joinWaitlistAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    if (!(await rateLimit(`waitlist:ip:${await clientIp()}`, 8, 3600))) return { error: "Muitos cadastros a partir desta rede. Tente de novo mais tarde." };
    const W = await import("@/lib/waitlist");
    const h = await headers();
    const socials = PLATFORMS.map((p) => ({ platform: p, handle: str(fd, `handle_${p}`), followers: Number(str(fd, `followers_${p}`).replace(/\D/g, "")) || 0 }))
      .filter((s) => s.handle || s.followers);
    const e = await W.join({
      kind: str(fd, "kind"), name: str(fd, "name"), email: str(fd, "email"), phone: str(fd, "phone"), city: str(fd, "city"), state: str(fd, "state"), ref: str(fd, "ref"),
      birthDate: str(fd, "birthDate"), guardian: { name: str(fd, "guardianName"), email: str(fd, "guardianEmail"), taxId: str(fd, "guardianTaxId"), relation: str(fd, "guardianRelation") },
      handle: str(fd, "handle"), socials, niches: list(fd, "niches"), contentTypes: list(fd, "contentTypes"),
      priceFrom: toCents(fd.get("priceFrom")), acceptsBarter: fd.get("acceptsBarter") === "on", inPerson: fd.get("inPerson") === "on", bio: str(fd, "bio"),
      companyName: str(fd, "companyName"), segment: str(fd, "segment"), monthlyBudget: toCents(fd.get("monthlyBudget")), website: str(fd, "website"),
      lookingFor: str(fd, "lookingFor"), campaignIdea: str(fd, "campaignIdea"),
      consent: fd.get("consent") === "on", whatsappOptIn: fd.get("whatsappOptIn") === "on",
    }, `IP ${await clientIp()} · ${h.get("user-agent") ?? ""}`);
    return { ok: "Quase lá! Enviamos um link para o seu e-mail: confirme para garantir seu lugar na fila.", data: { below: W.belowMin(e), email: e.email } };
  });
}

export async function waitlistReviewAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    await requireUser("ADMIN");
    const W = await import("@/lib/waitlist");
    const what = str(fd, "what");
    if (what === "recommended") { const n = await W.approveRecommended(); return { ok: `${n} recomendado(s) aprovado(s).` }; }
    const ids = list(fd, "ids");
    if (!ids.length) return { error: "Marque pelo menos um cadastro." };
    const status = what === "reject" ? "RECUSADO" : what === "reset" ? "PENDENTE" : "APROVADO";
    const n = await W.review(ids, status);
    revalidatePath("/admin/lista");
    return { ok: `${n} cadastro(s) ${status === "APROVADO" ? "aprovado(s)" : status === "RECUSADO" ? "recusado(s)" : "voltaram para pendente"}.` };
  });
}

export async function waitlistNoteAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    await requireUser("ADMIN");
    const { waitlist } = await import("@/db");
    await db.update(waitlist).set({ adminNote: cleanText(str(fd, "note")).slice(0, 300) || null }).where(eq(waitlist.id, str(fd, "id")));
    return { ok: "Anotação salva." };
  });
}

export async function waitlistActivateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    await requireUser("ADMIN");
    if (str(fd, "confirm").toUpperCase() !== "ATIVAR") return { error: "Digite ATIVAR para confirmar." };
    const W = await import("@/lib/waitlist");
    const r = await W.activateApproved();
    revalidatePath("/admin/lista");
    return { ok: `${r.created} conta(s) criada(s) e avisada(s) por e-mail. ${r.boosted} pessoa(s) ganharam 7 dias de destaque pelas indicações.${r.failed.length ? ` Não ativadas: ${r.failed.join(" · ")}` : ""}` };
  });
}

export async function waitlistPurgeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    await requireUser("ADMIN");
    if (str(fd, "confirm").toUpperCase() !== "APAGAR LISTA") return { error: "Digite APAGAR LISTA para confirmar." };
    const W = await import("@/lib/waitlist");
    const n = await W.purge();
    revalidatePath("/admin/lista");
    return { ok: `Lista encerrada: ${n} pré-cadastro(s) apagado(s). As contas ativadas continuam normais.` };
  });
}


// ======================= DESAFIOS ABERTOS =======================
export async function createChallengeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const c = await CH.createChallenge(me, {
      title: str(fd, "title"), description: str(fd, "description"), rules: str(fd, "rules"), prize: str(fd, "prize"),
      platforms: list(fd, "platforms"), days: Number(str(fd, "days")) || 14, imageUrl: await saveImage(me.id, fd.get("image")),
    });
    redirect(`/desafios/${c.id}?novo=1`);
  });
}
export async function enterChallengeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    await CH.enterChallenge(me, str(fd, "id"), str(fd, "url"), str(fd, "note"));
    revalidatePath(`/desafios/${str(fd, "id")}`);
    return { ok: "Participação enviada! A marca vai ver seu post. Boa sorte 🍀" };
  });
}
export async function reviewEntryAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    const st = str(fd, "status");
    await CH.reviewEntry(me, str(fd, "entryId"), st === "DESTAQUE" ? "DESTAQUE" : st === "RECUSADO" ? "RECUSADO" : "ENVIADO");
    revalidatePath(`/desafios/${str(fd, "id")}`);
    return { ok: st === "DESTAQUE" ? "Destaque escolhido! O criador foi avisado." : "Atualizado." };
  });
}
export async function closeChallengeAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser();
    await CH.closeChallenge(me, str(fd, "id"));
    revalidatePath(`/desafios/${str(fd, "id")}`);
    return { ok: "Desafio encerrado." };
  });
}

// ======================= AFILIADOS =======================
export async function saveAffiliateProgramAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    await AFF.saveProgram(me, { benefit: str(fd, "benefit"), commissionPercent: Number(str(fd, "commissionPercent").replace(",", ".")), description: str(fd, "description"), active: fd.get("active") === "on" });
    revalidatePath("/afiliados");
    return { ok: "Programa de afiliados salvo." };
  });
}
export async function joinAffiliateAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    const c = await AFF.joinProgram(me, str(fd, "programId"), str(fd, "code"));
    revalidatePath("/afiliados");
    return { ok: `Pronto! Seu cupom é ${c.code}. Divulgue e ganhe a cada venda.` };
  });
}
export async function payCommissionsAction(_: ActionState): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("BRAND");
    const r = await AFF.payCommissions(me);
    revalidatePath("/afiliados");
    return { ok: `${brl(r.total)} em comissões pagas para ${r.creators} criador(es).` };
  });
}

// ======================= PÚBLICO PELO PRINT =======================
// O criador manda 1 a 3 prints da tela "Público" do Instagram; a IA lê e preenche gênero, idade e cidade.
export async function audiencePrintAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    const inf = me.influencer!;
    if (inf.audienceSource === "INSTAGRAM") return { error: "Seu público já vem direto do Instagram conectado." };
    const { readAudiencePrints, visionEnabled } = await import("@/lib/ai");
    if (!visionEnabled()) return { error: "A leitura automática está fora do ar agora. Preencha os campos à mão, por favor." };
    const files = ["print1", "print2", "print3"].map((k) => fd.get(k)).filter((f): f is File => f instanceof File && f.size > 0);
    if (!files.length) return { error: "Envie pelo menos um print da tela de Público do Instagram." };
    const urls: string[] = [];
    const images: { mime: string; b64: string }[] = [];
    for (const f of files) {
      const u = await saveImage(me.id, f); // valida tipo e tamanho
      if (!u) continue;
      urls.push(u);
      images.push({ mime: f.type, b64: Buffer.from(await f.arrayBuffer()).toString("base64") });
    }
    const read = await readAudiencePrints(images);
    if (!read) return { error: "Não conseguimos ler os prints agora. Tente de novo em instantes ou preencha à mão." };
    const { normalize, sane, saveAudience } = await import("@/lib/audience");
    const a = normalize(read);
    if (!read.isInstagramAudience || !sane(a)) {
      return { error: "Esses prints não parecem ser da tela de Público do Instagram. Abra Painel profissional → Seguidores e tire o print das cidades, idade e gênero." };
    }
    await saveAudience(inf.id, a, "PRINT", { proofUrls: urls });
    const { notifyAdmins } = await import("@/lib/notify");
    await notifyAdmins({ kind: "CONTA", group: true, link: "/admin/conferencias", title: "Prints de público lidos pela IA", body: `${me.name} preencheu o público pelo print.` });
    revalidatePath("/perfil");
    revalidatePath(`/influenciadores/${me.id}`);
    const parts = [a.femalePct != null ? `${a.femalePct}% mulheres` : null, Object.keys(a.ages).length ? "faixa etária" : null, a.topCity ? `cidade principal ${a.topCity}` : null].filter(Boolean);
    return { ok: `Pronto! Lemos ${parts.join(", ")}. Confira abaixo e, se algo estiver errado, corrija e salve.` };
  });
}

/** Admin: descarta um público lido de print que não confere (volta a ficar em branco) */
export async function discardAudiencePrintAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    await requireUser("ADMIN");
    const [p] = await db.update(influencerProfiles).set({
      audienceSource: null, audienceFemalePct: null, audienceGender: null, audienceAge: null, audienceAges: {}, audienceTopCity: null, audienceUpdatedAt: new Date(),
    }).where(and(eq(influencerProfiles.id, str(fd, "id")), eq(influencerProfiles.audienceSource, "PRINT"))).returning({ userId: influencerProfiles.userId });
    if (!p) return { error: "Não encontrado." };
    const { notify } = await import("@/lib/notify");
    await notify({ userId: p.userId, kind: "CONTA", link: "/perfil#print-publico", title: "Seu público precisa ser enviado de novo",
      body: cleanText(str(fd, "note")).slice(0, 200) || "Não conseguimos confirmar os prints. Envie os prints da tela de Público do Instagram de novo." });
    revalidatePath("/admin/conferencias");
    return { ok: "Descartado e criador avisado." };
  });
}

// ======================= VERIFICAÇÃO POR PRINT =======================
export async function socialProofAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    const proofUrl = await saveImage(me.id, fd.get("proof"));
    if (!proofUrl) return { error: "Envie o print do seu perfil mostrando o @ e o número." };
    const r = await db.update(socialAccounts).set({ proofUrl, proofStatus: "PENDENTE", proofNote: null, proofReviewedAt: null })
      .where(and(eq(socialAccounts.id, str(fd, "id")), eq(socialAccounts.userId, me.id), eq(socialAccounts.verified, false))).returning({ id: socialAccounts.id });
    if (!r.length) return { error: "Rede não encontrada." };
    const { notifyAdmins } = await import("@/lib/notify");
    await notifyAdmins({ kind: "CONTA", group: true, link: "/admin/conferencias", title: "Prints de redes para conferir", body: `${me.name} enviou um print.` });
    revalidatePath("/perfil/redes");
    return { ok: "Print enviado! A equipe confere em até 2 dias úteis." };
  });
}
export async function reviewProofAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    await requireUser("ADMIN");
    const ok = str(fd, "decision") === "approve";
    const followers = Number(str(fd, "followers").replace(/\D/g, ""));
    const [a] = await db.update(socialAccounts).set({
      proofStatus: ok ? "APROVADO" : "RECUSADO", proofNote: cleanText(str(fd, "note")).slice(0, 200) || null, proofReviewedAt: new Date(),
      ...(ok && followers > 0 ? { followers } : {}),
    }).where(eq(socialAccounts.id, str(fd, "id"))).returning();
    if (!a) return { error: "Não encontrado." };
    await syncFollowers(a.userId);
    const { notify } = await import("@/lib/notify");
    await notify({ userId: a.userId, kind: "CONTA", link: "/perfil/redes",
      title: ok ? `✓ ${PLATFORM_LABEL[a.platform]} conferido pela Influ` : `Print do ${PLATFORM_LABEL[a.platform]} não aprovado`,
      body: ok ? "Seu número agora aparece com o selo de conferido." : (a.proofNote ?? "Envie um print mais nítido, mostrando o @ e o número.") });
    revalidatePath("/admin/conferencias");
    return { ok: ok ? "Aprovado." : "Recusado." };
  });
}

export async function telegramVerifyAction(_: ActionState, fd: FormData): Promise<ActionState> {
  return guard(async () => {
    const me = await requireUser("INFLUENCER");
    if (!(await rateLimit(`telegram:${me.id}`, 10, 3600))) return { error: "Muitas tentativas. Tente de novo em uma hora." };
    const { verifyChannel } = await import("@/lib/telegram");
    const r = await verifyChannel(me.id, str(fd, "channel"));
    revalidatePath("/perfil/redes");
    return { ok: `Telegram verificado ✓ ${r.handle} com ${r.followers.toLocaleString("pt-BR")} inscritos.` };
  });
}
