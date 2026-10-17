// Situação da conta (sem dependências: usado no login e em toda página)
import { dateBR } from "./constants";

/** Conta bloqueada? (banida, suspensa dentro do prazo ou excluída) */
export function isBlocked(u: { status: string; suspendedUntil: Date | null; deletedAt?: Date | null }) {
  if (u.deletedAt) return true;
  if (u.status === "BANIDO") return true;
  return u.status === "SUSPENSO" && !!u.suspendedUntil && u.suspendedUntil > new Date();
}

/** Mensagem para quem tenta entrar com conta bloqueada */
export function blockedMessage(u: { status: string; suspendedUntil: Date | null; statusReason: string | null }) {
  if (u.status === "BANIDO") return `Esta conta foi encerrada pela equipe da Influ${u.statusReason ? `: ${u.statusReason}` : ""}. Fale com a gente se achar que foi um engano.`;
  return `Esta conta está suspensa até ${u.suspendedUntil ? dateBR(u.suspendedUntil, true) : "nova revisão"}${u.statusReason ? `. Motivo: ${u.statusReason}` : ""}.`;
}
