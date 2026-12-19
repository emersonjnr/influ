// ============================================================
// Camada de IA do Influ
//
// Provedor principal: Microsoft Foundry (modelo gpt-6-luna, barato e rápido).
// Reserva: Groq (grátis). Se o Foundry falhar ou não estiver configurado, tenta o Groq.
//
// Regra de ouro: TODA função de IA tem um "plano B" sem IA.
// Se nenhuma chave estiver configurada ou as APIs falharem, o app
// continua funcionando com regras simples. Isso é essencial
// numa demo para investidor: nada pode quebrar ao vivo.
// ============================================================
import "server-only";
import { NICHES, PLATFORMS, STATES, TIERS } from "./constants";
import type { Tier } from "@/db/schema";

const GROQ_URL = "https://api.groq.com/openai/v1/chat/completions";

const foundryOn = () => Boolean(process.env.AZURE_FOUNDRY_RESOURCE && process.env.AZURE_FOUNDRY_API_KEY);
const groqOn = () => Boolean(process.env.GROQ_API_KEY);
export const aiEnabled = () => foundryOn() || groqOn();

type ChatMsg = { role: "system" | "user" | "assistant"; content: string };
type ChatOpts = { json?: boolean; fast?: boolean; timeoutMs?: number; maxTokens?: number };

/** Uma chamada no formato chat completions (OpenAI). Retorna null em qualquer falha. */
async function chatCall(name: string, url: string, key: string, body: Record<string, unknown>, timeoutMs: number) {
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json", Authorization: `Bearer ${key}` },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(timeoutMs),
    });
    if (!res.ok) {
      console.error(`[IA] ${name} respondeu`, res.status, (await res.text()).slice(0, 300));
      return null;
    }
    const data = await res.json();
    return (data.choices?.[0]?.message?.content as string) || null;
  } catch (e) {
    console.error(`[IA] ${name} falhou:`, (e as Error).message);
    return null;
  }
}

/** Foundry: gpt-6-luna raciocina antes de responder (sem temperature; max_completion_tokens inclui o raciocínio). */
function foundry(messages: ChatMsg[], opts: ChatOpts, timeoutMs: number) {
  const url = `https://${process.env.AZURE_FOUNDRY_RESOURCE}.openai.azure.com/openai/v1/chat/completions`;
  const effort = opts.fast ? "none" : "low";
  return chatCall("Foundry", url, process.env.AZURE_FOUNDRY_API_KEY!, {
    model: opts.fast ? process.env.AI_FAST_MODEL || process.env.AI_MODEL || "gpt-6-luna" : process.env.AI_MODEL || "gpt-6-luna",
    messages,
    reasoning_effort: effort,
    max_completion_tokens: (opts.maxTokens ?? 1200) + (effort === "none" ? 0 : 1000),
    ...(opts.json ? { response_format: { type: "json_object" } } : {}),
  }, timeoutMs);
}

function groqCall(messages: ChatMsg[], opts: ChatOpts, timeoutMs: number) {
  return chatCall("Groq", GROQ_URL, process.env.GROQ_API_KEY!, {
    model: opts.fast ? process.env.GROQ_FAST_MODEL || "llama-3.1-8b-instant" : process.env.GROQ_MODEL || "llama-3.3-70b-versatile",
    messages,
    temperature: 0.3,
    max_tokens: opts.maxTokens ?? 1200,
    ...(opts.json ? { response_format: { type: "json_object" } } : {}),
  }, timeoutMs);
}

/** Chamada genérica ao modelo: Foundry primeiro, Groq de reserva. Retorna null em qualquer falha. */
export async function groq(messages: ChatMsg[], opts: ChatOpts = {}) {
  if (!aiEnabled()) return null;
  const timeoutMs = opts.timeoutMs ?? 20000;
  const started = Date.now();
  if (foundryOn()) {
    const out = await foundry(messages, opts, timeoutMs);
    if (out) return out;
  }
  const left = timeoutMs - (Date.now() - started);
  if (groqOn() && left > 1500) return groqCall(messages, opts, left);
  return null;
}

async function groqJson<T>(messages: ChatMsg[], opts: { fast?: boolean; timeoutMs?: number } = {}): Promise<T | null> {
  const out = await groq(messages, { ...opts, json: true });
  if (!out) return null;
  try { return JSON.parse(out) as T; } catch { return null; }
}

// ------------------------------------------------------------
// 0) LEITURA DE PRINT DO PÚBLICO (Instagram → Painel profissional → Seguidores)
//    Só no Foundry (o modelo do Groq não lê imagem). Sem IA, o criador preenche à mão.
// ------------------------------------------------------------
export const visionEnabled = () => foundryOn();

export type AudienceRead = {
  isInstagramAudience: boolean;
  femalePct: number | null;
  ages: Record<string, number>;
  topCity: string | null;
  topCityPct: number | null;
};

export async function readAudiencePrints(images: { mime: string; b64: string }[]): Promise<AudienceRead | null> {
  if (!foundryOn() || !images.length) return null;
  const url = `https://${process.env.AZURE_FOUNDRY_RESOURCE}.openai.azure.com/openai/v1/chat/completions`;
  const out = await chatCall("Foundry (print)", url, process.env.AZURE_FOUNDRY_API_KEY!, {
    model: process.env.AI_VISION_MODEL || process.env.AI_MODEL || "gpt-6-luna",
    reasoning_effort: "low",
    max_completion_tokens: 2500,
    response_format: { type: "json_object" },
    messages: [
      {
        role: "system",
        content: `Você lê prints da tela de PÚBLICO/SEGUIDORES das estatísticas (insights) do Instagram, em português ou inglês.
Junte as informações de todos os prints e responda SOMENTE JSON:
{ "isInstagramAudience": true se os prints são mesmo de estatísticas de público do Instagram, senão false,
  "femalePct": % de mulheres (número) ou null,
  "ages": { faixa: % } usando as faixas exatamente como aparecem ("13-17","18-24","25-34","35-44","45-54","55-64","65+"); use a aba "Todos"/"All" se houver; {} se não aparecer,
  "topCity": nome da cidade com maior % (sem o estado) ou null,
  "topCityPct": % dessa cidade ou null }
Copie os números como estão no print. Não invente: o que não aparecer fica null ou {}.`,
      },
      {
        role: "user",
        content: [
          { type: "text", text: `${images.length} print(s) do Instagram:` },
          ...images.map((i) => ({ type: "image_url", image_url: { url: `data:${i.mime};base64,${i.b64}` } })),
        ],
      },
    ],
  }, 45000);
  if (!out) return null;
  try {
    const j = JSON.parse(out) as Partial<AudienceRead>;
    return {
      isInstagramAudience: Boolean(j.isInstagramAudience),
      femalePct: typeof j.femalePct === "number" ? j.femalePct : null,
      ages: j.ages && typeof j.ages === "object" ? j.ages : {},
      topCity: typeof j.topCity === "string" ? j.topCity : null,
      topCityPct: typeof j.topCityPct === "number" ? j.topCityPct : null,
    };
  } catch { return null; }
}

// ------------------------------------------------------------
// 1) BUSCA INTELIGENTE: frase em português -> filtros estruturados
// ------------------------------------------------------------
export type SearchFilters = {
  niches: string[];
  platforms: string[];
  state?: string;
  city?: string;
  tiers: Tier[];
  maxPrice?: number; // reais
  minRating?: number;
  keywords: string[];
  source: "ia" | "regras";
};

const PLATFORM_WORDS: Record<string, string> = {
  insta: "INSTAGRAM", instagram: "INSTAGRAM", reels: "INSTAGRAM", stories: "INSTAGRAM",
  tiktok: "TIKTOK", "tik tok": "TIKTOK", youtube: "YOUTUBE", yt: "YOUTUBE", shorts: "YOUTUBE",
  kwai: "KWAI", twitter: "X", twitch: "TWITCH", live: "TWITCH", streamer: "TWITCH", kick: "KICK",
  facebook: "FACEBOOK", face: "FACEBOOK", threads: "THREADS", pinterest: "PINTEREST", linkedin: "LINKEDIN", snapchat: "SNAPCHAT", snap: "SNAPCHAT",
};
const STATE_NAMES: Record<string, string> = {
  "santa catarina": "SC", "são paulo": "SP", "sao paulo": "SP", "rio de janeiro": "RJ", "minas": "MG",
  "paraná": "PR", "parana": "PR", "rio grande do sul": "RS", "bahia": "BA", "pernambuco": "PE",
  "ceará": "CE", "ceara": "CE", "goiás": "GO", "goias": "GO", "distrito federal": "DF", "brasília": "DF",
};
const TIER_WORDS: Record<string, Tier> = {
  pequeno: "BRONZE", nano: "BRONZE", regional: "BRONZE", bronze: "BRONZE",
  micro: "PRATA", prata: "PRATA", médio: "OURO", medio: "OURO", ouro: "OURO",
  grande: "DIAMANTE", famoso: "DIAMANTE", diamante: "DIAMANTE", celebridade: "DIAMANTE",
};
const NICHE_SYNONYMS: Record<string, string> = {
  academia: "fitness", treino: "fitness", maquiagem: "beleza", skincare: "beleza", comida: "gastronomia",
  receita: "gastronomia", restaurante: "gastronomia", jogos: "games", gamer: "games", tech: "tecnologia",
  bebê: "maternidade", bebe: "maternidade", mãe: "maternidade", cachorro: "pets", gato: "pets",
  futebol: "esportes", investimento: "finanças", dinheiro: "finanças", carro: "automotivo", decoração: "casa e decoração",
};

/** Plano B: entende a frase com dicionários e palavras-chave */
export function parseSearchRules(q: string): SearchFilters {
  const t = ` ${q.toLowerCase()} `;
  const niches = new Set<string>();
  for (const n of NICHES) if (t.includes(n)) niches.add(n);
  for (const [w, n] of Object.entries(NICHE_SYNONYMS)) if (t.includes(w)) niches.add(n);
  const platforms = new Set<string>();
  for (const [w, p] of Object.entries(PLATFORM_WORDS)) if (t.includes(w)) platforms.add(p);
  let state: string | undefined;
  for (const [name, uf] of Object.entries(STATE_NAMES)) if (t.includes(name)) state = uf;
  const ufMatch = q.match(/\b([A-Z]{2})\b/);
  if (!state && ufMatch && STATES.includes(ufMatch[1])) state = ufMatch[1];
  const tiers = new Set<Tier>();
  for (const [w, tier] of Object.entries(TIER_WORDS)) if (t.includes(` ${w}`)) tiers.add(tier);
  const price = t.match(/(?:até|ate|max|máximo|maximo)\s*r?\$?\s*([\d.]+)\s*(mil|k)?/);
  let maxPrice: number | undefined;
  if (price) maxPrice = Number(price[1].replace(/\./g, "")) * (price[2] ? 1000 : 1);
  const city = q.match(/\b(?:de|em)\s+([A-ZÁÉÍÓÚÂÊÔÃÕ][a-záéíóúâêôãõç]{2,}(?:\s[A-ZÁÉÍÓÚÂÊÔÃÕ][a-záéíóúâêôãõç]+)?)/);
  return {
    niches: [...niches], platforms: [...platforms], state, tiers: [...tiers], maxPrice,
    city: city && !STATE_NAMES[city[1].toLowerCase()] ? city[1] : undefined,
    keywords: [], source: "regras",
  };
}

export async function parseSearch(q: string): Promise<SearchFilters> {
  const rules = parseSearchRules(q);
  const ai = await groqJson<Partial<SearchFilters>>([
    {
      role: "system",
      content:
        `Você converte buscas de um marketplace de influenciadores em filtros JSON.
Responda SOMENTE um JSON com as chaves:
niches (array, use apenas: ${NICHES.join(", ")}),
platforms (array, use apenas: ${PLATFORMS.join(", ")}),
state (sigla UF ou null), city (nome da cidade ou null),
tiers (array de ${TIERS.join(", ")}; BRONZE=pequeno/regional, PRATA=micro, OURO=médio, DIAMANTE=grande/famoso; [] se não mencionado),
maxPrice (número em reais ou null), minRating (1-5 ou null),
keywords (array de palavras importantes que não couberam nos outros campos).`,
    },
    { role: "user", content: q },
  ], { fast: true, timeoutMs: 6000 });
  if (!ai) return rules;
  return {
    niches: (ai.niches ?? []).filter((n) => NICHES.includes(n)),
    platforms: (ai.platforms ?? []).filter((p) => (PLATFORMS as readonly string[]).includes(p)),
    state: ai.state && STATES.includes(ai.state) ? ai.state : rules.state,
    city: ai.city || rules.city,
    tiers: (ai.tiers ?? []).filter((t) => TIERS.includes(t as Tier)) as Tier[],
    maxPrice: ai.maxPrice ?? rules.maxPrice,
    minRating: ai.minRating ?? undefined,
    keywords: (ai.keywords ?? []).slice(0, 5),
    source: "ia",
  };
}

// ------------------------------------------------------------
// 2) GERADOR DE BRIEFING: ideia solta -> campanha estruturada
// ------------------------------------------------------------
export type Briefing = {
  title: string; description: string; deliverables: string; niches: string[]; platforms: string[]; source: "ia" | "regras";
};
export async function generateBriefing(idea: string, company: string, segment: string): Promise<Briefing> {
  const ai = await groqJson<Omit<Briefing, "source">>([
    {
      role: "system",
      content: `Você é um estrategista de marketing de influência no Brasil. A partir da ideia da marca,
escreva um briefing de campanha claro e profissional, em português do Brasil.
Responda SOMENTE JSON: { "title": até 60 caracteres, "description": 2-4 frases sobre objetivo e público,
"deliverables": lista de entregas em linhas começando com "- " (formato, quantidade, prazo, menções obrigatórias, hashtag),
"niches": array usando apenas ${NICHES.join(", ")}, "platforms": array usando apenas ${PLATFORMS.join(", ")} }`,
    },
    { role: "user", content: `Marca: ${company} (segmento: ${segment}). Ideia: ${idea}` },
  ]);
  if (ai?.title) {
    return {
      ...ai,
      niches: (ai.niches ?? []).filter((n) => NICHES.includes(n)),
      platforms: (ai.platforms ?? []).filter((p) => (PLATFORMS as readonly string[]).includes(p)),
      source: "ia",
    };
  }
  const r = parseSearchRules(idea);
  return {
    title: (idea.charAt(0).toUpperCase() + idea.slice(1)).replace(/^(quero|queremos|preciso|precisamos)\s+/i, "").replace(/^./, (c) => c.toUpperCase()).slice(0, 60),
    description: `${company} busca influenciadores para divulgar: ${idea}`,
    deliverables: "- 1 publicação no feed ou Reels marcando a marca\n- 3 stories com link\n- Prazo: 15 dias após o depósito",
    niches: r.niches.length ? r.niches : [segment.toLowerCase()].filter((n) => NICHES.includes(n)),
    platforms: r.platforms.length ? r.platforms : ["INSTAGRAM"],
    source: "regras",
  };
}

// ------------------------------------------------------------
// 2b) FORMATAR DESCRIÇÃO: rascunho bagunçado → texto claro + resumo para o "Sobre"
// ------------------------------------------------------------
export type Formatted = { summary: string; text: string; source: "ia" | "regras" };

/** Plano B sem IA: arruma espaços, maiúsculas, pontuação e quebra em parágrafos curtos */
export function formatDescriptionRules(raw: string): Formatted {
  const clean = raw.replace(/\r/g, "").replace(/[ \t]+/g, " ").replace(/\n{3,}/g, "\n\n").trim();
  const lines = clean.split("\n").map((l) => l.trim()).filter(Boolean).map((l) => {
    const bullet = /^[-•*]\s*/.test(l);
    let t = l.replace(/^[-•*]\s*/, "");
    t = t.charAt(0).toUpperCase() + t.slice(1);
    if (!bullet && !/[.!?:]$/.test(t)) t += ".";
    return bullet ? `- ${t}` : t;
  });
  const text = lines.join("\n");
  const first = lines.find((l) => !l.startsWith("- ")) ?? lines[0] ?? "";
  const summary = (first.match(/^.*?[.!?](\s|$)/)?.[0] ?? first).trim().slice(0, 200);
  return { summary, text, source: "regras" };
}

export async function formatDescription(raw: string, kind: "campanha" | "servico", author: string): Promise<Formatted> {
  const ai = await groqJson<{ summary: string; text: string }>([
    {
      role: "system",
      content: `Você é redator de marketing de influência no Brasil. Reescreva o rascunho de ${kind === "campanha" ? "uma CAMPANHA de uma marca (o que ela quer divulgar e para quem)" : "um SERVIÇO de divulgação de um criador de conteúdo"}
em português do Brasil, claro, direto e profissional, SEM inventar fatos, preços, datas ou números que não estejam no rascunho.
Organize: 1 parágrafo curto de abertura; depois, se houver itens, linhas começando com "- ". Máximo 900 caracteres. Sem emojis em excesso (no máximo 2). Sem hashtags novas.
Não inclua telefone, e-mail, @ de redes ou links (a plataforma proíbe contato externo).
Responda SOMENTE JSON: { "summary": resumo de 1 frase com até 180 caracteres, "text": texto formatado }`,
    },
    { role: "user", content: `${kind === "campanha" ? "Marca" : "Criador"}: ${author}\nRascunho:\n${raw}` },
  ], { timeoutMs: 15000 });
  if (ai?.text && ai.summary) {
    return { summary: ai.summary.trim().slice(0, 200), text: ai.text.trim().slice(0, 1500), source: "ia" };
  }
  return formatDescriptionRules(raw);
}

// ------------------------------------------------------------
// 3) MODERAÇÃO DO CHAT: impedir negociação "por fora"
//    (o maior risco de qualquer marketplace — investidores perguntam!)
// ------------------------------------------------------------
// As regras fixas (telefone, e-mail, "me chama no zap"...) ficam em lib/moderation.ts.
// A IA pega o que escapa das regras: tentativas mais sutis ou ofensas.
export async function moderateMessage(text: string): Promise<{ flagged: boolean; reason?: string }> {
  if (!aiEnabled() || text.length < 25) return { flagged: false };
  const ai = await groqJson<{ flagged: boolean; reason?: string }>([
    {
      role: "system",
      content: `Você modera o chat de um marketplace que intermedeia pagamentos entre marcas e influenciadores.
Sinalize (flagged=true) somente se a mensagem tenta levar a negociação, o contato ou o pagamento para fora da plataforma,
ou contém ofensas/assédio. Responda JSON {"flagged": boolean, "reason": "motivo curto em português" }.`,
    },
    { role: "user", content: text },
  ], { fast: true, timeoutMs: 3000 });
  return ai?.flagged ? { flagged: true, reason: ai.reason || "conteúdo suspeito" } : { flagged: false };
}

// ------------------------------------------------------------
// 4) CONTRATO: escopo detalhado a partir do histórico do chat
// ------------------------------------------------------------
export async function summarizeScope(chat: string, deliverables: string): Promise<string | null> {
  return groq([
    {
      role: "system",
      content: `Você redige a cláusula de ESCOPO de um contrato de publicidade entre marca e influenciador no Brasil.
Com base nas entregas e no histórico da negociação, liste de forma objetiva e numerada (1., 2., 3.)
tudo o que foi combinado: formatos, quantidades, datas, menções, hashtags, aprovação prévia, direitos de uso de imagem.
Não invente valores. Não use markdown além da numeração. Máximo 12 itens.`,
    },
    { role: "user", content: `ENTREGAS COMBINADAS:\n${deliverables}\n\nHISTÓRICO DO CHAT:\n${chat.slice(-6000)}` },
  ], { maxTokens: 700 });
}

// ------------------------------------------------------------
// 5) VERIFICAÇÃO DE ENTREGA: compara o que foi entregue com o contrato
// ------------------------------------------------------------
export async function checkDelivery(deliverables: string, platform: string, url: string, notes: string) {
  let host = "";
  try { host = new URL(url).hostname.replace("www.", ""); } catch { /* url inválida */ }
  const hostOk = {
    INSTAGRAM: /instagram\.com/, TIKTOK: /tiktok\.com/, YOUTUBE: /youtube\.com|youtu\.be/, KWAI: /kwai/, X: /x\.com|twitter\.com/, TWITCH: /twitch\.tv/,
  }[platform]?.test(host);
  const base = hostOk
    ? `✔ Link é da plataforma combinada (${host}).`
    : `⚠ O link (${host || "inválido"}) não parece ser da plataforma combinada (${platform}).`;
  const ai = await groq([
    {
      role: "system",
      content: `Você é um auditor de campanhas de influência. Compare o que foi CONTRATADO com o que o influenciador
DECLAROU ter entregue. Responda em português, em no máximo 5 linhas curtas, começando cada linha com ✔ (cumprido),
⚠ (atenção) ou ✖ (faltando). Termine com uma recomendação de uma frase para a marca.`,
    },
    { role: "user", content: `CONTRATADO:\n${deliverables}\n\nLINK: ${url}\nDECLARAÇÃO DO INFLUENCER:\n${notes}` },
  ], { maxTokens: 400 });
  return ai ? `${base}\n${ai}` : `${base}\nConfira a publicação no link antes de aprovar. (Ative a IA para uma checagem automática do escopo.)`;
}

// ------------------------------------------------------------
// 6) EXPLICAÇÃO DO MATCH: por que essa marca combina com esse influencer
// ------------------------------------------------------------
export async function explainMatch(brandInfo: string, influencerInfo: string) {
  return groq([
    {
      role: "system",
      content: `Você é consultor de marketing de influência. Em até 3 frases, em português, explique por que
esse influenciador combina (ou não) com essa marca e sugira um formato de conteúdo. Seja direto e específico.`,
    },
    { role: "user", content: `MARCA:\n${brandInfo}\n\nINFLUENCIADOR:\n${influencerInfo}` },
  ], { maxTokens: 250, fast: true, timeoutMs: 8000 });
}
