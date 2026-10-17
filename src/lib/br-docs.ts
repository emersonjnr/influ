// Validação de CPF, CNPJ e chave Pix (o Asaas recusa documento inválido, então conferimos antes)
export const onlyDigits = (s: string) => s.replace(/\D/g, "");

export function validCPF(raw: string) {
  const c = onlyDigits(raw);
  if (c.length !== 11 || /^(\d)\1+$/.test(c)) return false;
  const dv = (n: number) => { let s = 0; for (let i = 0; i < n; i++) s += Number(c[i]) * (n + 1 - i); const r = (s * 10) % 11; return r === 10 ? 0 : r; };
  return dv(9) === Number(c[9]) && dv(10) === Number(c[10]);
}
export function validCNPJ(raw: string) {
  const c = onlyDigits(raw);
  if (c.length !== 14 || /^(\d)\1+$/.test(c)) return false;
  const calc = (n: number) => { const w = n === 12 ? [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2] : [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2];
    const s = w.reduce((a, x, i) => a + x * Number(c[i]), 0); const r = s % 11; return r < 2 ? 0 : 11 - r; };
  return calc(12) === Number(c[12]) && calc(13) === Number(c[13]);
}
export const validTaxId = (s: string) => validCPF(s) || validCNPJ(s);
export function formatTaxId(s: string) {
  const c = onlyDigits(s);
  return c.length === 11 ? c.replace(/(\d{3})(\d{3})(\d{3})(\d{2})/, "$1.$2.$3-$4")
    : c.length === 14 ? c.replace(/(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})/, "$1.$2.$3/$4-$5") : s;
}

export const PIX_TYPES = { CPF: "CPF", CNPJ: "CNPJ", EMAIL: "E-mail", PHONE: "Celular", EVP: "Chave aleatória" } as const;
export type PixType = keyof typeof PIX_TYPES;

/** Normaliza e valida uma chave Pix. Devolve a chave no formato que o Asaas espera, ou um erro. */
export function normalizePixKey(type: string, key: string): { key: string } | { error: string } {
  const k = key.trim();
  switch (type) {
    case "CPF": return validCPF(k) ? { key: onlyDigits(k) } : { error: "CPF inválido." };
    case "CNPJ": return validCNPJ(k) ? { key: onlyDigits(k) } : { error: "CNPJ inválido." };
    case "EMAIL": return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(k) ? { key: k.toLowerCase() } : { error: "E-mail inválido." };
    case "PHONE": { const d = onlyDigits(k).replace(/^55(?=\d{11}$)/, ""); return d.length === 11 ? { key: d } : { error: "Celular com DDD: 11 números." }; }
    case "EVP": return /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(k) ? { key: k.toLowerCase() } : { error: "Chave aleatória inválida." };
    default: return { error: "Escolha o tipo da chave Pix." };
  }
}
export function maskPixKey(type: string, key: string) {
  if (type === "CPF") return `***.${key.slice(3, 6)}.${key.slice(6, 9)}-**`;
  if (type === "PHONE") return `(${key.slice(0, 2)}) *****-${key.slice(-4)}`;
  if (type === "EMAIL") return key.replace(/^(.).*(@.*)$/, "$1***$2");
  return key.length > 10 ? `${key.slice(0, 4)}…${key.slice(-4)}` : key;
}
