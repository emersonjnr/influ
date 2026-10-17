// Popula o banco com dados de demonstração (pessoas e marcas FICTÍCIAS).
// Pelo terminal:  npm run db:seed          (APAGA TUDO e recria)
//                 npm run db:seed -- --if-empty   (só se o banco estiver vazio)
// Em produção (Vercel) use a rota protegida /api/admin/seed — veja DEPLOY.md.
import bcrypt from "bcryptjs";
import { sql, eq } from "drizzle-orm";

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
  await db.execute(sql`TRUNCATE rate_limits, provider_events, payouts, payments, coupon_uses, coupons, collab_messages, collabs, agency_members, agency_profiles, notifications, email_outbox, password_resets, login_attempts, post_comments, post_likes, posts, follows, favorites, social_accounts, boosts, portfolio_items, media, reviews, transactions, messages, deals, campaigns, offers, brand_profiles, influencer_profiles, users CASCADE`);

  const pass = await bcrypt.hash("influ123", 10);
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
      avatarUrl: INF_AVATAR[i] ? IMG(INF_AVATAR[i]) : null, coverUrl: INF_COVER[i] ? IMG(INF_COVER[i]) : null,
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

  // contas da demo já aceitaram os Termos (a versão atual)
  const { TERMS_VERSION } = await import("../lib/legal");
  await db.execute(sql`update users set terms_version = ${TERMS_VERSION}, terms_accepted_at = created_at`);

  return {
    skipped: false,
    message: `✔ ${INF.length + extra.influencers} influenciadores, ${BR.length + extra.brands} marcas, ${extra.agencies} agências, ${extra.deals + 12} parcerias (6 meses). ` +
      "Contas de demonstração (senha influ123): influencer@influ.app · marca@influ.app · agencia@influ.app · admin@influ.app",
  };
}

/** Perfis fictícios sem foto recebem ilustrações (veja src/lib/illustrations.ts). Fotos que já existem não mudam. */
export async function illustrateDemo() {
  const { db, users } = await import("./index");
  const { guessGender } = await import("../lib/illustrations");
  const rows = await db.execute(sql`
    select u.id, u.name, u.role, u.avatar_url, u.cover_url, p.niches[1] as niche, b.segment, b.company_name, a.agency_name
    from users u
    left join influencer_profiles p on p.user_id = u.id
    left join brand_profiles b on b.user_id = u.id
    left join agency_profiles a on a.user_id = u.id
    where u.role <> 'ADMIN' and u.deleted_at is null and u.email like '%influ.app' -- só contas da demo, nunca usuários reais
      and (u.avatar_url is null or u.cover_url is null)`);
  const enc = encodeURIComponent;
  for (const r of rows.rows as { id: string; name: string; role: string; avatar_url: string | null; cover_url: string | null; niche: string | null; segment: string | null; company_name: string | null; agency_name: string | null }[]) {
    const theme = r.niche ?? r.segment ?? "lifestyle";
    const avatar = r.avatar_url ?? (r.role === "INFLUENCER"
      ? `/api/img/avatar/${r.id}?g=${guessGender(r.name)}`
      : `/api/img/logo/${r.id}?n=${enc(r.company_name ?? r.agency_name ?? r.name)}&s=${enc(theme)}`);
    const cover = r.cover_url ?? `/api/img/cover/${r.id}?s=${enc(theme)}`;
    await db.update(users).set({ avatarUrl: avatar, coverUrl: cover }).where(eq(users.id, r.id));
  }
  return rows.rows.length;
}
