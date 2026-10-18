// Filtro usado em toda lista pública (busca, vitrine, feed): só contas ativas.
// Some das listas: conta suspensa (dentro do prazo), banida, excluída
// ou de menor de idade que ainda não tem a autorização do responsável.
import { sql } from "drizzle-orm";
import { users, campaigns } from "@/db";

export const visibleUser = () =>
  sql`(${users.deletedAt} is null and (${users.status} = 'ATIVO' or (${users.status} = 'SUSPENSO' and ${users.suspendedUntil} < now()))
    and (${users.birthDate} is null or ${users.guardianConsentAt} is not null or ${users.birthDate}::date <= (now() at time zone 'America/Sao_Paulo')::date - interval '18 years'))`;
/** mesma regra, para subconsultas a partir de uma coluna com o id do usuário */
export const visibleUserId = (col: unknown) =>
  sql`exists (select 1 from users vu where vu.id = ${col} and vu.deleted_at is null and (vu.status = 'ATIVO' or (vu.status = 'SUSPENSO' and vu.suspended_until < now()))
    and (vu.birth_date is null or vu.guardian_consent_at is not null or vu.birth_date::date <= (now() at time zone 'America/Sao_Paulo')::date - interval '18 years'))`;

/** Campanha publicada (não agendada para o futuro) e aberta */
export const liveCampaign = () => sql`(${campaigns.open} and (${campaigns.publishAt} is null or ${campaigns.publishAt} <= now()))`;
/** Em JS: a campanha já está no ar? */
export const isLive = (c: { open: boolean; publishAt: Date | null }) => c.open && (!c.publishAt || c.publishAt <= new Date());
