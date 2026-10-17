// ============================================================
// Demo GRANDE e 100% fictícia: ~150 influenciadores, ~60 marcas,
// 3 agências e 6 meses de histórico (parcerias, receita, avaliações).
//
// Serve para a vitrine parecer viva e os gráficos do admin terem o que mostrar.
// Tudo é gerado com um "sorteio com semente": a demo sai SEMPRE igual,
// então os números do pitch não mudam a cada reset.
//
// ⚠️ Nada aqui é gente de verdade. Nomes, @ e números são inventados.
// ============================================================
import { sql } from "drizzle-orm";
import type * as Schema from "./schema";
import { boostPrice, brandTier, canInteract, influencerTier, NICHES, PLATFORMS, FEE_PERCENT, BOOST_PLANS, barterFee } from "../lib/constants";
import type { Tier } from "./schema";

type DB = typeof import("./index")["db"];

// ---------- sorteio com semente (mulberry32) ----------
function rng(seed: number) {
  return () => {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
let R = rng(20261016);
const pick = <T,>(a: readonly T[]) => a[Math.floor(R() * a.length)];
const between = (a: number, b: number) => a + Math.floor(R() * (b - a + 1));
const chance = (p: number) => R() < p;
const sample = <T,>(a: readonly T[], n: number) => [...a].sort(() => R() - 0.5).slice(0, n);
const DAY = 86400_000;
const ago = (days: number, extraHours = 0) => new Date(Date.now() - days * DAY - extraHours * 3600_000);

const F = ["Ana", "Beatriz", "Camila", "Daniela", "Eduarda", "Fernanda", "Gabriela", "Helena", "Isabela", "Júlia", "Larissa", "Mariana", "Natália", "Olívia", "Patrícia", "Rafaela", "Sofia", "Tatiane", "Valentina", "Yasmin", "Bruna", "Carol", "Lívia", "Manu", "Nicole", "Priscila", "Renata", "Thaís", "Vitória", "Luana"];
const M = ["André", "Bruno", "Caio", "Diego", "Eduardo", "Felipe", "Gustavo", "Henrique", "Igor", "João", "Kaique", "Lucas", "Matheus", "Nicolas", "Otávio", "Pedro", "Rafael", "Samuel", "Thiago", "Vinícius", "Davi", "Enzo", "Gabriel", "Leo", "Murilo", "Renan", "Wesley", "Arthur", "Breno", "Danilo"];
const L = ["Silva", "Souza", "Oliveira", "Santos", "Lima", "Costa", "Pereira", "Ferreira", "Almeida", "Rodrigues", "Gomes", "Martins", "Araújo", "Barbosa", "Ribeiro", "Carvalho", "Rocha", "Dias", "Moreira", "Nunes", "Teixeira", "Mendes", "Freitas", "Cardoso", "Campos", "Vieira", "Monteiro", "Pinto", "Moura", "Castro"];
const CITIES: [string, string][] = [["São Paulo", "SP"], ["Rio de Janeiro", "RJ"], ["Belo Horizonte", "MG"], ["Curitiba", "PR"], ["Porto Alegre", "RS"], ["Florianópolis", "SC"], ["Joinville", "SC"], ["Blumenau", "SC"], ["Salvador", "BA"], ["Recife", "PE"], ["Fortaleza", "CE"], ["Goiânia", "GO"], ["Brasília", "DF"], ["Campinas", "SP"], ["Santos", "SP"], ["Vitória", "ES"], ["Natal", "RN"], ["Manaus", "AM"], ["Belém", "PA"], ["Londrina", "PR"]];
const BRAND_A = ["Sabor", "Vila", "Casa", "Bella", "Nova", "Prime", "Verde", "Doce", "Ponto", "Bom", "Super", "Mundo", "Estilo", "Vida", "Pura", "Arte", "Mar", "Sol", "Flor", "Grão"];
const BRAND_B: Record<string, string[]> = {
  gastronomia: ["Burguer", "Pizzaria", "Café", "Doceria", "Açaí", "Padaria", "Empório"], moda: ["Moda", "Closet", "Ateliê", "Store", "Jeans"],
  beleza: ["Cosméticos", "Beauty", "Estética", "Make"], fitness: ["Fit", "Academia", "Suplementos", "Pilates"], tecnologia: ["Tech", "Apps", "Digital", "Eletrônicos"],
  pets: ["Pet", "Petshop", "Vet"], viagem: ["Turismo", "Viagens", "Hostel"], "casa e decoração": ["Decor", "Móveis", "Home"], finanças: ["Invest", "Pay", "Bank"],
  educação: ["Cursos", "Idiomas", "Escola"], saúde: ["Clínica", "Farma", "Odonto"], automotivo: ["Auto", "Motors", "Garage"], games: ["Games", "Play", "Arena"],
  esportes: ["Sports", "Bike", "Surf"], maternidade: ["Baby", "Kids", "Mamãe"], lifestyle: ["Lifestyle", "Concept", "Store"], humor: ["Shows", "Comedy"], música: ["Music", "Som", "Studio"],
};
const BIOS = ["Conteúdo leve e verdadeiro sobre", "Mostro o dia a dia com", "Dicas práticas de", "Testo e conto tudo sobre", "Apaixonada(o) por"];
const CAMP_T = ["Lançamento de inverno", "Inauguração da loja", "Semana do cliente", "Novo cardápio", "Black Friday", "Coleção primavera", "Aniversário da marca", "Promoção de fim de mês", "Lançamento do app", "Dia das Mães", "Volta às aulas", "Festival de verão"];
const FORMATS: [string, number | null][] = [["Reels", 30], ["Stories", null], ["Post no feed", null], ["Vídeo curto", 45], ["Carrossel", null], ["Menção em vídeo", 60], ["Live", 1800]];
const COMMENTS = ["Entrega impecável, recomendo!", "Muito profissional e rápida.", "Conteúdo ficou lindo, vamos repetir.", "Comunicação ótima do começo ao fim.", "Superou as expectativas.", "Briefing claro e pagamento certinho.", "Ótima parceria!", "Trouxe muitos clientes novos."];

function followersFor(tier: Tier) {
  if (tier === "BRONZE") return between(1_500, 9_800);
  if (tier === "PRATA") return between(10_500, 95_000);
  if (tier === "OURO") return between(105_000, 900_000);
  return between(1_050_000, 4_800_000);
}
const tierDist = (): Tier => { const r = R(); return r < 0.45 ? "BRONZE" : r < 0.8 ? "PRATA" : r < 0.95 ? "OURO" : "DIAMANTE"; };
const budgetFor = (t: Tier) => (t === "BRONZE" ? between(8, 48) * 10_000 : t === "PRATA" ? between(6, 28) * 100_000 : t === "OURO" ? between(4, 14) * 1_000_000 : between(16, 40) * 1_000_000);
// cadastros concentrados nos meses recentes = curva de crescimento
const signupDaysAgo = () => Math.floor(178 * Math.pow(R(), 1.5)) + 1;
const slug = (s: string) => s.toLowerCase().normalize("NFD").replace(/[^a-z0-9]/g, "");

async function chunked<T>(rows: T[], size: number, fn: (part: T[]) => Promise<unknown>) {
  for (let i = 0; i < rows.length; i += size) await fn(rows.slice(i, i + size));
}

export async function seedExtra(db: DB, S: typeof Schema, pass: string) {
  R = rng(20261016); // recomeça o sorteio: cada reset gera a mesma demo (as datas acompanham o dia de hoje)
  const { users, influencerProfiles, brandProfiles, socialAccounts, offers, campaigns, deals, messages, transactions, reviews, boosts, agencyProfiles, agencyMembers, notifications, coupons, couponUses, collabs, collabMessages } = S;

  // ---------------- influenciadores ----------------
  const infRows: (typeof users.$inferInsert)[] = [];
  const infMeta: { id: string; tier: Tier; followers: number; niches: string[]; platforms: string[]; price: number; name: string; created: Date; handle: string; city: string; uf: string }[] = [];
  const usedHandles = new Set<string>();
  for (let i = 0; i < 132; i++) {
    const fem = chance(0.62);
    const name = `${pick(fem ? F : M)} ${pick(L)}`;
    let handle = "@" + slug(name.split(" ")[0]) + (chance(0.5) ? "." : "") + slug(name.split(" ")[1]);
    while (usedHandles.has(handle)) handle += between(1, 9);
    usedHandles.add(handle);
    const tier = tierDist();
    const followers = followersFor(tier);
    const [city, uf] = pick(CITIES);
    const niches = sample(NICHES, between(1, 3));
    const platforms = sample(["INSTAGRAM", "INSTAGRAM", "TIKTOK", "YOUTUBE", "KWAI"] as const, between(1, 3)).filter((v, k, a) => a.indexOf(v) === k);
    const price = Math.max(5000, Math.round((followers * (tier === "DIAMANTE" ? 0.012 : 0.02)) / 10) * 1000);
    const id = crypto.randomUUID();
    const created = ago(signupDaysAgo(), between(0, 20));
    infRows.push({ id, email: `${slug(handle)}.${i}@gen.influ.app`, passwordHash: pass, name, role: "INFLUENCER", city, state: uf, balance: between(0, 80) * 1000, createdAt: created });
    infMeta.push({ id, tier: influencerTier(followers), followers, niches, platforms, price, name, created, handle, city, uf });
  }
  await chunked(infRows, 200, (p) => db.insert(users).values(p));
  const infProfiles = infMeta.map((m) => {
    const female = between(35, 85);
    return {
      id: crypto.randomUUID(), userId: m.id, handle: m.handle, bio: `${pick(BIOS)} ${m.niches.join(", ")} em ${m.city}.`,
      niches: m.niches, platforms: m.platforms, contentTypes: ["Reels", "Stories"], followers: m.followers,
      engagementRate: Math.round((m.tier === "BRONZE" ? 4 + R() * 5 : m.tier === "PRATA" ? 2.5 + R() * 4 : 1.2 + R() * 3) * 10) / 10,
      priceFrom: m.price, tier: m.tier, audienceGender: female >= 50 ? `${female}% mulheres` : `${100 - female}% homens`,
      audienceFemalePct: female, audienceAge: "25 a 34 anos", audienceTopCity: `${m.city}/${m.uf} (${between(25, 60)}%)`,
      audienceAges: { "13-17": between(2, 8), "18-24": between(18, 32), "25-34": between(30, 42), "35-44": between(12, 22), "45+": between(3, 10) },
      profileViews: Math.round(m.followers / between(40, 120)) + between(20, 400),
    };
  });
  await chunked(infProfiles, 200, (p) => db.insert(influencerProfiles).values(p));
  const profByUser = new Map(infProfiles.map((p) => [p.userId, p.id]));
  await chunked(infMeta.flatMap((m) => {
    let left = m.followers;
    return m.platforms.map((pl, k) => {
      const f = k === m.platforms.length - 1 ? left : Math.round(left * (0.55 + R() * 0.25));
      left -= f;
      return { userId: m.id, platform: pl, handle: m.handle, url: `https://example.com/${slug(m.handle)}`, followers: Math.max(f, 100) };
    });
  }), 300, (p) => db.insert(socialAccounts).values(p));
  await chunked(infMeta.flatMap((m) => sample(FORMATS, between(1, 3)).map(([format, dur]) => ({
    influencerId: profByUser.get(m.id)!, platform: m.platforms[0], format, durationSec: dur,
    title: `${format}${dur ? ` de ${dur >= 60 ? `${Math.round(dur / 60)} min` : `${dur} s`}` : ""} sobre ${m.niches[0]}`,
    description: `${format} no meu ${m.platforms[0] === "INSTAGRAM" ? "Instagram" : m.platforms[0]} falando da sua marca de um jeito natural.`,
    price: Math.round((m.price * (format === "Stories" ? 0.5 : format === "Live" ? 2 : format === "Carrossel" ? 1.2 : 1)) / 1000) * 1000,
    deliveryDays: between(2, 7), tags: m.niches.slice(0, 2), addons: [{ name: "Link na bio por 24h", price: Math.max(2000, Math.round(m.price * 0.15 / 1000) * 1000) }],
    createdAt: new Date(m.created.getTime() + DAY),
  }))), 300, (p) => db.insert(offers).values(p));

  // ---------------- marcas ----------------
  const brMeta: { id: string; profileId: string; tier: Tier; company: string; created: Date; segment: string }[] = [];
  const brUsers: (typeof users.$inferInsert)[] = [], brProfiles: (typeof brandProfiles.$inferInsert)[] = [];
  const usedNames = new Set<string>();
  for (let i = 0; i < 52; i++) {
    const segment = pick(Object.keys(BRAND_B));
    let company = `${pick(BRAND_A)} ${pick(BRAND_B[segment])}`;
    while (usedNames.has(company)) company = `${pick(BRAND_A)} ${pick(BRAND_B[segment])}`;
    usedNames.add(company);
    const t = R() < 0.42 ? "BRONZE" : R() < 0.75 ? "PRATA" : R() < 0.93 ? "OURO" : "DIAMANTE";
    const budget = budgetFor(t as Tier);
    const [city, uf] = pick(CITIES);
    const id = crypto.randomUUID(), profileId = crypto.randomUUID();
    const created = ago(signupDaysAgo(), between(0, 20));
    brUsers.push({ id, email: `${slug(company)}.${i}@gen.influ.app`, passwordHash: pass, name: `${pick([...F, ...M])} ${pick(L)}`, role: "BRAND", city, state: uf, balance: between(5, 60) * 10_000, createdAt: created });
    brProfiles.push({ id: profileId, userId: id, companyName: company, segment, description: `${company}: ${segment} em ${city}.`, monthlyBudget: budget, tier: brandTier(budget), profileViews: between(30, 900) });
    brMeta.push({ id, profileId, tier: brandTier(budget), company, created, segment });
  }
  await db.insert(users).values(brUsers);
  await db.insert(brandProfiles).values(brProfiles);
  const campRows = await db.insert(campaigns).values(brMeta.filter(() => chance(0.7)).map((b) => ({
    brandId: b.profileId, title: `${pick(CAMP_T)} ${b.company}`, description: `Procuramos criadores de ${b.segment} para divulgar a ${b.company}.`,
    deliverables: "- 1 Reels de 30 s\n- 3 stories com link", niches: [b.segment], platforms: ["INSTAGRAM"],
    budget: Math.round(budgetFor(b.tier) / 20 / 1000) * 1000, tier: b.tier, open: chance(0.8), tags: [b.segment],
    createdAt: new Date(b.created.getTime() + between(1, 10) * DAY),
  }))).returning({ id: campaigns.id, brandId: campaigns.brandId, createdAt: campaigns.createdAt });
  const campByBrandUser = new Map<string, { id: string; createdAt: Date }>();
  for (const c of campRows) { const b = brMeta.find((x) => x.profileId === c.brandId); if (b) campByBrandUser.set(b.id, c); }

  // ---------------- 6 meses de parcerias ----------------
  const now = Date.now();
  const dealRows: (typeof deals.$inferInsert)[] = [], msgRows: (typeof messages.$inferInsert)[] = [];
  const txRows: (typeof transactions.$inferInsert)[] = [], revRows: (typeof reviews.$inferInsert)[] = [];
  const perMonth = [34, 52, 74, 98, 128, 162]; // crescimento mês a mês (mais antigo → mais recente)
  for (let mIdx = 0; mIdx < 6; mIdx++) {
    for (let k = 0; k < perMonth[mIdx]; k++) {
      const daysAgo = (5 - mIdx) * 30 + between(0, 29);
      const created = ago(daysAgo, between(0, 23));
      // sorteia um par compatível que já existia nessa data
      let inf = pick(infMeta), br = pick(brMeta), tries = 0;
      while ((!canInteract(inf.tier, br.tier) || inf.created > created || br.created > created) && tries++ < 40) { inf = pick(infMeta); br = pick(brMeta); }
      if (tries >= 40) continue;
      const brandStarted = chance(0.6);
      const value = Math.round((inf.price * (0.8 + R() * 0.9)) / 1000) * 1000;
      // ~12% das parcerias de nível pequeno são em permuta (comércio local adora), ~5% mistas
      const pt = (inf.tier === "BRONZE" || inf.tier === "PRATA") && chance(0.12) ? "PERMUTA" : chance(0.05) ? "MISTO" : "DINHEIRO";
      const amount = pt === "PERMUTA" ? 0 : pt === "MISTO" ? Math.round(value * 0.5 / 1000) * 1000 : value;
      const barterValue = pt === "DINHEIRO" ? 0 : Math.max(1000, value - amount);
      const id = crypto.randomUUID();
      const age = (now - created.getTime()) / DAY;
      let status: Schema.DealStatus;
      if (age > 14) status = chance(0.82) ? "CONCLUIDA" : age < 40 && chance(0.25) ? "DISPUTA" : "CANCELADA";
      else status = pick(["NEGOCIACAO", "NEGOCIACAO", "CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO", "EM_EXECUCAO", "EM_EXECUCAO", "ENTREGUE", "CONCLUIDA"] as const);
      const paid = ["EM_EXECUCAO", "ENTREGUE", "CONCLUIDA", "DISPUTA"].includes(status);
      const paidAt = paid ? new Date(created.getTime() + between(1, 3) * DAY) : null;
      const deadline = new Date(created.getTime() + between(7, 15) * DAY);
      const delivered = ["ENTREGUE", "CONCLUIDA", "DISPUTA"].includes(status);
      const deliveredAt = delivered ? new Date(Math.min(now - 3600_000, created.getTime() + between(4, chance(0.88) ? 12 : 18) * DAY)) : null;
      const completedAt = status === "CONCLUIDA" ? new Date(Math.min(now - 1800_000, (deliveredAt ?? created).getTime() + between(0, 3) * DAY)) : null;
      dealRows.push({
        id, influencerId: inf.id, brandId: br.id, createdById: brandStarted ? br.id : inf.id,
        // candidaturas de influenciadores costumam vir das campanhas abertas
        campaignId: !brandStarted && campByBrandUser.get(br.id) && campByBrandUser.get(br.id)!.createdAt < created && chance(0.75) ? campByBrandUser.get(br.id)!.id : null, title: `${pick(["Reels", "Stories", "Post", "Vídeo"])} ${br.company}`,
        deliverables: "- Conteúdo combinado no chat", platform: inf.platforms[0], amount, status, deadline, paidAt, deliveredAt, completedAt,
        paymentType: pt, barterValue, barterDescription: pt === "DINHEIRO" ? null : pick(["Jantar para 2 pessoas", "Kit de produtos da loja", "1 mês de academia", "Corte + hidratação", "Diária no hotel", "Look completo da coleção"]),
        barterFee: paid && pt !== "DINHEIRO" ? barterFee(barterValue) : 0,
        barterStatus: pt === "DINHEIRO" || !paid ? null : delivered ? "RECEBIDA" : pick(["PENDENTE", "ENVIADA", "RECEBIDA"]),
        barterConfirmedBy: pt !== "DINHEIRO" && paid && delivered ? pick(["VOUCHER", "INFLUENCER"]) : null,
        barterVoucher: pt !== "DINHEIRO" && paid ? `PX-${slug(id).slice(0, 6).toUpperCase()}` : null,
        deliveryUrl: delivered ? "https://example.com/post" : null, escrowAmount: paid && status !== "CONCLUIDA" ? amount : 0,
        autoReleaseAt: status === "ENTREGUE" ? new Date(now + between(1, 3) * DAY) : null,
        disputeReason: status === "DISPUTA" ? "O vídeo não mostrou o produto como combinado." : null,
        createdAt: created, updatedAt: completedAt ?? deliveredAt ?? paidAt ?? created,
      });
      msgRows.push({ dealId: id, senderId: brandStarted ? br.id : inf.id, content: brandStarted ? "Oi! Curtimos muito seu conteúdo, topa uma parceria?" : "Oi! Adoraria divulgar a marca de vocês.", createdAt: new Date(created.getTime() + 60_000) });
      if (!brandStarted || chance(0.86)) // nem todo influencer responde (vira a "taxa de resposta")
        msgRows.push({ dealId: id, senderId: brandStarted ? inf.id : br.id, content: brandStarted ? "Topo sim! Vamos combinar os detalhes." : "Oba, vamos conversar!", createdAt: new Date(created.getTime() + between(10, 600) * 60_000) });
      if (paid && amount > 0) txRows.push({ userId: br.id, dealId: id, type: "RETENCAO", amount: -amount, description: `Pagamento retido: ${br.company}`, createdAt: paidAt! });
      if (paid && pt !== "DINHEIRO") {
        const bf = barterFee(barterValue);
        txRows.push({ userId: br.id, dealId: id, type: "TAXA_PERMUTA", amount: -bf, description: `Taxa Influ sobre a permuta`, createdAt: paidAt! });
        txRows.push({ userId: null, dealId: id, type: "TAXA", amount: bf, description: "Comissão Influ sobre permuta", createdAt: paidAt! });
      }
      if (status === "CONCLUIDA" && amount > 0) {
        const fee = Math.round((amount * FEE_PERCENT) / 100);
        txRows.push({ userId: inf.id, dealId: id, type: "LIBERACAO", amount: amount - fee, description: `Recebido: ${br.company}`, createdAt: completedAt! });
        txRows.push({ userId: null, dealId: id, type: "TAXA", amount: fee, description: `Comissão Influ (${FEE_PERCENT}%)`, createdAt: completedAt! });
      }
      if (status === "CONCLUIDA") {
        if (chance(0.72)) {
          const n = () => (chance(0.82) ? 5 : chance(0.7) ? 4 : 3);
          const c1 = { qualidade: n(), prazo: n(), comunicacao: n() }, c2 = { briefing: n(), aprovacao: n(), comunicacao: n() };
          revRows.push({ dealId: id, authorId: br.id, targetId: inf.id, criteria: c1, rating: Math.round((c1.qualidade + c1.prazo + c1.comunicacao) / 3), comment: pick(COMMENTS), createdAt: completedAt! });
          if (chance(0.8)) revRows.push({ dealId: id, authorId: inf.id, targetId: br.id, criteria: c2, rating: Math.round((c2.briefing + c2.aprovacao + c2.comunicacao) / 3), comment: pick(COMMENTS), createdAt: completedAt! });
        }
      }
    }
  }
  // resultados comprovados (prova de resultado) e parcerias mensais nas concluídas
  const infById = new Map(infMeta.map((m) => [m.id, m]));
  for (const d of dealRows) {
    if (d.status !== "CONCLUIDA" || !d.completedAt) continue;
    d.metricsRequestedAt = d.completedAt as Date; // já pedido (não dispara avisos em massa no primeiro acesso)
    const inf = infById.get(d.influencerId as string);
    const sentAt = new Date((d.deliveredAt as Date).getTime() + 7 * DAY);
    if (inf && sentAt < new Date() && chance(0.68)) {
      const reach = Math.round(inf.followers * (0.18 + R() * 0.5));
      d.metricsReach = reach; d.metricsViews = Math.round(reach * (1.1 + R() * 0.8));
      d.metricsLikes = Math.round(reach * (0.03 + R() * 0.07)); d.metricsComments = Math.round(reach * (0.002 + R() * 0.008));
      d.metricsClicks = Math.round(reach * (0.005 + R() * 0.025)); d.metricsSubmittedAt = sentAt;
    }
    if (chance(0.05)) { d.recurring = true; d.cycle = between(1, 5); }
  }
  for (const d of dealRows) if (d.status !== "CONCLUIDA" && d.status !== "CANCELADA" && chance(0.25)) {
    d.scriptRequired = true;
    if (["EM_EXECUCAO", "ENTREGUE"].includes(d.status as string)) { d.scriptStatus = d.status === "ENTREGUE" ? "APROVADO" : pick(["ENVIADO", "APROVADO", "AJUSTES"]); d.scriptText = "Abro mostrando o produto, conto minha experiência real e fecho com o cupom."; }
  }
  await chunked(dealRows, 300, (p) => db.insert(deals).values(p));

  // cupons rastreáveis com vendas registradas (balcão e loja online)
  const couponRows: (typeof coupons.$inferInsert)[] = [], useRows: (typeof couponUses.$inferInsert)[] = [];
  const usedCodes = new Set<string>();
  for (const d of dealRows) {
    if (d.status !== "CONCLUIDA" || !chance(0.38)) continue;
    const inf = infById.get(d.influencerId as string); if (!inf) continue;
    let code = slug(inf.name.split(" ")[0]).toUpperCase().slice(0, 8) + pick(["10", "15", "5", "VIP"]);
    const key = `${d.brandId}:${code}`; if (usedCodes.has(key)) code += between(1, 9); usedCodes.add(`${d.brandId}:${code}`);
    const cid = crypto.randomUUID();
    couponRows.push({ id: cid, brandId: d.brandId as string, influencerId: d.influencerId as string, dealId: d.id as string, code, benefit: pick(["10% de desconto", "15% na primeira compra", "Frete grátis", "Sobremesa grátis"]), createdAt: d.paidAt as Date });
    // vendas proporcionais ao tamanho da parceria: retorno entre ~0,4x e ~4x o valor pago
    const target = ((d.amount as number) || (d.barterValue as number) || 10000) * (0.4 + Math.pow(R(), 1.3) * 3.6);
    const ticket = Math.max(2500, Math.min(40000, Math.round(target / between(8, 40) / 100) * 100));
    let sum = 0;
    for (let k = 0; k < 150 && sum < target; k++) {
      const amount = Math.round(ticket * (0.6 + R() * 0.8) / 100) * 100; sum += amount;
      const at = new Date((d.deliveredAt as Date).getTime() + R() * (Date.now() - (d.deliveredAt as Date).getTime()));
      useRows.push({ couponId: cid, amount, source: chance(0.4) ? "API" : "MANUAL", note: chance(0.3) ? `Pedido #${between(1000, 9999)}` : null, createdAt: at });
    }
  }
  if (couponRows.length) await chunked(couponRows, 300, (p) => db.insert(coupons).values(p));
  if (useRows.length) await chunked(useRows, 500, (p) => db.insert(couponUses).values(p));

  // collabs em grupo de marcas geradas (abertas, com participantes e conversa no grupo)
  const collabSeeds = brMeta.filter((b) => b.tier !== "DIAMANTE").slice(0, 5);
  for (const [k, b] of collabSeeds.entries()) {
    const slots = between(3, 5), amountPerSlot = between(15, 60) * 1000;
    const cid = crypto.randomUUID();
    const brandUser = brUsers.find((u) => u.id === b.id)!;
    await db.insert(collabs).values({ id: cid, brandId: b.id, title: pick(["Inauguração da nova unidade", "Lançamento da coleção", "Festival de verão", "Noite de degustação", "Aniversário da marca"]) + ` · ${b.company}`,
      description: `${b.company} vai reunir criadores para uma ação especial. Chegue cedo, grave o ambiente e conte para o seu público!`, deliverables: "- 1 Reels no dia da ação\n- 3 stories ao vivo marcando a marca",
      platform: "INSTAGRAM", amountPerSlot, slots, tier: b.tier, eventDate: new Date(Date.now() + between(5, 20) * DAY), city: brandUser.city, state: brandUser.state, createdAt: ago(between(2, 10)) });
    const team = sample(infMeta.filter((m) => canInteract(m.tier, b.tier)), between(1, slots - 1));
    const rows = team.map((m, j) => ({ id: crypto.randomUUID(), influencerId: m.id, brandId: b.id, createdById: m.id, collabId: cid, title: `Collab ${b.company}`, deliverables: "- 1 Reels no dia da ação\n- 3 stories ao vivo",
      platform: "INSTAGRAM", amount: amountPerSlot, status: (j === 0 ? "EM_EXECUCAO" : pick(["CONTRATO_PENDENTE", "AGUARDANDO_PAGAMENTO", "EM_EXECUCAO"])) as Schema.DealStatus,
      contractHash: "seed", contractText: "Contrato de demonstração.", paidAt: j === 0 ? ago(1) : null, escrowAmount: j === 0 ? amountPerSlot : 0, createdAt: ago(between(1, 6)) }));
    if (rows.length) await db.insert(deals).values(rows);
    if (k < 3 && team.length) await db.insert(collabMessages).values([
      { collabId: cid, senderId: b.id, content: "Oi, pessoal! Bem-vindos à collab 🎉 A ação começa às 18h. Cheguem 17h30 para gravar o ambiente vazio.", createdAt: ago(1, 5) },
      { collabId: cid, senderId: team[0].id, content: "Combinado! Vou levar ring light. Alguém quer gravar um Reels juntos na entrada?", createdAt: ago(1, 4) },
      ...(team[1] ? [{ collabId: cid, senderId: team[1].id, content: "Eu topo! Podemos usar a hashtag da marca nos dois.", createdAt: ago(1, 3) }] : []),
    ]);
  }

  // indique e ganhe: parte dos cadastros recentes veio por indicação
  const referrers = sample(infMeta.slice(0, 40), 8);
  for (const m of sample(infMeta.filter((x) => (Date.now() - x.created.getTime()) / DAY < 90), 22)) {
    const ref = pick(referrers); if (ref.id === m.id) continue;
    await db.update(users).set({ referredById: ref.id, referralRewardedAt: chance(0.55) ? ago(between(1, 30)) : null }).where(sql`id = ${m.id}`);
  }
  await chunked(msgRows, 500, (p) => db.insert(messages).values(p));
  await chunked(revRows, 500, (p) => db.insert(reviews).values(p));

  // destaques e pacotes de candidaturas vendidos ao longo dos meses (as outras receitas)
  const boostRows: (typeof boosts.$inferInsert)[] = [];
  for (let i = 0; i < 70; i++) {
    const isInf = chance(0.65);
    const who = isInf ? pick(infMeta) : pick(brMeta);
    const d = pick(BOOST_PLANS).days;
    const start = ago(Math.floor(170 * Math.pow(R(), 1.3)));
    if (start < who.created) continue;
    const amount = boostPrice(who.tier, d), imp = between(400, 4000);
    boostRows.push({ userId: who.id, kind: "PERFIL", tier: who.tier, days: d, amount, startsAt: start, endsAt: new Date(start.getTime() + d * DAY), impressions: imp, clicks: Math.round(imp * (0.03 + R() * 0.06)) });
    txRows.push({ userId: who.id, type: "DESTAQUE", amount: -amount, description: `Destaque do perfil (${d} dias)`, createdAt: start });
  }
  await db.insert(boosts).values(boostRows);
  for (let i = 0; i < 140; i++) {
    const at = ago(Math.floor(120 * Math.pow(R(), 1.4)), between(0, 23)); // pacotes existem há ~4 meses
    const who = chance(0.85) ? pick(infMeta) : pick(brMeta);
    if (at < who.created) continue;
    txRows.push({ userId: who.id, type: "CREDITOS", amount: -490, description: "Pacote +5 candidaturas", createdAt: at });
  }
  await chunked(txRows, 500, (p) => db.insert(transactions).values(p));

  // notas médias e contadores calculados a partir das avaliações geradas
  await db.execute(sql`update influencer_profiles p set rating = round(a.avg::numeric, 1), reviews_count = a.n
    from (select target_id, avg(rating)::float as avg, count(*)::int as n from reviews group by target_id) a where a.target_id = p.user_id`);
  await db.execute(sql`update brand_profiles p set rating = round(a.avg::numeric, 1), reviews_count = a.n
    from (select target_id, avg(rating)::float as avg, count(*)::int as n from reviews group by target_id) a where a.target_id = p.user_id`);

  // ---------------- agências ----------------
  const AGS = [
    { email: "agencia@influ.app", name: "Marina Lopes", agency: "Vibe Talentos", code: "AG-VIBE26", city: "Florianópolis", uf: "SC", n: 12, desc: "Agência de microinfluenciadores do Sul: gastronomia, moda e lifestyle." },
    { email: "contato@demo.influ.app", name: "Rodrigo Pires", agency: "Creators Hub SP", code: "AG-HUBSP7", city: "São Paulo", uf: "SP", n: 14, desc: "Gestão de carreira para criadores de tecnologia, games e finanças." },
    { email: "nordeste@demo.influ.app", name: "Joana Brito", agency: "Maré Agência", code: "AG-MARE88", city: "Recife", uf: "PE", n: 9, desc: "Talentos do Nordeste para marcas que querem falar com a região." },
  ];
  const free = sample(infMeta.filter((m) => m.tier !== "DIAMANTE"), 36); // 35 nos times + 1 convite pendente
  let cursor = 0;
  for (const a of AGS) {
    const id = crypto.randomUUID();
    await db.insert(users).values({ id, email: a.email, passwordHash: pass, name: a.name, role: "AGENCY", city: a.city, state: a.uf, createdAt: ago(between(90, 150)) });
    await db.insert(agencyProfiles).values({ userId: id, agencyName: a.agency, description: a.desc, inviteCode: a.code, website: `instagram.com/${slug(a.agency)}` });
    const team = free.slice(cursor, cursor + a.n); cursor += a.n;
    await db.insert(agencyMembers).values(team.map((m, k) => {
      const neg = k < 6 || chance(0.4);   // a maioria liberou a agência para negociar
      const split = k < 8 ? pick([15, 20, 20, 25]) : null;
      return { agencyId: id, influencerId: m.id, invitedBy: chance(0.5) ? "AGENCIA" : "INFLUENCER", status: "ATIVO" as const, acceptedAt: ago(between(5, 80)),
        canNegotiate: neg, canSign: neg && chance(0.4), splitPct: split, splitAgreedAt: split ? ago(between(3, 60)) : null,
        ...(k === 8 ? { proposedPct: 20, proposedBy: "AGENCIA" } : {}) };
    }));
    if (a.email === "agencia@influ.app") {
      // um convite pendente e avisos iniciais, para a demo da agência
      const pend = free[free.length - 1];
      await db.insert(agencyMembers).values({ agencyId: id, influencerId: pend.id, invitedBy: "AGENCIA", status: "PENDENTE" });
      await db.insert(notifications).values([
        { userId: id, kind: "PROPOSTA", title: `${team[0].name} recebeu uma proposta`, body: "Acompanhe a negociação pelo painel.", link: "/agencia", createdAt: ago(0, 2) },
        { userId: id, kind: "SEGUIDOR", title: `${team[1].name} entrou no seu time`, body: "Entrou usando o código da agência.", link: "/agencia", createdAt: ago(1) },
      ]);
    }
  }
  return { influencers: infMeta.length, brands: brMeta.length, deals: dealRows.length, agencies: AGS.length };
}
