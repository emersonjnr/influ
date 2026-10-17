// Dados jurídicos da Influ num lugar só. Quando abrir a empresa, preencha as variáveis
// LEGAL_* no Vercel (ou troque os textos abaixo) e os Termos/Privacidade se atualizam sozinhos.
// IMPORTANTE: estes textos são um modelo bem feito para o MVP. Antes de cobrar de clientes reais,
// peça para um(a) advogado(a) revisar.

/** Mudou algo relevante nos Termos/Privacidade? Troque a data: todo mundo aceita de novo no próximo acesso. */
export const TERMS_VERSION = "2026-10-17";
export const TERMS_DATE = "17 de outubro de 2026";

export const LEGAL = {
  company: process.env.LEGAL_COMPANY_NAME || "[A PREENCHER: razão social]",
  cnpj: process.env.LEGAL_CNPJ || "[A PREENCHER: CNPJ]",
  address: process.env.LEGAL_ADDRESS || "[A PREENCHER: endereço]",
  contact: process.env.LEGAL_CONTACT_EMAIL || "emerson.oliveira.junior.2001@gmail.com",
  dpo: process.env.LEGAL_DPO_NAME || "Emerson Oliveira Junior",
  forum: process.env.LEGAL_FORUM || "Santos/SP",
};
/** true enquanto algum dado da empresa não foi preenchido (o admin vê um aviso) */
export const legalIncomplete = () => Object.values(LEGAL).some((v) => v.startsWith("[A PREENCHER"));
