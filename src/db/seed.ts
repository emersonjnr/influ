// Popula o banco com dados de demonstração (pessoas e marcas FICTÍCIAS).
// Pelo terminal:  npm run db:seed          (APAGA TUDO e recria)
//                 npm run db:seed -- --if-empty   (só se o banco estiver vazio)
// Em produção (Vercel) use a rota protegida /api/admin/seed — veja DEPLOY.md.
import bcrypt from "bcryptjs";
import { sql, eq } from "drizzle-orm";
import { demoPhoto } from "../lib/demo-photos";

// Senha das contas de exemplo. Local e nos testes é influ123; no site no ar, defina SEED_PASSWORD
// (a demonstração pública entra pelos botões da tela de login, sem senha).
const DEMO_PASSWORD = process.env.SEED_PASSWORD || "influ123";

export type SeedResult = { skipped: boolean; message: string };

export async function seedDemo(opts: { ifEmpty?: boolean } = {}): Promise<SeedResult> {
  const { db, users, influencerProfiles, brandProfiles, offers, campaigns, deals, messages, transactions, reviews, portfolioItems, boosts, socialAccounts, favorites, posts, postLikes, postComments, follows, notifications } = await import("./index");
  const Schema = await import("./schema");
  const { seedExtra } = await import("./seed-extra");
  const { boostPrice } = await import("../lib/constants");
  const { influencerTier, brandTier } = await import("../lib/constants");

  // Com ifEmpty, só popula se o banco estiver vazio (nunca apaga dados de usuários reais)
  if (opts.ifEmpty) {
    const r = await db.execute(sql`select count(*)::int as n from users`);
    if ((r.rows[0] as { n: number }).n > 0) return { skipped: true, message: "Banco já tem dados, seed ignorado." };
  }
  await db.execute(sql`TRUNCATE waitlist, challenge_entries, challenges, affiliate_programs, distributed_applications, distributed_campaigns, brand_products, hypes, peer_messages, peer_threads, rate_limits, provider_events, payouts, payments, coupon_uses, coupons, collab_messages, collabs, agency_members, agency_profiles, notifications, email_outbox, password_resets, login_attempts, post_comments, post_likes, posts, follows, favorites, social_accounts, boosts, portfolio_items, media, reviews, transactions, messages, deals, campaigns, offers, brand_profiles, influencer_profiles, users CASCADE`);

  const pass = await bcrypt.hash(DEMO_PASSWORD, 10);
  const days = (n: number) => new Date(Date.now() + n * 86400_000);

  const SOCIAL_BASE: Record<string, string> = {
    INSTAGRAM: "https://instagram.com/", TIKTOK: "https://tiktok.com/@", YOUTUBE: "https://youtube.com/@",
    KWAI: "https://kwai.com/@", X: "https://x.com/", TWITCH: "https://twitch.tv/",
  };
  // [formato, nome, duração (s), multiplicador do preço base, dias para publicar, descrição]
  type Svc = [string, string, number | null, number, number, string];
  const SERVICES: Record<string, Svc[]> = {
    INSTAGRAM: [
      ["Reels", "Reels de 30 segundos", 30, 1, 5, "Roteiro, gravação e edição. Marcação da marca e link nos stories."],
      ["Stories", "Sequência de 5 stories", null, 0.6, 3, "Mostrando o produto na rotina, com link e localização."],
      ["Carrossel", "Carrossel no feed", null, 0.8, 5, "Até 8 fotos com legenda e marcação."],
    ],
    TIKTOK: [["Vídeo curto", "TikTok de 45 segundos", 45, 0.9, 5, "Vídeo no formato da trend do momento, com o produto no centro."]],
    YOUTUBE: [
      ["Menção em vídeo", "Menção de 60 s no vídeo", 60, 1.6, 10, "Inserção no início do vídeo semanal, com link na descrição."],
      ["Vídeo longo", "Vídeo dedicado de 8 min", 480, 4, 15, "Review completo do produto, com roteiro aprovado pela marca."],
    ],
    TWITCH: [["Live", "Live patrocinada de 30 min", 1800, 1.5, 7, "Produto em uso na live, menções e comando no chat."]],
    KWAI: [["Vídeo curto", "Kwai de 30 segundos", 30, 0.7, 5, "Vídeo curto com humor, com chamada para a marca."]],
    X: [["Post no feed", "Thread patrocinada", null, 0.5, 3, "Fio com 5 posts sobre o produto."]],
  };
  const AUDIENCE: [string, string][] = [["72% mulheres", "25 a 34 anos"], ["58% homens", "18 a 24 anos"], ["64% mulheres", "18 a 24 anos"], ["51% mulheres", "35 a 44 anos"], ["67% homens", "25 a 34 anos"]];
  const PORTFOLIO: [string, string, string][][] = [
    [["Inauguração da nova unidade", "Café Bom Dia", "12 mil views, 340 visitas na loja"], ["Cupom de Dia das Mães", "Floricultura Jardim", "180 cupons usados"]],
    [["Desafio 21 dias", "Academia Força", "52 novas matrículas"], ["Review de whey vegano", "VeggieFit", "4,1% de cliques no link"]],
    [["Provador da coleção outono", "Ateliê Linho", "38 mil views no Reels"], ["Achadinhos de inverno", "Loja Bella", "1.200 cliques no link"]],
    [["Dia de banho na rotina", "PetLar", "9 mil views no TikTok"]],
    [["Receita patrocinada de Páscoa", "Chocolates Serra", "21 mil views, 800 salvamentos"]],
    [["Live patrocinada de lançamento", "HyperX Brasil", "3.400 pessoas ao vivo"]],
  ];
  const LOOKING_FOR: Record<string, string> = {
    gastronomia: "Perfis locais de comida e família, que gravem no nosso espaço e falem com o público da cidade.",
    fitness: "Criadores que treinam de verdade, com público de 25 a 45 anos e boa taxa de engajamento.",
    pets: "Tutores com rotina real de pets, conteúdo leve e bem-humorado no TikTok e no Instagram.",
    moda: "Mulheres que mostram looks reais do dia a dia, com público do Sul e Sudeste.",
    finanças: "Educadores financeiros com linguagem simples, de preferência com vídeos curtos.",
    beleza: "Criadoras de maquiagem e pele, com tutoriais curtos e resenhas honestas.",
    games: "Streamers e criadores de games com comunidade ativa nas lives.",
    tecnologia: "Reviews de tecnologia com credibilidade e público que compra online.",
  };

  // ---------------- influenciadores ----------------
  type I = [name: string, handle: string, city: string, uf: string, followers: number, eng: number, price: number, niches: string[], platforms: string[], bio: string];
  const INF: I[] = [
    ["Lari Monteiro", "@larimonteiro", "Joinville", "SC", 8400, 7.8, 250, ["gastronomia", "lifestyle"], ["INSTAGRAM"], "Descubro os melhores cafés e restaurantes de Joinville. Público 100% local e muito engajado."],
    ["Pedro Ramos", "@pedrotreina", "Joinville", "SC", 6200, 9.1, 180, ["fitness", "saúde"], ["INSTAGRAM", "TIKTOK"], "Personal trainer, dicas rápidas de treino e alimentação para quem tem rotina corrida."],
    ["Bia Kowalski", "@biakowalski", "Blumenau", "SC", 9700, 6.5, 300, ["moda", "beleza"], ["INSTAGRAM", "TIKTOK"], "Looks acessíveis e achadinhos das lojas do Vale do Itajaí."],
    ["Tio Juca Pets", "@tiojucapets", "Curitiba", "PR", 5100, 8.4, 150, ["pets", "humor"], ["INSTAGRAM", "TIKTOK"], "A rotina caótica de 3 vira-latas. Humor + dicas de cuidado pet."],
    ["Nanda Vieira", "@nandacozinha", "Recife", "PE", 7300, 7.0, 200, ["gastronomia", "maternidade"], ["INSTAGRAM", "YOUTUBE"], "Receitas práticas para a família, direto da minha cozinha em Recife."],
    ["Caio Mendes", "@caiogamer", "Belo Horizonte", "MG", 9200, 10.2, 220, ["games", "humor"], ["TWITCH", "TIKTOK"], "Lives de terror e indies toda noite. Comunidade fiel e muito ativa no chat."],
    ["Juliana Prado", "@jupradofit", "Florianópolis", "SC", 48000, 5.2, 900, ["fitness", "lifestyle"], ["INSTAGRAM", "YOUTUBE"], "Treinos ao ar livre em Floripa, suplementação e vida saudável sem neura."],
    ["Rafa Tech", "@rafatech", "São Paulo", "SP", 72000, 4.6, 1500, ["tecnologia", "games"], ["YOUTUBE", "TIKTOK"], "Reviews honestos de celulares e gadgets custo-benefício."],
    ["Mari Lins", "@marilinsbeauty", "Rio de Janeiro", "RJ", 61000, 5.8, 1300, ["beleza", "moda"], ["INSTAGRAM", "TIKTOK"], "Maquiagem para pele negra, resenhas sinceras e tutoriais rápidos."],
    ["Gui Ferraz", "@guiviaja", "Porto Alegre", "RS", 35000, 4.9, 800, ["viagem", "gastronomia"], ["INSTAGRAM", "YOUTUBE"], "Roteiros pelo Sul do Brasil e América do Sul com orçamento real."],
    ["Dra. Paula Nunes", "@drapaulanunes", "Curitiba", "PR", 83000, 3.9, 1800, ["saúde", "maternidade"], ["INSTAGRAM"], "Pediatra. Informação confiável sobre a saúde dos pequenos."],
    ["Thiago Bolso", "@thiagobolso", "Joinville", "SC", 27000, 6.1, 700, ["finanças", "educação"], ["INSTAGRAM", "YOUTUBE", "TIKTOK"], "Educação financeira sem economês. Investir começando com pouco."],
    ["Carol Andrade", "@carolandrade", "São Paulo", "SP", 420000, 3.4, 6000, ["moda", "lifestyle", "beleza"], ["INSTAGRAM", "TIKTOK"], "Moda, rotina e bastidores de uma paulistana real."],
    ["Bruno Saraiva", "@brunosaraiva", "Rio de Janeiro", "RJ", 610000, 4.1, 9000, ["humor"], ["TIKTOK", "INSTAGRAM", "YOUTUBE"], "Esquetes de humor sobre a vida de quem mora no Rio."],
    ["Lia Fontes", "@liafontes", "Salvador", "BA", 280000, 4.7, 4500, ["música", "lifestyle"], ["INSTAGRAM", "YOUTUBE"], "Cantora e compositora. Bastidores de shows e a cultura de Salvador."],
    ["Felipe Kato", "@felipekato", "São Paulo", "SP", 350000, 3.8, 5500, ["gastronomia", "viagem"], ["YOUTUBE", "INSTAGRAM"], "Testo restaurantes do mais simples ao estrelado — e conto o preço real."],
    ["Renata Duarte", "@renatafinancas", "Brasília", "DF", 190000, 4.4, 3800, ["finanças", "educação"], ["YOUTUBE", "INSTAGRAM"], "Economista. Finanças para mulheres e planejamento familiar."],
    ["Duda Ventura", "@dudaventura", "São Paulo", "SP", 3200000, 2.9, 45000, ["lifestyle", "moda", "beleza"], ["INSTAGRAM", "TIKTOK", "YOUTUBE"], "Empresária, mãe e criadora de conteúdo. Lifestyle com alcance nacional."],
    ["Léo Furacão", "@leofuracao", "Fortaleza", "CE", 5400000, 3.6, 60000, ["humor", "música"], ["TIKTOK", "INSTAGRAM", "KWAI"], "Humor nordestino e paródias que viralizam no Brasil inteiro."],
    ["Gabi Torres", "@gabitorres", "Rio de Janeiro", "RJ", 1800000, 3.1, 32000, ["fitness", "saúde", "lifestyle"], ["INSTAGRAM", "YOUTUBE"], "Atleta e apresentadora. Treino, mente e performance."],
    ["Mestre Kenji", "@mestrekenji", "São Paulo", "SP", 2400000, 5.0, 38000, ["games", "tecnologia"], ["YOUTUBE", "TWITCH"], "O maior canal de games competitivos do Brasil."],
  ];

  // fotos de demonstração (recortadas do Figma do projeto) — ficam em public/demo
  const IMG = (n: string) => `/demo/${n}.jpg`;
  const INF_AVATAR: Record<number, string> = { 0: "avatar-millena", 1: "avatar-george", 7: "avatar-roberto" };
  const INF_COVER: Record<number, string> = { 0: "capa-samambaia", 9: "capa-deserto", 6: "capa-deserto", 5: "art-game" };
  // foto do primeiro serviço de cada influenciador (o resto usa capa gerada colorida)
  const OFFER_IMG: Record<number, string[]> = {
    0: ["prod-lanche", "prod-mel"], 2: ["prod-tenis", "prod-sapato"], 3: ["servico-petshop"], 4: ["prod-mel"], 5: ["art-game"],
    7: ["prod-celular", "prod-camiseta"], 8: ["art-guarda-chuva"], 9: ["capa-deserto"], 12: ["prod-camiseta", "prod-sapato"],
    13: ["art-formas"], 14: ["art-abstrato"], 15: ["prod-lanche"], 16: ["prod-celular"], 18: ["art-cogumelos"], 20: ["art-game"],
  };
  const AGES: Record<string, number>[] = [
    { "18-24": 22, "25-34": 41, "35-44": 24, "45+": 13 }, { "13-17": 12, "18-24": 46, "25-34": 30, "35-44": 12 },
    { "18-24": 38, "25-34": 35, "35-44": 18, "45+": 9 }, { "25-34": 28, "35-44": 39, "45+": 33 },
  ];
  const ADDONS = (base: number) => [
    { name: "Link na bio por 24h", price: Math.max(2000, Math.round(base * 0.15 / 10) * 1000) },
    { name: "Repost nos stories da marca", price: Math.max(1500, Math.round(base * 0.1 / 10) * 1000) },
    { name: "Direito de uso em anúncios por 90 dias", price: Math.max(5000, Math.round(base * 0.5 / 10) * 1000) },
  ];
  const infUsers: { id: string; profileId: string; tier: string }[] = [];
  for (const [i, [name, handle, city, uf, followers, eng, price, niches, platforms, bio]] of INF.entries()) {
    const email = i === 0 ? "influencer@influ.app" : `${handle.slice(1)}@demo.influ.app`;
    const [u] = await db.insert(users).values({
      email, passwordHash: pass, name, role: "INFLUENCER", city, state: uf,
      avatarUrl: INF_AVATAR[i] ? IMG(INF_AVATAR[i]) : demoPhoto(email), coverUrl: INF_COVER[i] ? IMG(INF_COVER[i]) : null,
    }).returning();
    const tier = influencerTier(followers);
    const [p] = await db.insert(influencerProfiles).values({
      userId: u.id, handle, bio, niches, platforms, followers, engagementRate: eng, priceFrom: price * 100, tier,
      contentTypes: platforms.includes("YOUTUBE") ? ["Vídeo dedicado", "Reels", "Stories"] : ["Reels", "Stories", "TikTok"],
      rating: 0, reviewsCount: 0,
      socialLinks: Object.fromEntries(platforms.map((pl) => [pl, `${SOCIAL_BASE[pl]}${handle.slice(1)}`])),
      audienceGender: AUDIENCE[i % AUDIENCE.length][0], audienceAge: AUDIENCE[i % AUDIENCE.length][1],
      audienceTopCity: `${city}/${uf} (${25 + ((i * 7) % 30)}%)`,
      profileViews: 40 + ((i * 137) % 900),
      // "72% mulheres" -> 72 ; "58% homens" -> 42 (% de público feminino)
      audienceFemalePct: AUDIENCE[i % AUDIENCE.length][0].includes("mulheres")
        ? parseInt(AUDIENCE[i % AUDIENCE.length][0]) : 100 - parseInt(AUDIENCE[i % AUDIENCE.length][0]),
      audienceAges: AGES[i % AGES.length],
    }).returning();
    if (i < 14) {
      await db.insert(portfolioItems).values(PORTFOLIO[i % PORTFOLIO.length].map(([title, partner, results]) => ({
        userId: u.id, title, partner, results, platform: platforms[0], url: `${SOCIAL_BASE[platforms[0]]}${handle.slice(1)}`,
      })));
    }
    // redes com seguidores: a primeira rede concentra a maior parte do público
    const shares = platforms.length === 1 ? [1] : platforms.map((_, k) => (k === 0 ? 0.6 : 0.4 / (platforms.length - 1)));
    await db.insert(socialAccounts).values(platforms.map((pl, k) => ({
      userId: u.id, platform: pl, handle, url: `${SOCIAL_BASE[pl]}${handle.slice(1)}`, followers: Math.round(followers * shares[k]),
    })));
    // serviços de divulgação por rede (formato, duração, prazo, preço)
    let k = 0;
    await db.insert(offers).values(platforms.flatMap((pl) => (SERVICES[pl] ?? []).map(([format, title, dur, mult, daysToPost, description]) => {
      const pr = Math.max(1000, Math.round((price * mult) / 10) * 1000);
      const img = OFFER_IMG[i]?.[k++];
      return {
        influencerId: p.id, platform: pl, format, title, durationSec: dur, deliveryDays: daysToPost, description, price: pr,
        imageUrl: img ? IMG(img) : null, tags: niches.slice(0, 2),
        addons: format === "Stories" ? [] : ADDONS(pr / 100).slice(0, format === "Reels" || format === "Vídeo curto" ? 2 : 3),
        deliveryHours: format === "Stories" ? 24 : null,
      };
    })));
    infUsers.push({ id: u.id, profileId: p.id, tier });
  }

  // ---------------- marcas ----------------
  type B = [company: string, owner: string, segment: string, city: string, uf: string, budget: number, desc: string];
  const BR: B[] = [
    ["Padaria do Seu Zé", "José Almeida", "gastronomia", "Joinville", "SC", 1500, "Padaria de bairro desde 1998. Pão quentinho, café colonial e encomendas."],
    ["Studio Vitta Pilates", "Ana Vitta", "fitness", "Joinville", "SC", 3000, "Studio de pilates e funcional com 2 unidades em Joinville."],
    ["Pet Mania Curitiba", "Rogério Lima", "pets", "Curitiba", "PR", 4000, "Pet shop e banho & tosa com delivery em toda Curitiba."],
    ["Moda Vale", "Cláudia Schmitt", "moda", "Blumenau", "SC", 12000, "Marca de roupas femininas produzidas no Vale do Itajaí."],
    ["FinZen App", "Marcos Ito", "finanças", "São Paulo", "SP", 25000, "App de controle financeiro e investimentos para iniciantes."],
    ["Sabor Express", "Luana Costa", "gastronomia", "Porto Alegre", "RS", 18000, "Rede de restaurantes de comida caseira com delivery."],
    ["Glow Cosméticos", "Patrícia Rocha", "beleza", "Rio de Janeiro", "RJ", 80000, "Cosméticos veganos com distribuição nacional."],
    ["Turbo Games Store", "Diego Santos", "games", "São Paulo", "SP", 60000, "E-commerce de games, consoles e periféricos."],
    ["NutriMax Suplementos", "Fábio Nogueira", "fitness", "São Paulo", "SP", 120000, "Suplementos esportivos vendidos em todo o Brasil."],
    ["Banco Aurora", "Helena Barros", "finanças", "São Paulo", "SP", 900000, "Banco digital com mais de 10 milhões de clientes."],
    ["Ondas Telecom", "Ricardo Prates", "tecnologia", "Rio de Janeiro", "RJ", 600000, "Operadora de internet e telefonia com cobertura nacional."],
  ];
  const brandUsers: { id: string; profileId: string; tier: string; segment: string; city: string; uf: string; company: string }[] = [];
  for (const [i, [company, owner, segment, city, uf, budget, desc]] of BR.entries()) {
    const email = i === 0 ? "marca@influ.app" : `${company.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}@demo.influ.app`;
    const BRAND_COVER = ["prod-lanche", null, "servico-petshop", "prod-tenis", "prod-celular", "prod-lanche", "art-abstrato", "art-game", null, "prod-carro", "prod-celular"];
    const [u] = await db.insert(users).values({
      email, passwordHash: pass, name: owner, role: "BRAND", city, state: uf, balance: budget * 100,
      coverUrl: BRAND_COVER[i] ? IMG(BRAND_COVER[i]!) : null,
    }).returning();
    const tier = brandTier(budget * 100);
    const [p] = await db.insert(brandProfiles).values({
      userId: u.id, companyName: company, segment, description: desc, monthlyBudget: budget * 100, tier,
      website: `https://${company.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}.com.br`,
      socialLinks: { INSTAGRAM: `https://instagram.com/${company.toLowerCase().normalize("NFD").replace(/[^a-z]/g, "")}` },
      lookingFor: LOOKING_FOR[segment] ?? "Criadores autênticos, com público engajado e que já usam produtos do nosso segmento.",
      profileViews: 30 + ((i * 97) % 600),
    }).returning();
    brandUsers.push({ id: u.id, profileId: p.id, tier, segment, city, uf, company });
  }

  // ---------------- campanhas ----------------
  type C = [brandIdx: number, title: string, desc: string, deliv: string, niches: string[], platforms: string[], budget: number, local: boolean];
  const CP: C[] = [
    [0, "Café colonial de domingo", "Queremos mostrar nosso novo café colonial para famílias de Joinville.", "- 1 Reels gravado na padaria\n- 3 stories com localização\n- Marcar @padariadoseuze", ["gastronomia", "lifestyle"], ["INSTAGRAM"], 300, true],
    [0, "Encomendas de fim de ano", "Divulgar panetones e cestas de Natal artesanais.", "- 4 stories em dias diferentes\n- Cupom NATALZE", ["gastronomia"], ["INSTAGRAM"], 250, true],
    [1, "Aula experimental grátis", "Atrair alunas de 25 a 45 anos para aula experimental.", "- 1 Reels fazendo a aula\n- 2 stories com link de agendamento", ["fitness", "saúde"], ["INSTAGRAM", "TIKTOK"], 400, true],
    [2, "Banho & tosa com delivery", "Mostrar a busca e entrega do pet em casa.", "- 1 vídeo no TikTok\n- 1 Reels\n- Cupom PETMANIA10", ["pets"], ["TIKTOK", "INSTAGRAM"], 350, true],
    [3, "Coleção Verão Vale", "Lançamento da coleção de verão com peças leves e estampadas.", "- 1 Reels de provador\n- 1 carrossel com 3 looks\n- 5 stories com link", ["moda", "beleza"], ["INSTAGRAM", "TIKTOK"], 1500, false],
    [4, "Primeiro investimento com FinZen", "Mostrar como começar a investir com R$ 50 pelo app.", "- 1 vídeo de 60s no YouTube Shorts ou TikTok\n- Link na bio por 7 dias", ["finanças", "educação"], ["YOUTUBE", "TIKTOK", "INSTAGRAM"], 2500, false],
    [5, "Marmita da semana", "Divulgar o plano semanal de marmitas para quem trabalha fora.", "- 2 Reels\n- 4 stories", ["gastronomia", "fitness"], ["INSTAGRAM"], 1200, true],
    [6, "Lançamento base vegana Glow", "Lançar a nova base vegana com 40 tons.", "- 1 Reels tutorial\n- 1 TikTok\n- Uso da #GlowParaTodas", ["beleza"], ["INSTAGRAM", "TIKTOK"], 8000, false],
    [7, "Black Friday Turbo", "Ofertas de consoles e periféricos na Black Friday.", "- 1 vídeo dedicado no YouTube\n- 2 menções em live", ["games", "tecnologia"], ["YOUTUBE", "TWITCH"], 9000, false],
    [8, "Desafio 30 dias NutriMax", "Desafio de 30 dias com nossa linha de whey e creatina.", "- 4 Reels semanais\n- Stories diários de rotina", ["fitness", "saúde"], ["INSTAGRAM", "YOUTUBE"], 30000, false],
    [9, "Conta Aurora para jovens", "Campanha nacional de abertura de contas para público de 18 a 30.", "- 1 vídeo integrado\n- 3 TikToks\n- Link rastreável", ["finanças", "humor", "lifestyle"], ["TIKTOK", "INSTAGRAM", "YOUTUBE"], 150000, false],
    [10, "Fibra 1 Giga — verão", "Divulgar o plano de 1 Giga para quem joga e faz live.", "- 1 integração em vídeo\n- 1 live patrocinada", ["games", "tecnologia", "humor"], ["YOUTUBE", "TWITCH", "TIKTOK"], 120000, false],
  ];
  const CAMP_IMG = ["prod-lanche", null, null, "servico-petshop", "prod-tenis", "prod-celular", "prod-lanche", "art-abstrato", "art-game", null, "prod-carro", "prod-celular"];
  const campaignIds: string[] = [];
  for (const [ci, [bi, title, description, deliverables, niches, platforms, budget, local]] of CP.entries()) {
    const b = brandUsers[bi];
    const [c] = await db.insert(campaigns).values({
      imageUrl: CAMP_IMG[ci] ? IMG(CAMP_IMG[ci]!) : null, tags: niches,
      brandId: b.profileId, title, description, deliverables, niches, platforms, budget: budget * 100,
      tier: b.tier as never, city: local ? b.city : null, state: local ? b.uf : null,
    }).returning();
    campaignIds.push(c.id);
  }

  // ---------------- parcerias de exemplo (para a demo ter vida) ----------------
  const sys = (dealId: string, content: string, mins: number) =>
    db.insert(messages).values({ dealId, content, isSystem: true, createdAt: new Date(Date.now() - mins * 60000) });
  const msg = (dealId: string, senderId: string, content: string, mins: number) =>
    db.insert(messages).values({ dealId, senderId, content, createdAt: new Date(Date.now() - mins * 60000) });

  // 1) Lari x Padaria do Seu Zé — em negociação (para demonstrar o fluxo ao vivo)
  const lari = infUsers[0], ze = brandUsers[0];
  const [d1] = await db.insert(deals).values({
    influencerId: lari.id, brandId: ze.id, campaignId: campaignIds[0], createdById: lari.id,
    title: "Café colonial de domingo", deliverables: CP[0][3], platform: "INSTAGRAM", amount: 30000, deadline: days(14),
  }).returning();
  await sys(d1.id, "Lari Monteiro se candidatou à campanha \"Café colonial de domingo\" — proposta de R$ 300,00 em Instagram.", 120);
  await msg(d1.id, lari.id, "Oi, seu José! Adoro a padaria, vou sempre aos domingos 😄 Consigo gravar o Reels no próximo domingo de manhã, quando está mais cheio.", 118);
  await msg(d1.id, ze.id, "Que bom, Lari! Pode sim. Queria que aparecesse a mesa do café colonial completa e o pão de linguiça, que é o carro-chefe.", 90);
  await msg(d1.id, lari.id, "Perfeito! Faço o Reels mostrando a mesa e o pão de linguiça, mais 3 stories com localização. Fechamos em R$ 300?", 60);

  // 2) Juliana x NutriMax? níveis Prata x Diamante não interagem. Use Juliana x Moda Vale (Prata x Prata) — concluída
  const ju = infUsers[6], modaVale = brandUsers[3];
  const [d2] = await db.insert(deals).values({
    influencerId: ju.id, brandId: modaVale.id, campaignId: campaignIds[4], createdById: modaVale.id,
    title: "Coleção Verão Vale", deliverables: CP[4][3], platform: "INSTAGRAM", amount: 150000, status: "CONCLUIDA",
    paidAt: days(-12), deliveredAt: days(-5), completedAt: days(-4), deliveryUrl: "https://www.instagram.com/reel/exemplo1",
    influencerSignedAt: days(-13), brandSignedAt: days(-13), contractHash: "demo", showcaseBrand: true, showcaseInfluencer: true,
  }).returning();
  await sys(d2.id, "Parceria concluída. R$ 1.350,00 liberados para o influenciador.", 5760);
  await db.insert(transactions).values([
    { userId: modaVale.id, dealId: d2.id, type: "RETENCAO", amount: -150000, description: "Pagamento retido: Coleção Verão Vale", createdAt: days(-12) },
    { userId: ju.id, dealId: d2.id, type: "LIBERACAO", amount: 135000, description: "Recebido: Coleção Verão Vale", createdAt: days(-4) },
    { userId: null, dealId: d2.id, type: "TAXA", amount: 15000, description: "Comissão Influ (10%)", createdAt: days(-4) },
  ]);
  await db.update(users).set({ balance: 135000 }).where(sql`id = ${ju.id}`);
  await db.insert(reviews).values([
    { dealId: d2.id, authorId: modaVale.id, targetId: ju.id, rating: 5, criteria: { qualidade: 5, prazo: 5, comunicacao: 5 }, comment: "Entregou antes do prazo e as vendas do link foram ótimas!" },
    { dealId: d2.id, authorId: ju.id, targetId: modaVale.id, rating: 5, criteria: { briefing: 5, aprovacao: 5, comunicacao: 4 }, comment: "Briefing claro e pagamento sem dor de cabeça." },
  ]);

  // 3) Rafa Tech x Turbo Games — em execução (dinheiro retido)
  const rafa = infUsers[7], turbo = brandUsers[7];
  const [d3] = await db.insert(deals).values({
    influencerId: rafa.id, brandId: turbo.id, campaignId: campaignIds[8], createdById: turbo.id,
    title: "Black Friday Turbo", deliverables: CP[8][3], platform: "YOUTUBE", amount: 400000, status: "EM_EXECUCAO",
    escrowAmount: 400000, paidAt: days(-2), deadline: days(10), influencerSignedAt: days(-3), brandSignedAt: days(-3), contractHash: "demo",
  }).returning();
  await sys(d3.id, "🔒 Depósito de R$ 4.000,00 confirmado e RETIDO pela Influ.", 2880);
  await db.insert(transactions).values({ userId: turbo.id, dealId: d3.id, type: "RETENCAO", amount: -400000, description: "Pagamento retido: Black Friday Turbo", createdAt: days(-2) });

  // 4) Histórico de parcerias concluídas (alimenta os "cases de sucesso" do feed)
  type H = [inf: number, brand: number, title: string, platform: string, reais: number, daysAgo: number, brandQuote: string, infQuote: string, showcase: boolean];
  const HIST: H[] = [
    [1, 1, "Aula experimental na prática", "INSTAGRAM", 400, 9, "O Reels trouxe 23 agendamentos em uma semana.", "Equipe super receptiva e aprovação no mesmo dia.", true],
    [3, 2, "Banho & tosa delivery", "TIKTOK", 350, 15, "O vídeo viralizou no bairro, agenda lotada!", "Briefing simples e pagamento certinho.", true],
    [2, 3, "Looks de inverno Moda Vale", "INSTAGRAM", 600, 21, "Ótimo retorno nos stories com link.", "Peças lindas, adorei a parceria.", true],
    [11, 4, "Primeiro investimento com R$ 50", "YOUTUBE", 1800, 18, "Linguagem simples, muitos downloads do app.", "Marca organizada e com roteiro claro.", true],
    [8, 6, "Base vegana: tutorial", "INSTAGRAM", 2600, 26, "Tutorial impecável, comentários muito positivos.", "Ótima experiência, quero repetir.", true],
    [12, 6, "Glow na rotina", "TIKTOK", 6000, 33, "Alcance acima do esperado.", "Muito profissional do início ao fim.", true],
    [17, 9, "Conta Aurora para jovens", "INSTAGRAM", 45000, 40, "Campanha nacional com ótimo resultado.", "Briefing completo e pagamento garantido.", true],
    [9, 5, "Marmita da semana em POA", "INSTAGRAM", 800, 12, "Entrega no prazo e conteúdo bonito.", "Parceria tranquila.", false],
  ];
  for (const [ii, bi, title, platform, reais, ago, bq, iq, showcase] of HIST) {
    const inf = infUsers[ii], br = brandUsers[bi], amount = reais * 100, fee = amount / 10;
    const [d] = await db.insert(deals).values({
      influencerId: inf.id, brandId: br.id, createdById: br.id, title, platform, amount, status: "CONCLUIDA",
      deliverables: "- 1 publicação principal\n- 3 stories com link", paidAt: days(-ago - 7), deliveredAt: days(-ago - 1), completedAt: days(-ago),
      deliveryUrl: `https://www.${platform === "TIKTOK" ? "tiktok" : platform === "YOUTUBE" ? "youtube" : "instagram"}.com/exemplo`,
      influencerSignedAt: days(-ago - 8), brandSignedAt: days(-ago - 8), contractHash: "demo",
      showcaseBrand: showcase, showcaseInfluencer: showcase,
    }).returning();
    await db.insert(transactions).values([
      { userId: br.id, dealId: d.id, type: "RETENCAO", amount: -amount, description: `Pagamento retido: ${title}`, createdAt: days(-ago - 7) },
      { userId: inf.id, dealId: d.id, type: "LIBERACAO", amount: amount - fee, description: `Recebido: ${title}`, createdAt: days(-ago) },
      { userId: null, dealId: d.id, type: "TAXA", amount: fee, description: "Comissão Influ (10%)", createdAt: days(-ago) },
    ]);
    await db.insert(reviews).values([
      { dealId: d.id, authorId: br.id, targetId: inf.id, rating: 5, criteria: { qualidade: 5, prazo: ago % 2 ? 4 : 5, comunicacao: 5 }, comment: bq, createdAt: days(-ago) },
      { dealId: d.id, authorId: inf.id, targetId: br.id, rating: 5, criteria: { briefing: 5, aprovacao: ago % 3 ? 5 : 4, comunicacao: 5 }, comment: iq, createdAt: days(-ago) },
    ]);
  }

  // 5) Negociação com tentativa de desvio (para demonstrar a moderação)
  const juca = infUsers[3], petMania = brandUsers[2];
  const [d5] = await db.insert(deals).values({
    influencerId: juca.id, brandId: petMania.id, campaignId: campaignIds[3], createdById: juca.id,
    title: "Banho & tosa com delivery — 2ª edição", deliverables: CP[3][3], platform: "TIKTOK", amount: 35000,
  }).returning();
  await msg(d5.id, juca.id, "Bora repetir aquele vídeo? Deu muito certo da última vez!", 300);
  await db.insert(messages).values({
    dealId: d5.id, senderId: juca.id, content: "Pra agilizar [contato oculto pela Influ] [contato oculto pela Influ]",
    hiddenContent: "Pra agilizar me chama no zap 41 98888-7777", flagged: true, flagReason: "número de telefone",
    createdAt: new Date(Date.now() - 280 * 60000),
  });
  await sys(d5.id, "🛡️ Ocultamos um contato externo (número de telefone, pedido de contato fora da plataforma). Advertência 1 de 3 para Tio Juca Pets. Fora da Influ não há contrato nem pagamento protegido.", 279);
  await db.update(users).set({ strikes: 1 }).where(sql`id = ${juca.id}`);

  // 6) Rede social: publicações, curtidas, comentários e seguidores
  const allUsers = [...infUsers.map((x) => x.id), ...brandUsers.map((x) => x.id)];
  const firstOffer = async (uid: string) => (await db.select({ id: offers.id }).from(offers)
    .innerJoin(influencerProfiles, eq(influencerProfiles.id, offers.influencerId)).where(eq(influencerProfiles.userId, uid)).limit(1))[0]?.id ?? null;
  type P = [author: string, text: string, img: string | null, hoursAgo: number, likes: number, link?: "offer" | "campaign", campIdx?: number];
  const POSTS: P[] = [
    [infUsers[0].id, "Domingo de café colonial em Joinville ☕🥐 Quem aí já provou o pão de linguiça daqui? Abri agenda para novas parcerias com restaurantes da região!", "prod-lanche", 2, 214, "offer"],
    [brandUsers[0].id, "Nosso café colonial de domingo voltou! Procuramos criadores de Joinville para mostrar a mesa completa. Campanha aberta na Influ 👇", "prod-lanche", 5, 87, "campaign", 0],
    [infUsers[7].id, "Testei o novo celular intermediário por 15 dias. Bateria surpreendeu, câmera nem tanto. Review completo saindo no canal! 📱", "prod-celular", 8, 1320, "offer"],
    [infUsers[2].id, "Achadinhos de inverno com tênis confortável para o dia a dia. Qual combinação vocês preferem? 👟", "prod-tenis", 12, 486, "offer"],
    [brandUsers[7].id, "Black Friday chegando! Estamos fechando parcerias com criadores de games e tecnologia para lives e vídeos dedicados.", "art-game", 20, 642, "campaign", 8],
    [infUsers[3].id, "Dia de banho dos três vira-latas 🐶🐶🐶 Spoiler: ninguém saiu seco. Obrigado @petmania pela parceria!", "servico-petshop", 26, 932],
    [infUsers[1].id, "Treino de 20 minutos para quem tem rotina corrida. Salva aí e me conta se fez! 💪", null, 30, 377, "offer"],
    [infUsers[4].id, "Receita de mel com limão para os dias frios. Família toda aprovou 🍯", "prod-mel", 36, 255],
    [brandUsers[3].id, "Coleção Verão Vale chegando nas lojas! Influenciadoras do Sul, a campanha está aberta 🌞", "prod-sapato", 44, 318, "campaign", 4],
    [infUsers[5].id, "Live de terror hoje às 21h! Jogo indie novo e muito susto 👻", "art-game", 50, 728, "offer"],
    [infUsers[12].id, "Bastidores do ensaio de moda de ontem. A camiseta oversized voltou com tudo!", "prod-camiseta", 60, 4120, "offer"],
    [infUsers[9].id, "Pôr do sol no deserto: roteiro completo com custos reais no blog e no canal. 🏜️", "capa-deserto", 72, 2210],
    [brandUsers[10].id, "Fibra de 1 Giga para quem joga e faz live. Buscamos streamers e criadores de tecnologia!", "prod-celular", 80, 901, "campaign", 11],
    [infUsers[8].id, "Nova arte para a campanha de outono: pincel digital e muita cor 🎨", "art-guarda-chuva", 90, 1504, "offer"],
    [infUsers[13].id, "Esquete nova no ar: o carioca tentando explicar o caminho para um turista 😂", "art-formas", 100, 15230],
    [brandUsers[4].id, "Primeiro investimento com R$ 50? Dá sim! Estamos procurando educadores financeiros para a nova campanha.", null, 110, 433, "campaign", 5],
    [infUsers[6].id, "Treino ao ar livre em Floripa hoje cedo. Nada como começar o dia com essa vista! 🌊", "capa-samambaia", 120, 980],
  ];
  const COMMENTS = ["Que demais! 😍", "Amei esse conteúdo!", "Vou testar com certeza", "Parceria top 👏", "Quero ver mais disso!", "Ficou incrível", "Onde encontro?", "Conteúdo de qualidade 🔥"];
  for (const [ix, [author, text, img, hoursAgo, likes, link, campIdx]] of POSTS.entries()) {
    const createdAt = new Date(Date.now() - hoursAgo * 3600_000);
    const offerId = link === "offer" ? await firstOffer(author) : null;
    const [post] = await db.insert(posts).values({
      authorId: author, text, imageUrl: img ? IMG(img) : null, createdAt, likesCount: likes, sharesCount: Math.round(likes / 9),
      offerId, campaignId: link === "campaign" ? campaignIds[campIdx!] : null, commentsCount: 0,
    }).returning();
    // alguns comentários reais (de outros usuários)
    const nComments = 1 + (ix % 3);
    for (let c = 0; c < nComments; c++) {
      const who = allUsers[(ix * 3 + c * 5 + 1) % allUsers.length];
      if (who === author) continue;
      await db.insert(postComments).values({ postId: post.id, userId: who, text: COMMENTS[(ix + c) % COMMENTS.length], createdAt: new Date(+createdAt + (c + 1) * 600_000) });
    }
    await db.update(posts).set({ commentsCount: sql`(select count(*)::int from post_comments where post_id = ${post.id}) + ${Math.round(likes / 40)}` }).where(sql`id = ${post.id}`);
  }
  // a marca demo já curtiu 2 posts e segue alguns perfis
  const somePosts = await db.select({ id: posts.id }).from(posts).limit(2);
  await db.insert(postLikes).values(somePosts.map((x) => ({ postId: x.id, userId: brandUsers[0].id })));
  await db.insert(follows).values([
    { followerId: brandUsers[0].id, followingId: infUsers[0].id }, { followerId: brandUsers[0].id, followingId: infUsers[1].id },
    { followerId: infUsers[0].id, followingId: brandUsers[0].id }, { followerId: infUsers[0].id, followingId: infUsers[6].id },
    ...infUsers.slice(1, 8).map((x) => ({ followerId: x.id, followingId: infUsers[0].id })),
  ]);

  // 7) Favoritos
  await db.insert(favorites).values([
    { userId: ze.id, targetUserId: infUsers[1].id }, { userId: ze.id, targetUserId: infUsers[2].id },
    { userId: lari.id, targetUserId: brandUsers[1].id },
  ]);

  // Notas iniciais para mostrar ranking
  const seedRatings: [number, number, number][] = [[6, 4.9, 12], [7, 4.7, 8], [8, 4.8, 15], [12, 4.6, 22], [13, 4.4, 30], [17, 4.9, 41], [18, 4.5, 37], [1, 4.8, 3], [11, 4.7, 6]];
  for (const [i, rating, n] of seedRatings) {
    await db.update(influencerProfiles).set({ rating, reviewsCount: n }).where(sql`id = ${infUsers[i].profileId}`);
  }
  for (const b of brandUsers.slice(3)) {
    await db.update(brandProfiles).set({ rating: 4.5 + Math.random() * 0.5, reviewsCount: 3 + Math.floor(Math.random() * 20) }).where(sql`id = ${b.profileId}`);
  }

  // ---------------- destaques pagos de exemplo ----------------
  const mkBoost = async (userId: string, kind: "PERFIL" | "CAMPANHA", tier: string, d: number, startedDaysAgo: number, campaignId?: string) => {
    const amount = boostPrice(tier as never, d);
    const startsAt = days(-startedDaysAgo);
    const imp = 120 * startedDaysAgo + Math.floor(Math.random() * 300);
    await db.insert(boosts).values({
      userId, kind, campaignId: campaignId ?? null, tier: tier as never, days: d, amount, startsAt,
      endsAt: new Date(startsAt.getTime() + d * 86400_000), impressions: imp, clicks: Math.round(imp * (0.04 + Math.random() * 0.05)),
    });
    await db.insert(transactions).values({ userId, type: "DESTAQUE", amount: -amount, description: kind === "CAMPANHA" ? "Destaque de campanha" : `Destaque do perfil (${d} dias)`, createdAt: startsAt });
  };
  await mkBoost(infUsers[1].id, "PERFIL", infUsers[1].tier, 7, 2);    // Pedro (Bronze)
  await mkBoost(infUsers[6].id, "PERFIL", infUsers[6].tier, 15, 5);   // Juliana (Prata)
  await mkBoost(infUsers[11].id, "PERFIL", infUsers[11].tier, 30, 9); // Thiago (Prata)
  await mkBoost(infUsers[12].id, "PERFIL", infUsers[12].tier, 15, 3); // Carol (Ouro)
  await mkBoost(infUsers[3].id, "PERFIL", infUsers[3].tier, 7, 20);   // Tio Juca — já encerrado (histórico)
  await mkBoost(brandUsers[1].id, "PERFIL", brandUsers[1].tier, 15, 4);  // Studio Vitta (marca)
  await mkBoost(brandUsers[4].id, "PERFIL", brandUsers[4].tier, 30, 6);  // FinZen (marca)
  await mkBoost(brandUsers[1].id, "CAMPANHA", brandUsers[1].tier, 7, 1, campaignIds[2]); // Aula experimental
  await mkBoost(brandUsers[4].id, "CAMPANHA", brandUsers[4].tier, 15, 3, campaignIds[5]); // FinZen
  await mkBoost(brandUsers[6].id, "CAMPANHA", brandUsers[6].tier, 15, 2, campaignIds[7]); // Glow

  // ---------------- admin ----------------
  await db.insert(users).values({ email: "admin@influ.app", passwordHash: pass, name: "Equipe Influ", role: "ADMIN", city: "Joinville", state: "SC" });

  // ---------------- demo grande: +130 influenciadores, +50 marcas, 3 agências e 6 meses de histórico ----------------
  const extra = await seedExtra(db, Schema, pass);

  // ---------------- extras da demo: códigos de indicação e a collab da padaria ----------------
  await db.execute(sql`update users set referral_code = 'LARI-DEMO' where email = 'influencer@influ.app'`);
  await db.execute(sql`update users set referral_code = 'PADARIA-DEMO' where email = 'marca@influ.app'`);
  {
    const { collabs, collabMessages } = await import("./index");
    const [col] = await db.insert(collabs).values({
      brandId: ze.id, title: "Sábado do café colonial", description: "Vamos reunir criadores de Joinville para mostrar a nova mesa de café colonial. Cada um grava o seu Reels e a gente faz uma foto todos juntos!",
      deliverables: "- 1 Reels no dia\n- 3 stories ao vivo marcando @padariadoseuze\n- Divulgar o cupom de cada um", platform: "INSTAGRAM",
      amountPerSlot: 20000, slots: 4, tier: "BRONZE", eventDate: days(9), city: "Joinville", state: "SC",
    }).returning();
    const team = [infUsers[1], infUsers[2]];
    await db.insert(deals).values(team.map((t, j) => ({
      influencerId: t.id, brandId: ze.id, createdById: t.id, collabId: col.id, title: "Sábado do café colonial (collab)",
      deliverables: "- 1 Reels no dia\n- 3 stories ao vivo", platform: "INSTAGRAM", amount: 20000,
      status: (j === 0 ? "EM_EXECUCAO" : "AGUARDANDO_PAGAMENTO") as "EM_EXECUCAO" | "AGUARDANDO_PAGAMENTO", contractHash: "demo", contractText: "Contrato de demonstração.",
      paidAt: j === 0 ? days(-1) : null, escrowAmount: j === 0 ? 20000 : 0, scriptRequired: true, deadline: days(12),
    })));
    await db.insert(collabMessages).values([
      { collabId: col.id, senderId: ze.id, content: "Bom dia, pessoal! A mesa fica pronta às 8h. Quem chegar 7h30 grava o pão saindo do forno 🥖", createdAt: days(-1) },
      { collabId: col.id, senderId: team[0].id, content: "Tô dentro! Posso gravar a abertura das portas?", createdAt: days(-0.9) },
      { collabId: col.id, senderId: team[1].id, content: "Eu chego às 8h. Vamos fazer a foto em grupo no final?", createdAt: days(-0.8) },
    ]);
  }

  // ---------------- notificações iniciais (para o sino da demo não começar vazio) ----------------
  const ago = (min: number) => new Date(Date.now() - min * 60000);
  await db.insert(notifications).values([
    { userId: lari.id, kind: "MENSAGEM", title: `Nova mensagem de ${ze.company}`, body: "Que bom, Lari! Pode sim. Queria que aparecesse a mesa do café colonial…", link: `/parcerias/${d1.id}`, dealId: d1.id, createdAt: ago(90) },
    { userId: lari.id, kind: "CURTIDA", title: `${brandUsers[1].company} curtiu sua publicação`, body: "", link: "/feed", count: 14, createdAt: ago(180) },
    { userId: lari.id, kind: "SEGUIDOR", title: `${brandUsers[2].company} começou a seguir você`, body: "Veja o perfil e siga de volta.", link: `/marcas/${brandUsers[2].id}`, createdAt: ago(300) },
    { userId: lari.id, kind: "CONTA", title: "Bem-vindo à Influ! 🎉", body: "Cadastre seus serviços para aparecer na vitrine.", link: "/perfil/servicos", createdAt: ago(60 * 24 * 3), readAt: ago(60 * 24 * 3) },
    { userId: ze.id, kind: "PROPOSTA", title: `${INF[0][0]} quer fechar uma parceria`, body: "\"Café colonial de domingo\" por R$ 300,00", link: `/parcerias/${d1.id}`, dealId: d1.id, createdAt: ago(60) },
    { userId: ze.id, kind: "SEGUIDOR", title: `${INF[1][0]} começou a seguir você`, body: "Veja o perfil e siga de volta.", link: `/influenciadores/${infUsers[1].id}`, createdAt: ago(240) },
    { userId: ze.id, kind: "CONTA", title: "Bem-vindo à Influ! 🎉", body: "Encontre influenciadores do seu nível na vitrine.", link: "/explorar", createdAt: ago(60 * 24 * 5), readAt: ago(60 * 24 * 5) },
  ]);

  // ---------------- imagens ilustrativas: todo perfil da demo sem foto ganha avatar/logo e capa ----------------
  await illustrateDemo();

  // uma criadora menor de idade (16 anos), já autorizada pela mãe: mostra o selo e a assinatura do responsável
  await db.execute(sql`update users set birth_date = to_char((now() at time zone 'America/Sao_Paulo')::date - interval '16 years 3 months', 'YYYY-MM-DD'),
    guardian_name = 'Cláudia Ribeiro', guardian_email = 'claudia.responsavel@demo.influ.app', guardian_tax_id = '52998224725',
    guardian_relation = 'Mãe', guardian_consent_at = now() - interval '20 days', guardian_consent_meta = 'demonstração'
    where id = (select id from users where role = 'INFLUENCER' and email like '%@demo.influ.app' order by email limit 1 offset 3)`);

  // planos Pro, hype da comunidade, campanha agendada e conversa entre criadores
  await seedPlansAndCommunity();

  // contas da demo já aceitaram os Termos (a versão atual)
  const { TERMS_VERSION } = await import("../lib/legal");
  await db.execute(sql`update users set terms_version = ${TERMS_VERSION}, terms_accepted_at = created_at`);

  return {
    skipped: false,
    message: `✔ ${INF.length + extra.influencers} influenciadores, ${BR.length + extra.brands} marcas, ${extra.agencies} agências, ${extra.deals + 12} parcerias (6 meses). ` +
      (process.env.SEED_PASSWORD ? "Contas de demonstração com a senha definida em SEED_PASSWORD." : "Contas de demonstração (senha influ123): influencer@influ.app · marca@influ.app · agencia@influ.app · admin@influ.app"),
  };
}

/**
 * Demonstração dos recursos de planos e comunidade:
 *  - ~15% dos criadores e ~25% das marcas são Pro (com 6 meses de mensalidades no extrato → MRR no painel);
 *    as contas principais (Lari e Padaria) continuam no Grátis para mostrar os limites; o Studio Vitta é Pro;
 *  - hypes dos últimos 7 dias (no máximo 3 por conta, como na regra);
 *  - "Sobre" (resumo) nas campanhas e uma campanha agendada do Studio Vitta;
 *  - uma conversa entre criadoras já aberta e um convite esperando a Lari.
 */
export async function seedPlansAndCommunity() {
  const { db } = await import("./index");
  // as contas principais da demo "existem" há alguns meses (o hype exige conta com 3+ dias)
  await db.execute(sql`update users set created_at = now() - interval '120 days' where email similar to '%@(demo.)?influ.app' and created_at > now() - interval '3 days'`);
  await db.execute(sql`update users set plan = 'PRO', plan_until = now() + interval '18 days', plan_auto_renew = true
    where email = 'studiovittapilates@demo.influ.app'
       or (email similar to '%@(demo|gen).influ.app' and role = 'INFLUENCER' and birth_date is null and abs(hashtext(id)) % 100 < 12)
       or (email similar to '%@(demo|gen).influ.app' and role = 'BRAND' and abs(hashtext(id)) % 100 < 22)`);
  // mensalidades pagas nos últimos meses (receita recorrente crescendo)
  await db.execute(sql`insert into transactions (id, user_id, type, amount, description, created_at)
    select gen_random_uuid()::text, u.id, 'ASSINATURA', case when u.role = 'BRAND' then -9900 else -2990 end, 'Plano Pro: renovação', now() - (m || ' months')::interval - interval '12 days'
    from users u cross join generate_series(0, 5) m
    where u.plan = 'PRO' and m <= abs(hashtext(u.id)) % 6`);
  // hypes: cada conta dá até 3, com alguns perfis bem mais queridos que outros
  await db.execute(sql`with givers as (
      select id, row_number() over () as rn from users where role in ('INFLUENCER','BRAND') and email similar to '%@(demo|gen).influ.app' and birth_date is null and abs(hashtext(id || 'h')) % 100 < 45
    ), targets as (
      select id, row_number() over (order by abs(hashtext(id || 't'))) as rk from users where role in ('INFLUENCER','BRAND') and deleted_at is null
    )
    insert into hypes (id, from_user_id, target_user_id, created_at)
    select gen_random_uuid()::text, g.id, t.id, now() - ((abs(hashtext(g.id || k)) % 140) || ' hours')::interval
    from givers g cross join generate_series(1, 3) k
    join targets t on t.rk = 1 + (abs(hashtext(g.id || k::text)) % 12) * (1 + k % 2)
    where t.id <> g.id
    on conflict do nothing`);
  await db.execute(sql`delete from hypes h using hypes h2 where h.from_user_id = h2.from_user_id and h.target_user_id = h2.target_user_id and h.id > h2.id`);
  await db.execute(sql`insert into hypes (id, from_user_id, target_user_id, created_at)
    select gen_random_uuid()::text, u.id, (select id from users where email = 'influencer@influ.app'), now() - interval '2 days'
    from users u where u.email like '%@demo.influ.app' and u.role = 'BRAND'
      and (select count(*) from hypes h where h.from_user_id = u.id) < 3
      and not exists (select 1 from hypes h where h.from_user_id = u.id and h.target_user_id = (select id from users where email = 'influencer@influ.app'))
    order by u.email limit 4`);
  // catálogo de produtos: Padaria e Studio Vitta (as duas contas de demonstração de marca)
  await db.execute(sql`insert into brand_products (id, brand_id, name, description, price, url, created_at)
    select gen_random_uuid()::text, b.id, x.name, x.descr, x.price, null, now() - interval '30 days'
    from brand_profiles b join users u on u.id = b.user_id
    join (values
      ('marca@influ.app', 'Café colonial para 2', 'Mesa completa de domingo: pães, bolos, frios e café passado.', 8900),
      ('marca@influ.app', 'Pão de fermentação natural', 'Fermentação de 24h, casca crocante. O mais pedido da casa.', 1800),
      ('marca@influ.app', 'Bolo de cenoura com chocolate', 'Receita da família desde 1998.', 3500),
      ('studiovittapilates@demo.influ.app', 'Aula experimental de pilates', 'Aula individual de 50 minutos com avaliação postural.', 0),
      ('studiovittapilates@demo.influ.app', 'Plano mensal 2x por semana', 'Pilates em aparelhos, turmas de até 3 alunos.', 32000),
      ('studiovittapilates@demo.influ.app', 'Kit garrafinha + toalha Vitta', 'Brinde para alunos novos.', 6900)
    ) as x(email, name, descr, price) on x.email = u.email`);
  await db.execute(sql`update brand_products set price = null where price = 0`);
  // a campanha do café colonial já usa os produtos do catálogo
  await db.execute(sql`update campaigns c set product_ids = (select array_agg(p.id order by p.price desc nulls last) from brand_products p where p.brand_id = c.brand_id and p.name in ('Café colonial para 2', 'Pão de fermentação natural'))
    where c.brand_id = (select b.id from brand_profiles b join users u on u.id = b.user_id where u.email = 'marca@influ.app') and c.title ilike '%café colonial%'`);

  // campanhas distribuídas: uma marca Diamante (automática, já com criadores) e o Studio Vitta (escolhe os candidatos)
  await seedDistributed();
  // 🌱 Sementes, 🏆 desafios abertos e 🔗 afiliados
  await seedGrowth();

  // resumo ("Sobre") nas campanhas: a primeira frase da descrição
  await db.execute(sql`update campaigns set summary = left(split_part(description, '. ', 1), 180) where summary is null and description <> ''`);
  // campanha agendada (recurso Pro) do Studio Vitta
  await db.execute(sql`insert into campaigns (id, brand_id, title, description, summary, deliverables, niches, platforms, budget, tier, open, publish_at, created_at)
    select gen_random_uuid()::text, b.id, 'Semana do Pilates de Verão', 'Vamos lançar a turma de verão com aula experimental grátis. Buscamos criadoras de fitness e bem-estar de Joinville.',
      'Lançamento da turma de verão com aula experimental grátis.', E'- 1 Reels mostrando a aula experimental\n- 3 stories com o link de agendamento\n- Prazo: 7 dias após o depósito',
      array['fitness','saúde'], array['INSTAGRAM','TIKTOK'], 80000, b.tier, true, now() + interval '3 days', now()
    from brand_profiles b join users u on u.id = b.user_id where u.email = 'studiovittapilates@demo.influ.app'`);
  // conversas entre criadoras (adultas): uma aberta, um convite para a Lari
  await db.execute(sql`with a as (select id from users where email like '%@demo.influ.app' and role = 'INFLUENCER' and birth_date is null order by email limit 2),
    lari as (select id from users where email = 'influencer@influ.app'),
    t1 as (insert into peer_threads (id, from_user_id, to_user_id, topic, status, created_at)
      select gen_random_uuid()::text, (select id from a limit 1), (select id from lari), 'Bora gravar um Reels juntas de café da manhã fit em Joinville? Uma receita no perfil de cada uma.', 'ACEITO', now() - interval '2 days' returning id, from_user_id, to_user_id)
    insert into peer_messages (id, thread_id, sender_id, content, created_at)
    select gen_random_uuid()::text, t1.id, t1.from_user_id, 'Oi Lari! Pensei em gravar no sábado de manhã. Topa?', now() - interval '2 days' from t1
    union all select gen_random_uuid()::text, t1.id, t1.to_user_id, 'Topo! Eu levo a tapioca, você leva o café 😄', now() - interval '1 day' from t1`);
  await db.execute(sql`insert into peer_threads (id, from_user_id, to_user_id, topic, status, created_at)
    select gen_random_uuid()::text, (select id from users where email like '%@demo.influ.app' and role = 'INFLUENCER' and birth_date is null order by email limit 1 offset 1),
      (select id from users where email = 'influencer@influ.app'), 'Collab de desafio de 7 dias de treino em casa: eu no TikTok, você no Instagram, marcando uma à outra.', 'PENDENTE', now() - interval '3 hours'`);
}

async function seedGrowth() {
  const { db, users, influencerProfiles, socialAccounts } = await import("./index");
  const pass = await bcrypt.hash(DEMO_PASSWORD, 10);
  // uma conta Semente para testar: 1.900 no Instagram + 900 no TikTok (não chega a 3.000 em nenhuma)
  const [u] = await db.insert(users).values({ email: "semente@influ.app", passwordHash: pass, name: "Bia Rocha", role: "INFLUENCER", city: "Santos", state: "SP",
    termsVersion: (await import("../lib/legal")).TERMS_VERSION, termsAcceptedAt: new Date(), createdAt: new Date(Date.now() - 20 * 86400_000) }).returning();
  await db.insert(influencerProfiles).values({ userId: u.id, handle: "@biarocha", bio: "Começando a criar conteúdo de lifestyle e gastronomia em Santos.", niches: ["lifestyle", "gastronomia"],
    platforms: ["INSTAGRAM", "TIKTOK"], contentTypes: ["Reels", "Stories"], followers: 2800, engagementRate: 6.2, priceFrom: 5000, tier: "BRONZE", seed: true,
    socialLinks: { INSTAGRAM: "https://instagram.com/biarocha", TIKTOK: "https://tiktok.com/@biarocha" } });
  await db.insert(socialAccounts).values([
    { userId: u.id, platform: "INSTAGRAM", handle: "@biarocha", url: "https://instagram.com/biarocha", followers: 1900 },
    { userId: u.id, platform: "TIKTOK", handle: "@biarocha", url: "https://tiktok.com/@biarocha", followers: 900 },
  ]);
  // quem não tem 3.000 numa rede principal vira Semente (mesma regra do app)
  await db.execute(sql`update influencer_profiles ip set seed = not exists (select 1 from social_accounts s where s.user_id = ip.user_id
    and s.platform in ('INSTAGRAM','TIKTOK','YOUTUBE','TWITCH','KWAI','KICK') and s.followers >= 3000)`);

  // desafios abertos: Padaria do Seu Zé e Studio Vitta
  await db.execute(sql`insert into challenges (id, brand_id, title, description, rules, prize, platforms, ends_at, created_at)
    select 'desafio-cafe', u.id, 'Mostre seu café da manhã com o pão da Padaria do Seu Zé', 'Queremos ver como Joinville toma café!',
      E'- 1 story ou Reels com o pão ou o café colonial\n- Marcar @padariadoseuze e usar #CafeDoSeuZe', 'Café colonial para 2 + repost no nosso perfil',
      array['INSTAGRAM','TIKTOK'], now() + interval '12 days', now() - interval '2 days' from users u where u.email = 'marca@influ.app'
    union all select 'desafio-vitta', u.id, 'Desafio 5 minutos de alongamento', 'Mostre uma pausa de alongamento no meio do dia.',
      E'- 1 Reels de até 30 s alongando\n- Marcar @studiovitta', '1 mês de aulas grátis para o destaque', array['INSTAGRAM'], now() + interval '20 days', now() - interval '1 day'
      from users u where u.email = 'studiovittapilates@demo.influ.app'`);
  await db.execute(sql`insert into challenge_entries (id, challenge_id, user_id, url, note, status, created_at)
    select gen_random_uuid()::text, 'desafio-cafe', u.id, 'https://www.instagram.com/p/demo-' || left(u.id, 6), null, case when u.email = 'semente@influ.app' then 'DESTAQUE' else 'ENVIADO' end, now() - interval '1 day'
    from users u where u.email in ('semente@influ.app') or u.id in (select p.user_id from influencer_profiles p join users x on x.id = p.user_id where p.seed and x.email like '%@gen.influ.app' and x.birth_date is null order by x.email limit 2)`);

  // programa de afiliados da Padaria (cupom com 8% de comissão) e a Bia já divulgando
  await db.execute(sql`insert into affiliate_programs (id, brand_id, benefit, commission_percent, description)
    select 'afiliados-padaria', u.id, '10% de desconto', 8, 'Vale na loja e no delivery. Não vale com outras promoções.' from users u where u.email = 'marca@influ.app'
    union all select 'afiliados-vitta', u.id, '1ª aula grátis + 15% no plano', 12, null from users u where u.email = 'studiovittapilates@demo.influ.app'`);
  await db.execute(sql`insert into coupons (id, brand_id, influencer_id, affiliate_program_id, code, benefit)
    select 'cupom-bia', b.id, s.id, 'afiliados-padaria', 'BIA10', '10% de desconto' from users b, users s where b.email = 'marca@influ.app' and s.email = 'semente@influ.app'`);
  await db.execute(sql`insert into coupon_uses (id, coupon_id, amount, source, note, commission, created_at) values
    (gen_random_uuid()::text, 'cupom-bia', 4800, 'MANUAL', 'Balcão', 384, now() - interval '3 days'),
    (gen_random_uuid()::text, 'cupom-bia', 12500, 'MANUAL', 'Delivery', 1000, now() - interval '1 day')`);
}

async function seedDistributed() {
  const { db } = await import("./index");
  const terms = "TERMO DE ADESÃO — CAMPANHA DISTRIBUÍDA (demonstração). Cada criador que adere assina este termo; o valor da vaga já está depositado e retido pela Influ até a aprovação da entrega.";
  await db.execute(sql`update users set plan = 'PRO', plan_until = now() + interval '25 days'
    where id = (select u.id from users u join brand_profiles b on b.user_id = u.id where b.tier = 'DIAMANTE' and u.email similar to '%@(demo|gen).influ.app' order by u.email limit 1)`);
  await db.execute(sql`with b as (select u.id, b.company_name from users u join brand_profiles b on b.user_id = u.id where b.tier = 'DIAMANTE' and u.email similar to '%@(demo|gen).influ.app' order by u.email limit 1)
    insert into distributed_campaigns (id, brand_id, title, summary, description, deliverables, platforms, niches, amount_per_slot, slots, target_tiers, approval, deadline_days, funded, contract_text, contract_hash, brand_signed_at, brand_sign_meta, created_at)
    select 'dist-demo-diamante', b.id, 'Lançamento nacional: conta digital sem tarifa',
      'Dezenas de criadores mostrando como abriram a conta em 5 minutos.',
      'Queremos criadores reais, de todas as regiões, contando a experiência de abrir a conta pelo celular. Tom leve, sem roteiro decorado.',
      E'- 1 Reels de até 45 s abrindo a conta\n- 2 stories com o link do convite\n- Marcar a marca e usar #publi',
      array['INSTAGRAM','TIKTOK'], array['finanças','lifestyle'], 15000, 40, array['BRONZE','PRATA'], 'AUTO', 10, 600000,
      ${terms}, md5(${terms}), now() - interval '6 days', 'demonstração', now() - interval '6 days' from b`);
  await db.execute(sql`insert into transactions (id, user_id, type, amount, description, created_at)
    select gen_random_uuid()::text, brand_id, 'RETENCAO', -funded, 'Verba reservada: campanha distribuída "' || title || '" (' || slots || ' vagas)', created_at from distributed_campaigns where id = 'dist-demo-diamante'`);
  // 7 criadores Bronze/Prata já entraram: em produção, entregues e concluídos
  await db.execute(sql`with c as (select * from distributed_campaigns where id = 'dist-demo-diamante'),
    inf as (select u.id, row_number() over (order by u.email) rn from users u join influencer_profiles p on p.user_id = u.id
      where p.tier in ('BRONZE','PRATA') and u.email like '%@gen.influ.app' and u.birth_date is null limit 7)
    insert into deals (id, influencer_id, brand_id, created_by_id, distributed_id, title, deliverables, platform, amount, status,
      contract_text, contract_hash, brand_signed_at, influencer_signed_at, escrow_amount, paid_at, deadline,
      delivery_url, delivered_at, auto_release_at, completed_at, metrics_reach, metrics_views, metrics_submitted_at, created_at, updated_at)
    select gen_random_uuid()::text, inf.id, c.brand_id, inf.id, c.id, c.title, c.deliverables, 'INSTAGRAM', c.amount_per_slot,
      (case when inf.rn <= 3 then 'CONCLUIDA' when inf.rn <= 5 then 'ENTREGUE' else 'EM_EXECUCAO' end)::deal_status,
      c.contract_text, c.contract_hash, c.brand_signed_at, now() - (inf.rn || ' days')::interval,
      case when inf.rn <= 3 then 0 else c.amount_per_slot end, now() - (inf.rn || ' days')::interval, now() + ((10 - inf.rn) || ' days')::interval,
      case when inf.rn <= 5 then 'https://instagram.com/p/demo' || inf.rn end,
      case when inf.rn <= 5 then now() - interval '1 day' end,
      case when inf.rn between 4 and 5 then now() + interval '2 days' end,
      case when inf.rn <= 3 then now() - interval '12 hours' end,
      case when inf.rn <= 3 then 4000 + inf.rn * 1700 end, case when inf.rn <= 3 then 9000 + inf.rn * 3100 end,
      case when inf.rn <= 3 then now() - interval '6 hours' end, now() - (inf.rn || ' days')::interval, now()
    from inf, c`);
  // Studio Vitta (Marca Pro da demo): a marca escolhe os candidatos
  await db.execute(sql`insert into distributed_campaigns (id, brand_id, title, summary, description, deliverables, platforms, niches, amount_per_slot, slots, target_tiers, approval, deadline_days, funded, contract_text, contract_hash, brand_signed_at, brand_sign_meta, created_at)
    select 'dist-demo-vitta', u.id, 'Desafio 7 dias de pilates em casa', 'Criadoras mostrando a rotina de 7 dias com exercícios do Studio Vitta.',
      'Vamos enviar uma série de 7 exercícios curtos. A ideia é mostrar a evolução na semana, de forma leve e real.',
      E'- 3 stories ao longo da semana\n- 1 Reels no 7º dia com o antes e depois\n- Usar #publi e marcar o Studio',
      array['INSTAGRAM'], array['fitness','saúde'], 8000, 15, array['BRONZE'], 'MANUAL', 14, 120000, ${terms}, md5(${terms}), now() - interval '1 day', 'demonstração', now() - interval '1 day'
    from users u where u.email = 'studiovittapilates@demo.influ.app'`);
  await db.execute(sql`insert into transactions (id, user_id, type, amount, description, created_at)
    select gen_random_uuid()::text, brand_id, 'RETENCAO', -funded, 'Verba reservada: campanha distribuída "' || title || '" (' || slots || ' vagas)', created_at from distributed_campaigns where id = 'dist-demo-vitta'`);
  await db.execute(sql`insert into distributed_applications (id, distributed_id, influencer_id, message, created_at)
    select gen_random_uuid()::text, 'dist-demo-vitta', u.id, 'Faço conteúdo de treino em casa e meu público é 80% feminino!', now() - interval '5 hours'
    from users u join influencer_profiles p on p.user_id = u.id where p.niches && array['fitness'] and p.tier = 'BRONZE' and u.birth_date is null and u.email like '%@gen.influ.app' order by u.email limit 3`);

  // lista de espera de demonstração (para ver a curadoria em Admin → Lista de espera)
  type W = [string, string, string, string, string, [string, string, number][], string[], number | null, string | null, string | null, boolean, string | null, number];
  const wl: W[] = [
    ["INFLUENCER", "Carla Nunes", "carla", "Santos", "SP", [["INSTAGRAM", "@carlanaestrada", 18400], ["TIKTOK", "@carla.viaja", 9200]], ["viagem", "lifestyle"], 40000, "Roteiros baratos pela Baixada e litoral norte.", null, true, null, 3],
    ["INFLUENCER", "Diego Rocha", "diego", "São Vicente", "SP", [["YOUTUBE", "@diegogameplays", 52000], ["TWITCH", "@diegorocha", 8100]], ["games"], 60000, "Lives de FPS toda noite, público 16-24.", null, true, "CARLA", 2],
    ["INFLUENCER", "Bruna Lima", "bruna", "Guarujá", "SP", [["INSTAGRAM", "@brunafit", 3100]], ["fitness"], 15000, "Treinos curtos para quem trabalha o dia todo.", null, true, "CARLA", 1],
    ["INFLUENCER", "Lucas Pequeno", "lucas", "Praia Grande", "SP", [["TIKTOK", "@lucaspq", 420]], ["humor"], null, null, null, true, null, 1],
    ["INFLUENCER", "Ana Paula Reis", "anapaula", "Santos", "SP", [["INSTAGRAM", "@anapaulareis", 7600]], ["beleza"], null, null, null, false, null, 0],
    ["BRAND", "Rafael Torres", "pizzariabella", "Santos", "SP", [["INSTAGRAM", "@pizzariabella", 12000]], ["gastronomia"], 250000, "Criadores de gastronomia da Baixada", "Rodízio novo às quartas", true, "CARLA", 2],
    ["BRAND", "Fernanda Alves", "lojaonda", "Guarujá", "SP", [], ["moda"], 600000, "Criadoras de moda praia", null, true, null, 1],
  ];
  for (const [kind, name, slug, city, state, socials, niches, money, text, idea, confirmed, ref, days] of wl) {
    const brand = kind === "BRAND";
    await db.execute(sql`insert into waitlist (id, kind, name, email, phone, city, state, birth_date, handle, socials, followers, niches, content_types, price_from, bio,
        company_name, segment, monthly_budget, looking_for, campaign_idea, consent_at, consent_meta, confirmed_at, ref_code, referred_by, created_at)
      values (gen_random_uuid()::text, ${kind}, ${name}, ${slug + "@lista.demo.influ.app"}, '13990000000', ${city}, ${state}, ${brand ? null : "1995-04-12"},
        ${socials[0]?.[1] ?? null}, ${JSON.stringify(socials.map(([platform, handle, followers]) => ({ platform, handle, followers })))}::jsonb, ${brand ? 0 : socials.reduce((a, x) => a + x[2], 0)},
        ${brand ? "{}" : `{${niches.join(",")}}`}::text[], ${brand ? "{}" : "{Reels,Stories}"}::text[], ${brand ? null : money}, ${brand ? null : text},
        ${brand ? name === "Rafael Torres" ? "Pizzaria Bella Napoli" : "Loja Onda Praia" : null}, ${brand ? niches[0] : null}, ${brand ? money : null}, ${brand ? text : null}, ${idea},
        now() - make_interval(days => ${days}), 'demonstração', ${confirmed ? sql`now() - make_interval(days => ${days})` : null}, ${slug.toUpperCase().slice(0, 6)}, ${ref}, now() - make_interval(days => ${days}))`);
  }
}

/** Perfis fictícios sem foto recebem ilustrações (veja src/lib/illustrations.ts). Fotos que já existem não mudam. */
export async function illustrateDemo() {
  const { db, users } = await import("./index");
  const rows = await db.execute(sql`
    select u.id, u.name, u.email, u.role, u.avatar_url, u.cover_url, p.niches[1] as niche, b.segment, b.company_name, a.agency_name
    from users u
    left join influencer_profiles p on p.user_id = u.id
    left join brand_profiles b on b.user_id = u.id
    left join agency_profiles a on a.user_id = u.id
    where u.role <> 'ADMIN' and u.deleted_at is null and u.email like '%influ.app' -- só contas da demo, nunca usuários reais
      and (u.avatar_url is null or u.cover_url is null)`);
  const enc = encodeURIComponent;
  for (const r of rows.rows as { id: string; name: string; email: string; role: string; avatar_url: string | null; cover_url: string | null; niche: string | null; segment: string | null; company_name: string | null; agency_name: string | null }[]) {
    const theme = r.niche ?? r.segment ?? "lifestyle";
    // pessoas: foto realista da demo (ou iniciais); marcas e agências: logo gerado
    const avatar = r.avatar_url ?? demoPhoto(r.email) ?? (r.role === "INFLUENCER"
      ? null
      : `/api/img/logo/${r.id}?n=${enc(r.company_name ?? r.agency_name ?? r.name)}&s=${enc(theme)}`);
    const cover = r.cover_url ?? `/api/img/cover/${r.id}?s=${enc(theme)}`;
    await db.update(users).set({ avatarUrl: avatar, coverUrl: cover }).where(eq(users.id, r.id));
  }
  return rows.rows.length;
}
