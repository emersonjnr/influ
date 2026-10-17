// ILUSTRAÇÕES DA DEMONSTRAÇÃO
// Os perfis da demo são fictícios, então não usamos fotos de pessoas reais (seria colocar o rosto
// de alguém num perfil inventado). Em vez disso, geramos ilustrações na hora, sempre iguais para o mesmo perfil:
//  - avatar: personagem ilustrado (DiceBear "Avataaars", licença livre)
//  - logo: monograma da marca na cor do segmento
//  - capa: arte colorida com o tema do nicho
// Quem se cadastra de verdade continua usando a própria foto.
import { createAvatar } from "@dicebear/core";
import { avataaars } from "@dicebear/collection";

const FEMALE_HAIR = ["bob", "bun", "curly", "curvy", "frida", "fro", "froBand", "longButNotTooLong", "miaWallace", "straight01", "straight02", "straightAndStrand", "bigHair", "dreads"] as const;
const MALE_HAIR = ["dreads01", "frizzle", "shaggy", "shortCurly", "shortFlat", "shortRound", "shortWaved", "sides", "theCaesar", "theCaesarAndSidePart"] as const;
const BG = ["b6e3f4", "c0aede", "d1d4f9", "ffd5dc", "ffdfbf", "c7f2e3", "fde68a"];

export function avatarSvg(seed: string, gender: "F" | "M") {
  return createAvatar(avataaars, {
    seed, size: 256, backgroundColor: BG, backgroundType: ["solid"],
    top: [...(gender === "F" ? FEMALE_HAIR : MALE_HAIR)],
    mouth: ["smile", "default", "twinkle"], eyes: ["default", "happy", "wink", "squint"],
    eyebrows: ["default", "defaultNatural", "raisedExcited", "raisedExcitedNatural"],
    facialHairProbability: gender === "F" ? 0 : 35, facialHair: ["beardLight", "beardMedium", "moustacheFancy"],
    accessoriesProbability: 18, accessories: ["prescription01", "prescription02", "round", "wayfarers", "sunglasses"],
    hairColor: ["2c1b18", "4a312c", "724133", "a55728", "b58143", "d6b370", "c93305"],
    skinColor: ["614335", "ae5d29", "d08b5b", "edb98a", "ffdbb4"],
    clothing: ["blazerAndShirt", "collarAndSweater", "graphicShirt", "hoodie", "overall", "shirtCrewNeck", "shirtScoopNeck", "shirtVNeck"],
  }).toString();
}

// cor e símbolo de cada nicho/segmento (usado no logo e na capa)
const THEME: Record<string, { c: [string, string]; e: string }> = {
  moda: { c: ["#f2295b", "#7c3aed"], e: "👗" }, beleza: { c: ["#ff7ab6", "#f26a13"], e: "💄" }, fitness: { c: ["#00a86b", "#00a3ad"], e: "💪" },
  gastronomia: { c: ["#f26a13", "#ffb800"], e: "🍞" }, games: { c: ["#7c3aed", "#2563eb"], e: "🎮" }, tecnologia: { c: ["#2563eb", "#00a3ad"], e: "💻" },
  viagem: { c: ["#00a3ad", "#22c55e"], e: "✈️" }, maternidade: { c: ["#f472b6", "#c084fc"], e: "👶" }, humor: { c: ["#ffb800", "#f2295b"], e: "😂" },
  "finanças": { c: ["#0f766e", "#16a34a"], e: "💰" }, pets: { c: ["#f59e0b", "#ea580c"], e: "🐶" }, esportes: { c: ["#16a34a", "#2563eb"], e: "⚽" },
  "música": { c: ["#db2777", "#7c3aed"], e: "🎵" }, "educação": { c: ["#2563eb", "#7c3aed"], e: "📚" }, "saúde": { c: ["#0d9488", "#22c55e"], e: "🩺" },
  "casa e decoração": { c: ["#b45309", "#f59e0b"], e: "🏡" }, automotivo: { c: ["#334155", "#dc2626"], e: "🚗" }, lifestyle: { c: ["#00a3ad", "#f2295b"], e: "✨" },
};
const theme = (s: string) => THEME[s?.toLowerCase()] ?? THEME.lifestyle;

/** gerador pseudoaleatório a partir de um texto: mesma semente = mesmo desenho */
function rng(seed: string) {
  let h = 2166136261;
  for (const ch of seed) h = Math.imul(h ^ ch.charCodeAt(0), 16777619);
  return () => { h = Math.imul(h ^ (h >>> 15), 2246822507); h = Math.imul(h ^ (h >>> 13), 3266489909); return ((h ^= h >>> 16) >>> 0) / 4294967296; };
}
const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

export function initials(name: string) {
  const words = name.replace(/[^\p{L}\p{N} ]/gu, " ").split(/\s+/).filter((w) => w.length > 2 || /^\p{Lu}/u.test(w));
  const pick = words.filter((w) => !/^(do|da|de|dos|das|e)$/i.test(w));
  return ((pick[0]?.[0] ?? "I") + (pick[1]?.[0] ?? "")).toUpperCase();
}

/** Logo da marca: quadrado arredondado com gradiente do segmento, iniciais e um detalhe geométrico */
export function logoSvg(seed: string, name: string, segment: string) {
  const r = rng(seed); const t = theme(segment);
  const [a, b] = r() > 0.5 ? t.c : [t.c[1], t.c[0]];
  const shape = Math.floor(r() * 3);
  const deco = shape === 0 ? `<circle cx="${190 + r() * 30}" cy="${40 + r() * 30}" r="${38 + r() * 20}" fill="#fff" opacity=".18"/>`
    : shape === 1 ? `<rect x="150" y="-30" width="140" height="140" rx="36" transform="rotate(${20 + r() * 30} 220 40)" fill="#fff" opacity=".16"/>`
    : `<path d="M0 ${190 + r() * 20} Q128 ${140 + r() * 30} 256 ${180 + r() * 20} V256 H0Z" fill="#fff" opacity=".16"/>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 256 256" width="256" height="256">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${a}"/><stop offset="1" stop-color="${b}"/></linearGradient></defs>
<rect width="256" height="256" fill="url(#g)"/>${deco}
<text x="128" y="128" dy=".36em" text-anchor="middle" font-family="'Plus Jakarta Sans',Arial,sans-serif" font-weight="800" font-size="${initials(name).length > 1 ? 96 : 120}" fill="#fff" letter-spacing="-4">${esc(initials(name))}</text>
<text x="128" y="226" text-anchor="middle" font-size="34">${t.e}</text></svg>`;
}

/** Capa: gradiente do nicho, formas soltas, pontinhos e o símbolo do nicho grande ao lado */
export function coverSvg(seed: string, segment: string) {
  const r = rng(seed); const t = theme(segment);
  const blobs = Array.from({ length: 5 }, () => {
    const x = r() * 1200, y = r() * 400, s = 60 + r() * 180;
    return r() > 0.5 ? `<circle cx="${x}" cy="${y}" r="${s}" fill="#fff" opacity="${0.06 + r() * 0.12}"/>`
      : `<rect x="${x}" y="${y}" width="${s * 1.4}" height="${s * 1.4}" rx="${s / 3}" transform="rotate(${r() * 90} ${x} ${y})" fill="#fff" opacity="${0.05 + r() * 0.1}"/>`;
  }).join("");
  const icons = Array.from({ length: 3 }, (_, i) =>
    `<text x="${760 + i * 150 + r() * 40}" y="${130 + (i % 2) * 150 + r() * 40}" font-size="${70 + r() * 50}" opacity="${i === 1 ? 0.95 : 0.55}" transform="rotate(${-15 + r() * 30} ${800 + i * 150} 200)">${t.e}</text>`).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 1200 400" width="1200" height="400" preserveAspectRatio="xMidYMid slice">
<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="${t.c[0]}"/><stop offset="1" stop-color="${t.c[1]}"/></linearGradient>
<pattern id="d" width="26" height="26" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="2" fill="#fff" opacity=".22"/></pattern></defs>
<rect width="1200" height="400" fill="url(#g)"/><rect width="1200" height="400" fill="url(#d)"/>${blobs}${icons}</svg>`;
}

/** "Maria Souza" → F. Nomes brasileiros: terminação em "a" + exceções comuns */
const F_EXTRA = new Set(["raquel", "isabel", "beatriz", "ingrid", "lis", "thais", "yasmin", "carmen", "ester", "rute", "alice", "kelly", "nicole", "agnes", "mirian", "miriam", "raissa", "evelyn", "kauane", "jaqueline", "sabrina", "manu", "nathaly", "suellen", "ellen", "karen", "sueli", "lari", "dani", "gabi", "bel", "malu", "isis", "inês", "ines", "mel", "lu", "rafa"]);
const M_EXTRA = new Set(["luca", "joshua", "nicolas", "jonas", "lucas", "elias", "matias", "tomas", "luka", "bira", "zeca", "juca", "costa"]);
export function guessGender(name: string): "F" | "M" {
  const first = name.trim().split(/\s+/)[0].toLowerCase();
  if (first === "luiz") return "M";
  if (M_EXTRA.has(first)) return "M";
  if (F_EXTRA.has(first)) return "F";
  return /a$/.test(first) ? "F" : "M";
}
