// ============================================================
// LISTA DE ESPERA (pré-lançamento)
//
// 1. Criadores e marcas fazem o pré-cadastro (o máximo de informação possível) e confirmam o e-mail.
// 2. Cada pessoa ganha um link de indicação: cada indicado que confirma o e-mail a faz subir
//    10 posições na fila. Quem indicar alguém que vira conta ganha 7 dias de DESTAQUE grátis no lançamento.
// 3. Criadores precisam de 3.000 numa rede principal (MIN_MAIN_NETWORK). Abaixo disso entram como 🌱 Semente no lançamento
//    guardado ("te avisamos quando chegar lá"), mas não entra no lançamento.
// 4. O admin faz a curadoria (o sistema marca os "recomendados") e, no dia, clica em "Ativar contas":
//    cada aprovado vira uma conta de verdade, com perfil preenchido, e recebe o e-mail "defina sua senha".
// ============================================================
import "server-only";
import { createHash, randomBytes } from "crypto";
import bcrypt from "bcryptjs";
import { and, asc, desc, eq, inArray, isNotNull, isNull, lt, sql, type SQL } from "drizzle-orm";
import { db, waitlist, users, influencerProfiles, brandProfiles, socialAccounts, passwordResets, boosts } from "@/db";
import type { WaitlistEntry } from "@/db/schema";
import { DealError } from "./deals";
import { appUrl, emailLayout, esc, sendEmail } from "./email";
import { cleanText } from "./moderation";
import { safeHttpUrl } from "./security";
import { MIN_MAIN_NETWORK, MAIN_NETWORKS, isSeedBy, SOCIAL_URL, NICHES, PLATFORMS, PLATFORM_LABEL, STATES, brandTier, influencerTier, brl } from "./constants";
import { ageFrom, checkGuardian, MIN_AGE, ADULT_AGE } from "./minors";
import { TERMS_VERSION } from "./legal";

export const REF_BOOST_DAYS = 7;
export const REF_JUMP = 10; // posições que cada indicação confirmada faz subir
const hash = (t: string) => createHash("sha256").update(t).digest("hex");

export const waitlistOpen = () => process.env.WAITLIST_MODE === "1";
/** Data de lançamento (LAUNCH_DATE=AAAA-MM-DD), para a contagem regressiva */
export function launchDate() {
  const v = process.env.LAUNCH_DATE;
  if (!v || !/^\d{4}-\d{2}-\d{2}$/.test(v)) return null;
  return new Date(`${v}T09:00:00-03:00`);
}

export const socialUrl = (platform: string, handle: string) => (SOCIAL_URL[platform] ?? "https://") + handle.replace(/^@/, "");

export type JoinInput = {
  kind: string; name: string; email: string; phone: string; city: string; state: string; ref: string;
  birthDate: string; guardian: { name: string; email: string; taxId: string; relation: string };
  handle: string; socials: { platform: string; handle: string; followers: number }[]; niches: string[]; contentTypes: string[];
  priceFrom: number; acceptsBarter: boolean; inPerson: boolean; bio: string;
  companyName: string; segment: string; monthlyBudget: number; website: string; lookingFor: string; campaignIdea: string;
  consent: boolean; whatsappOptIn: boolean;
};

/** Quanto do pré-cadastro foi preenchido (0–100): ajuda a curadoria e incentiva completar */
export function completeness(e: Pick<WaitlistEntry, "kind" | "phone" | "socials" | "niches" | "contentTypes" | "priceFrom" | "bio" | "companyName" | "segment" | "monthlyBudget" | "website" | "lookingFor" | "campaignIdea">) {
  const checks = e.kind === "INFLUENCER"
    ? [!!e.phone, e.socials.length > 0, e.socials.length > 1, e.niches.length > 0, e.contentTypes.length > 0, !!e.priceFrom, (e.bio ?? "").length > 20]
    : [!!e.phone, !!e.companyName, !!e.segment, !!e.monthlyBudget, !!e.website || e.socials.length > 0, (e.lookingFor ?? "").length > 5, (e.campaignIdea ?? "").length > 5];
  return Math.round((checks.filter(Boolean).length / checks.length) * 100);
}
/** Criador sem 3.000 numa rede principal: entra como 🌱 Semente */
export const belowMin = (e: Pick<WaitlistEntry, "kind" | "socials">) => e.kind === "INFLUENCER" && isSeedBy(e.socials);
/** "Recomendado" para o lançamento: e-mail confirmado, mínimo atingido e perfil bem preenchido */
export const recommended = (e: WaitlistEntry) => !!e.confirmedAt && !belowMin(e) && completeness(e) >= 60;

// ---------------- entrar na lista ----------------
export async function join(f: JoinInput, meta: string) {
  if (f.kind !== "INFLUENCER" && f.kind !== "BRAND") throw new DealError("Escolha se você é criador ou marca.");
  const name = cleanText(f.name.trim()).slice(0, 80);
  if (name.split(/\s+/).length < 2) throw new DealError("Informe seu nome completo.");
  const email = f.email.trim().toLowerCase();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) throw new DealError("E-mail inválido.");
  if (f.city.trim().length < 2 || !STATES.includes(f.state)) throw new DealError("Informe cidade e estado.");
  if (!f.consent) throw new DealError("Para entrar na lista, aceite os Termos e a Política de Privacidade.");
  if (await db.query.users.findFirst({ where: eq(users.email, email) })) throw new DealError("Este e-mail já tem conta na Influ. É só entrar.");
  const existing = await db.query.waitlist.findFirst({ where: eq(waitlist.email, email) });
  if (existing?.confirmedAt) throw new DealError("Você já está na lista! Procure o e-mail de confirmação para ver sua posição.");

  let creator = {};
  let brand = {};
  if (f.kind === "INFLUENCER") {
    const age = ageFrom(f.birthDate);
    if (age === null || age > 110) throw new DealError("Informe sua data de nascimento.");
    if (age < MIN_AGE) throw new DealError("A Influ é para quem tem 13 anos ou mais.");
    const guardian = age < ADULT_AGE ? checkGuardian(f.guardian, email) : null;
    const socials = f.socials.filter((s) => (PLATFORMS as readonly string[]).includes(s.platform) && s.followers > 0)
      .map((s) => ({ platform: s.platform, handle: "@" + (s.handle || f.handle).replace(/^@/, "").replace(/\s/g, "").slice(0, 40), followers: Math.min(s.followers, 900_000_000) }));
    if (!socials.length) throw new DealError("Informe pelo menos uma rede com o número de seguidores.");
    creator = {
      birthDate: f.birthDate, guardian: guardian ? { name: guardian.guardianName, email: guardian.guardianEmail, taxId: guardian.guardianTaxId, relation: guardian.guardianRelation } : null,
      handle: "@" + (f.handle || socials[0].handle).replace(/^@/, "").replace(/\s/g, "").slice(0, 40), socials,
      followers: socials.reduce((a, s) => a + s.followers, 0), niches: f.niches.filter((n) => NICHES.includes(n)).slice(0, 5),
      contentTypes: f.contentTypes.slice(0, 8), priceFrom: f.priceFrom > 0 ? f.priceFrom : null,
      acceptsBarter: f.acceptsBarter, inPerson: f.inPerson, bio: cleanText(f.bio).slice(0, 400) || null,
    };
  } else {
    if (f.companyName.trim().length < 2) throw new DealError("Informe o nome da empresa.");
    // redes da marca: opcionais (só o @; seguidores se quiser) — ajudam o criador a confiar e o admin na curadoria
    const socials = f.socials.filter((s) => (PLATFORMS as readonly string[]).includes(s.platform) && s.handle.replace(/^@/, "").trim())
      .map((s) => ({ platform: s.platform, handle: "@" + s.handle.replace(/^@/, "").replace(/\s/g, "").slice(0, 40), followers: Math.max(0, Math.min(s.followers || 0, 900_000_000)) }));
    brand = {
      socials, handle: socials[0]?.handle ?? null, followers: socials.reduce((a, s) => a + s.followers, 0),
      companyName: cleanText(f.companyName.trim()).slice(0, 80), segment: NICHES.includes(f.segment) ? f.segment : "lifestyle",
      monthlyBudget: f.monthlyBudget > 0 ? f.monthlyBudget : null, website: safeHttpUrl(f.website),
      lookingFor: cleanText(f.lookingFor).slice(0, 400) || null, campaignIdea: cleanText(f.campaignIdea).slice(0, 600) || null,
    };
  }
  const token = randomBytes(24).toString("base64url");
  const values = {
    kind: f.kind, name, email, phone: f.phone.replace(/[^\d+]/g, "").slice(0, 20) || null, city: cleanText(f.city.trim()).slice(0, 60), state: f.state,
    ...creator, ...brand, consentAt: new Date(), consentMeta: meta.slice(0, 300), whatsappOptIn: f.whatsappOptIn,
    confirmTokenHash: hash(token), referredBy: f.ref && f.ref !== existing?.refCode ? f.ref.slice(0, 20) : existing?.referredBy ?? null,
  };
  const [e] = existing
    ? await db.update(waitlist).set(values).where(eq(waitlist.id, existing.id)).returning()
    : await db.insert(waitlist).values({ ...values, refCode: await newRefCode(name) }).returning();
  sendConfirm(e, token);
  return e;
}

async function newRefCode(name: string) {
  const base = name.normalize("NFD").replace(/[^a-zA-Z]/g, "").toUpperCase().slice(0, 6) || "INFLU";
  for (let i = 0; i < 5; i++) {
    const code = `${base}${randomBytes(2).toString("hex").toUpperCase()}`;
    if (!(await db.query.waitlist.findFirst({ where: eq(waitlist.refCode, code) }))) return code;
  }
  return randomBytes(5).toString("hex").toUpperCase();
}

function sendConfirm(e: WaitlistEntry, token: string) {
  sendEmail({
    to: e.email, kind: "LISTA", subject: "Confirme seu lugar na lista da Influ",
    html: emailLayout({
      title: "Falta só confirmar 👋",
      paragraphs: [`Oi, ${esc(e.name.split(" ")[0])}! Recebemos seu pré-cadastro como <b>${e.kind === "BRAND" ? "marca" : "criador(a) de conteúdo"}</b>.`,
        "Confirme o e-mail para garantir seu lugar. No lançamento, sua conta é criada automaticamente com o que você preencheu.",
        `Quer ver como vai funcionar? <a href="${appUrl()}/como-funciona?tipo=${e.kind === "BRAND" ? "marca" : "criador"}">Veja a demonstração passo a passo</a>.`],
      cta: { label: "Confirmar meu e-mail", url: `${appUrl()}/lista-de-espera/confirmar?t=${token}` },
      note: "Não foi você? É só ignorar este e-mail.",
    }),
  });
}

export async function confirm(token: string) {
  if (!token) return null;
  const e = await db.query.waitlist.findFirst({ where: eq(waitlist.confirmTokenHash, hash(token)) });
  if (!e) return null;
  if (!e.confirmedAt) {
    const [u] = await db.update(waitlist).set({ confirmedAt: new Date() }).where(eq(waitlist.id, e.id)).returning();
    return u;
  }
  return e;
}

export async function byCode(code: string) {
  return db.query.waitlist.findFirst({ where: eq(waitlist.refCode, code.toUpperCase()) });
}

/** Posição na fila (entre os confirmados do mesmo tipo), já com o bônus das indicações */
export async function standing(e: WaitlistEntry) {
  const [[{ ahead }], [{ refs }], [{ total }]] = await Promise.all([
    db.select({ ahead: sql<number>`count(*)::int` }).from(waitlist).where(and(eq(waitlist.kind, e.kind), isNotNull(waitlist.confirmedAt), lt(waitlist.createdAt, e.createdAt))),
    db.select({ refs: sql<number>`count(*)::int` }).from(waitlist).where(and(eq(waitlist.referredBy, e.refCode), isNotNull(waitlist.confirmedAt))),
    db.select({ total: sql<number>`count(*)::int` }).from(waitlist).where(and(eq(waitlist.kind, e.kind), isNotNull(waitlist.confirmedAt))),
  ]);
  return { position: Math.max(1, ahead + 1 - refs * REF_JUMP), refs, total, below: belowMin(e) };
}

// ---------------- painel do admin ----------------
export type ListFilter = { kind?: string; status?: string; q?: string; only?: string };
export async function adminList(f: ListFilter) {
  const where: SQL[] = [];
  if (f.kind === "INFLUENCER" || f.kind === "BRAND") where.push(eq(waitlist.kind, f.kind));
  if (f.status && ["PENDENTE", "APROVADO", "RECUSADO", "ATIVADO"].includes(f.status)) where.push(eq(waitlist.status, f.status));
  if (f.q?.trim()) { const k = `%${f.q.trim()}%`; where.push(sql`(${waitlist.name} ilike ${k} or ${waitlist.email} ilike ${k} or ${waitlist.city} ilike ${k} or ${waitlist.companyName} ilike ${k} or ${waitlist.handle} ilike ${k})`); }
  if (f.only === "confirmados") where.push(isNotNull(waitlist.confirmedAt));
  if (f.only === "nao-confirmados") where.push(isNull(waitlist.confirmedAt));
  const rows = await db.select({ e: waitlist, refs: sql<number>`(select count(*)::int from waitlist r where r.referred_by = "waitlist"."ref_code" and r.confirmed_at is not null)` })
    .from(waitlist).where(where.length ? and(...where) : undefined).orderBy(desc(waitlist.createdAt)).limit(1000);
  let list = rows.map(({ e, refs }) => ({ ...e, refs, pct: completeness(e), rec: recommended(e), below: belowMin(e) }));
  if (f.only === "recomendados") list = list.filter((x) => x.rec);
  if (f.only === "abaixo") list = list.filter((x) => x.below);
  return list;
}
export type AdminRow = Awaited<ReturnType<typeof adminList>>[number];

export async function stats() {
  const r = await db.execute(sql`select
    count(*)::int as total,
    count(*) filter (where confirmed_at is not null)::int as confirmed,
    count(*) filter (where kind = 'INFLUENCER' and confirmed_at is not null)::int as creators,
    count(*) filter (where kind = 'BRAND' and confirmed_at is not null)::int as brands,
    count(*) filter (where kind = 'INFLUENCER' and not exists (select 1 from jsonb_array_elements(socials) x
      where x->>'platform' = any(${`{${MAIN_NETWORKS.join(",")}}`}::text[]) and (x->>'followers')::int >= ${MIN_MAIN_NETWORK}))::int as below,
    count(*) filter (where status = 'APROVADO')::int as approved,
    count(*) filter (where status = 'ATIVADO')::int as activated,
    count(*) filter (where referred_by is not null and confirmed_at is not null)::int as referred
    from waitlist`);
  const cities = await db.execute(sql`select city || '/' || state as city, count(*)::int as n from waitlist where confirmed_at is not null group by 1 order by 2 desc limit 6`);
  const niches = await db.execute(sql`select n as niche, count(*)::int from waitlist, unnest(case when kind = 'BRAND' then array[segment] else niches end) n where confirmed_at is not null group by 1 order by 2 desc limit 6`);
  type K = "total" | "confirmed" | "creators" | "brands" | "below" | "approved" | "activated" | "referred";
  return { ...(r.rows[0] as Record<K, number>), cities: cities.rows as { city: string; n: number }[], niches: niches.rows as { niche: string; count: number }[] };
}

export async function review(ids: string[], status: "APROVADO" | "RECUSADO" | "PENDENTE") {
  if (!ids.length) return 0;
  const r = await db.update(waitlist).set({ status, reviewedAt: new Date() })
    .where(and(inArray(waitlist.id, ids), sql`${waitlist.status} <> 'ATIVADO'`)).returning({ id: waitlist.id, kind: waitlist.kind, followers: waitlist.followers });
  return r.length;
}

/** Aprova de uma vez todos os recomendados ainda pendentes */
export async function approveRecommended() {
  const pend = await db.select().from(waitlist).where(eq(waitlist.status, "PENDENTE"));
  return review(pend.filter(recommended).map((e) => e.id), "APROVADO");
}

// ---------------- ativação (dia do lançamento) ----------------
/** Cria as contas dos aprovados (e-mail confirmado), manda "defina sua senha" e dá o destaque das indicações */
export async function activateApproved() {
  const list = await db.select().from(waitlist)
    .where(and(eq(waitlist.status, "APROVADO"), isNotNull(waitlist.confirmedAt), isNull(waitlist.userId))).orderBy(asc(waitlist.createdAt));
  let created = 0; const failed: string[] = [];
  for (const e of list) {
    try { await activateOne(e); created++; } catch (err) { failed.push(`${e.email}: ${(err as Error).message}`); }
  }
  const boosted = await rewardReferrers();
  return { created, failed, boosted };
}

async function activateOne(e: WaitlistEntry) {
  if (await db.query.users.findFirst({ where: eq(users.email, e.email) })) throw new DealError("e-mail já tem conta");
  const passwordHash = await bcrypt.hash(randomBytes(24).toString("hex"), 10); // ninguém sabe: a pessoa define pelo link
  const userId = await db.transaction(async (tx) => {
    const g = e.guardian;
    const [u] = await tx.insert(users).values({
      email: e.email, passwordHash, name: e.name, role: e.kind as "INFLUENCER" | "BRAND", city: e.city, state: e.state,
      phone: e.phone, whatsappOptIn: e.whatsappOptIn && !!e.phone,
      termsVersion: TERMS_VERSION, termsAcceptedAt: e.consentAt, // aceitou os Termos no pré-cadastro (com data, IP e navegador)
      ...(e.kind === "INFLUENCER" ? { birthDate: e.birthDate, ...(g ? { guardianName: g.name, guardianEmail: g.email, guardianTaxId: g.taxId, guardianRelation: g.relation } : {}) } : {}),
    }).returning();
    if (e.kind === "INFLUENCER") {
      const platforms = [...new Set(e.socials.map((s) => s.platform))];
      await tx.insert(influencerProfiles).values({
        userId: u.id, handle: e.handle ?? e.socials[0]?.handle ?? "@criador", bio: e.bio ?? "Criador de conteúdo na Influ.",
        niches: e.niches.length ? e.niches : ["lifestyle"], platforms, contentTypes: e.contentTypes.length ? e.contentTypes : ["Reels", "Stories"],
        followers: e.followers, engagementRate: 3, priceFrom: e.priceFrom ?? 10000, tier: influencerTier(e.followers),
        socialLinks: Object.fromEntries(e.socials.map((s) => [s.platform, socialUrl(s.platform, s.handle)])),
        seed: isSeedBy(e.socials), // 🌱 sem 3.000 numa rede principal: começa como Semente
      });
      if (e.socials.length) await tx.insert(socialAccounts).values(e.socials.map((s) => ({ userId: u.id, platform: s.platform, handle: s.handle, url: socialUrl(s.platform, s.handle), followers: s.followers })))
        .onConflictDoNothing();
    } else {
      const budget = e.monthlyBudget ?? 100000;
      await tx.insert(brandProfiles).values({
        userId: u.id, companyName: e.companyName ?? e.name, segment: e.segment ?? "lifestyle",
        description: e.campaignIdea ? `${e.companyName} na Influ. ${e.campaignIdea}` : `${e.companyName ?? e.name} na Influ.`,
        website: e.website, monthlyBudget: budget, tier: brandTier(budget), lookingFor: e.lookingFor,
        socialLinks: Object.fromEntries(e.socials.map((s) => [s.platform, socialUrl(s.platform, s.handle)])),
      });
    }
    await tx.update(waitlist).set({ status: "ATIVADO", userId: u.id, activatedAt: new Date() }).where(eq(waitlist.id, e.id));
    return u.id;
  });
  // link de "defina sua senha" (vale 7 dias, uso único)
  const token = randomBytes(32).toString("base64url");
  await db.insert(passwordResets).values({ userId, tokenHash: hash(token), expiresAt: new Date(Date.now() + 7 * 86400_000) });
  sendEmail({
    to: e.email, userId, kind: "LISTA", subject: "A Influ está no ar! Sua conta está pronta 🎉",
    html: emailLayout({
      title: `Sua conta está pronta, ${esc(e.name.split(" ")[0])}!`,
      paragraphs: [
        e.kind === "BRAND"
          ? `Criamos a conta da <b>${esc(e.companyName ?? e.name)}</b> com o que você preencheu na lista. Já dá para buscar criadores e abrir sua primeira campanha.`
          : belowMin(e)
            ? `Criamos seu perfil 🌱 Semente com o que você preencheu na lista. Você já participa da comunidade, dos desafios das marcas e dos cupons de afiliado. Quando tiver ${MIN_MAIN_NETWORK.toLocaleString("pt-BR")} numa rede principal, as parcerias pagas abrem sozinhas.`
            : "Criamos seu perfil com o que você preencheu na lista. Já dá para ver as campanhas abertas e montar sua vitrine de serviços.",
        "Para entrar, é só criar sua senha no botão abaixo. O link vale 7 dias e só funciona uma vez.",
      ],
      cta: { label: "Criar minha senha e entrar", url: `${appUrl()}/redefinir-senha?token=${token}&boas-vindas=1` },
      note: "Depois de entrar, vale completar o perfil: foto, capa e portfólio fazem diferença.",
    }),
  });
  if (e.kind === "INFLUENCER" && e.guardian) {
    const { sendGuardianConsent } = await import("./minors");
    await sendGuardianConsent(userId);
  }
}

/** Quem indicou alguém que virou conta ganha 7 dias de destaque grátis (uma vez) */
async function rewardReferrers() {
  const winners = await db.execute(sql`select distinct w.user_id as id from waitlist w
    where w.user_id is not null and exists (select 1 from waitlist r where r.referred_by = w.ref_code and r.status = 'ATIVADO')`);
  let n = 0;
  for (const { id } of winners.rows as { id: string }[]) {
    const u = await db.query.users.findFirst({ where: eq(users.id, id), with: { influencer: true, brand: true } });
    const tier = u?.influencer?.tier ?? u?.brand?.tier;
    if (!u || !tier) continue;
    const has = await db.query.boosts.findFirst({ where: and(eq(boosts.userId, id), eq(boosts.amount, 0), eq(boosts.kind, "PERFIL")) });
    if (has) continue;
    const now = new Date();
    await db.insert(boosts).values({ userId: id, kind: "PERFIL", tier, days: REF_BOOST_DAYS, amount: 0, startsAt: now, endsAt: new Date(now.getTime() + REF_BOOST_DAYS * 86400_000) });
    n++;
  }
  return n;
}

/** CSV para planilha (Excel/Google): uma linha por pré-cadastro */
export async function csv() {
  const rows = await adminList({});
  const cols = ["tipo", "status", "confirmado", "recomendado", "nome", "email", "whatsapp", "cidade", "uf", "empresa", "segmento", "verba_mensal", "@", "redes", "seguidores", "nichos", "preco_a_partir", "indicacoes", "perfil_%", "criado_em"];
  const q = (v: unknown) => `"${String(v ?? "").replace(/"/g, '""')}"`;
  const lines = rows.map((r) => [r.kind === "BRAND" ? "marca" : "criador", r.status, r.confirmedAt ? "sim" : "não", r.rec ? "sim" : "não", r.name, r.email, r.phone, r.city, r.state,
    r.companyName, r.segment, r.monthlyBudget ? brl(r.monthlyBudget) : "", r.handle, r.socials.map((s) => `${PLATFORM_LABEL[s.platform] ?? s.platform} ${s.handle} (${s.followers})`).join("; "),
    r.followers, r.niches.join(", "), r.priceFrom ? brl(r.priceFrom) : "", r.refs, r.pct, r.createdAt.toISOString()].map(q).join(";"));
  return "﻿" + [cols.join(";"), ...lines].join("\n");
}

/** Encerra a lista depois do lançamento: apaga TODOS os pré-cadastros (quem foi ativado continua com a conta).
 *  Bom para a LGPD: não guardamos dados que não têm mais finalidade. */
export async function purge() {
  const r = await db.delete(waitlist).returning({ id: waitlist.id });
  return r.length;
}
