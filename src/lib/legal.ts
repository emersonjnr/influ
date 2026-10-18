// Dados jurídicos da Influ num lugar só. Quando abrir a empresa, preencha as variáveis
// LEGAL_* no Vercel (ou troque os textos abaixo) e os Termos/Privacidade se atualizam sozinhos.
// IMPORTANTE: estes textos são um modelo bem feito para o MVP. Antes de cobrar de clientes reais,
// peça para um(a) advogado(a) revisar.

/** Mudou algo relevante nos Termos/Privacidade? Troque a data: todo mundo aceita de novo no próximo acesso. */
export const TERMS_VERSION = "2026-10-17.4"; // .2: pagamentos pelo Asaas · .3: menores com responsável, comissão mínima, moderação · .4: plano Pro, patrocinados, hype, conversas entre criadores, novas redes
export const TERMS_DATE = "17 de outubro de 2026";

export const LEGAL = {
  company: process.env.LEGAL_COMPANY_NAME || "RICO DE SEGUIDORES AGENCIAS DE PUBLICIDADE LTDA",
  cnpj: process.env.LEGAL_CNPJ || "66.720.677/0001-02",
  address: process.env.LEGAL_ADDRESS || "Rua Pais Leme, 215, Pinheiros, São Paulo/SP, CEP 05424-150",
  contact: process.env.LEGAL_CONTACT_EMAIL || "emerson.oliveira.junior.2001@gmail.com",
  dpo: process.env.LEGAL_DPO_NAME || "Emerson Oliveira Junior",
  forum: process.env.LEGAL_FORUM || "Santos/SP",
};
/** true enquanto algum dado da empresa não foi preenchido (o admin vê um aviso) */
export const legalIncomplete = () => Object.values(LEGAL).some((v) => v.startsWith("[A PREENCHER"));
