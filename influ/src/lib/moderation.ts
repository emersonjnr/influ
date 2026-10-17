// ============================================================
// ANTI-DESVIO: impede que contatos externos circulem na Influ.
//
// Não existe bloqueio 100% (a pessoa pode combinar por fora de outro jeito),
// mas dá para tornar isso trabalhoso e arriscado:
//   1. Telefones, e-mails e links de WhatsApp/Telegram são OCULTADOS antes
//      da mensagem chegar ao outro lado — inclusive escritos de forma
//      disfarçada ("quatro sete nove nove...", "fulano arroba gmail").
//   2. Frases como "me chama no zap" também são ocultadas.
//   3. Cada ocultação gera uma advertência; na 3ª o chat fica bloqueado 24h
//      e a moderação vê o texto original.
//   4. Fora da plataforma não há contrato nem pagamento protegido — o
//      aviso deixa isso claro para os dois lados.
//
// Este arquivo não depende do servidor: pode ser usado também no navegador
// para avisar ANTES de enviar.
// ============================================================

export const MASK = "[contato oculto pela Influ]";

const NUMBER_WORDS: Record<string, string> = {
  zero: "0", um: "1", uma: "1", dois: "2", duas: "2", "três": "3", tres: "3", quatro: "4", cinco: "5",
  seis: "6", meia: "6", sete: "7", oito: "8", nove: "9",
};

type Rule = { re: RegExp; reason: string };

// contatos "duros": sempre ocultados
const HARD: Rule[] = [
  { re: /\b(?:https?:\/\/)?(?:wa\.me|api\.whatsapp\.com|chat\.whatsapp\.com|t\.me|telegram\.me|m\.me)\/\S*/gi, reason: "link de WhatsApp/Telegram" },
  { re: /[\w.+-]+@[\w-]+\.[\w.]+/g, reason: "e-mail" },
  { re: /\b[\w.+-]+\s*(?:\(|\[)?\s*(?:arroba|at)\s*(?:\)|\])?\s*(?:gmail|hotmail|outlook|yahoo|icloud|live|bol|uol)\b(?:\s*(?:ponto|\.|dot)\s*com(?:\s*(?:ponto|\.)\s*br)?)?/gi, reason: "e-mail disfarçado" },
];

// frases de "vamos sair daqui": também ocultadas
const SOFT: Rule[] = [
  { re: /\b(?:me\s+)?(?:chama|chame|manda\s+(?:msg|mensagem)|fala|vamos|bora|passa|passo|te\s+chamo|me\s+add|me\s+adiciona)\b[^.!?\n]{0,30}?\b(?:no|na|pelo|pela|pro|pra|para\s+o|para\s+a)\s+(?:whats(?:app)?|zap(?:zap)?|wpp|telegram|telegrama|direct|dm|inbox|pv|privado|insta(?:gram)?\s+direct)\b/gi, reason: "pedido de contato fora da plataforma" },
  { re: /\b(?:meu|o\s+meu)\s+(?:whats(?:app)?|zap|wpp|telefone|celular|n[uú]mero|contato|telegram)\b/gi, reason: "pedido de contato fora da plataforma" },
  { re: /\b(?:pag(?:o|ar|amento)|acert(?:o|ar|amos)|fech(?:o|ar|amos)|resolv(?:e|er|emos))\s+(?:por\s+fora|fora\s+(?:da|do)\s+(?:app|plataforma|influ|site))\b/gi, reason: "negociação por fora" },
  { re: /\bpor\s+fora\b/gi, reason: "negociação por fora" },
];

// só sinaliza (não oculta): pode ser uma dúvida legítima
const WARN: Rule[] = [
  { re: /\b(?:chave\s+)?pix\b|\btransfer[eê]ncia\b|\bdep[oó]sito\s+direto\b/i, reason: "menção a pagamento direto" },
  { re: /\bwhats(?:app)?\b|\bzap\b|\bwpp\b|\btelegram\b/i, reason: "menção a aplicativo de mensagens" },
];

/** Telefones: 8+ dígitos com separadores, incluindo números por extenso misturados */
function maskPhones(text: string, hits: Set<string>) {
  // 1) números por extenso viram dígitos para a análise (mantendo posições)
  const tokens = text.split(/(\s+|[,;])/);
  let run: number[] = [];
  const flush = () => {
    const digits = run.map((i) => tokens[i].replace(/\D/g, "") || NUMBER_WORDS[tokens[i].toLowerCase()] || "").join("");
    if (run.length >= 3 && digits.length >= 8) {
      for (const i of run) tokens[i] = "";
      tokens[run[0]] = MASK;
      hits.add("telefone escrito de forma disfarçada");
    }
    run = [];
  };
  tokens.forEach((t, i) => {
    if (/^\s+$|^[,;]$/.test(t) || t === "") return;
    const w = t.toLowerCase().replace(/[.()-]/g, "");
    if (NUMBER_WORDS[w] || /^\d{1,5}$/.test(w)) run.push(i);
    else flush();
  });
  flush();
  let out = tokens.join("").replace(new RegExp(`(${escape(MASK)})(\\s*${escape(MASK)})+`, "g"), MASK);

  // 2) sequências de dígitos com separadores (47 99999-1234, (47) 9.9999.1234, +55...)
  out = out.replace(/(R\$\s*)?\+?\(?\d[\d\s().\-]{6,}\d/g, (m, money) => {
    if (money) return m; // valores em reais
    if (/^\d{1,3}(\.\d{3})+(,\d{2})?$/.test(m.trim())) return m; // 1.500.000
    const digits = m.replace(/\D/g, "");
    if (digits.length >= 8 && digits.length <= 14) {
      hits.add("número de telefone");
      return MASK;
    }
    return m;
  });
  return out;
}

function escape(s: string) {
  return s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

export type ScrubResult = { text: string; masked: boolean; reasons: string[]; warnings: string[] };

/** Oculta contatos externos. `masked=true` significa que algo foi removido. */
export function scrubContact(input: string): ScrubResult {
  const hits = new Set<string>();
  let text = input;
  for (const { re, reason } of HARD) text = text.replace(re, () => { hits.add(reason); return MASK; });
  text = maskPhones(text, hits);
  for (const { re, reason } of SOFT) text = text.replace(re, () => { hits.add(reason); return MASK; });
  if (hits.size) text = text.replace(/[ \t]{2,}/g, " ").trim();
  const warnings = new Set<string>();
  for (const { re, reason } of WARN) if (re.test(text)) warnings.add(reason);
  return { text, masked: hits.size > 0, reasons: [...hits], warnings: [...warnings] };
}

/** Versão curta para campos de perfil, campanhas, contratos etc. */
export function cleanText(input: string) {
  return scrubContact(input).text;
}
