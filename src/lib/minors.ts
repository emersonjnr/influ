// ============================================================
// INFLUENCIADORES MENORES DE IDADE (13 a 17 anos)
//
// Pela lei (Código Civil, ECA e LGPD art. 14), quem tem menos de 18 anos precisa de um
// responsável legal para contratar e para o tratamento de dados. Na Influ:
//  1. No cadastro, o menor informa a data de nascimento e os dados de um responsável.
//  2. O responsável recebe um e-mail com um link e AUTORIZA a conta (nome + CPF + aceite).
//     Até lá o perfil não aparece nas buscas e o menor não negocia nem assina.
//  3. Em cada contrato, depois da marca e do menor, o RESPONSÁVEL TAMBÉM ASSINA (outro link).
//     Só então a parceria vai para o depósito.
//  4. O perfil mostra o selo "Menor de idade · autorizado pelo responsável" para as marcas saberem.
// Menos de 13 anos: não pode ter conta (é a idade mínima das próprias redes sociais).
// ============================================================
import "server-only";
import { createHash, randomBytes } from "crypto";
import { and, eq, gt, isNull } from "drizzle-orm";
import { db, users, deals } from "@/db";
import { appUrl, emailLayout, esc, sendEmail } from "./email";
import { notify } from "./notify";
import { DealError } from "./deals";
import { onlyDigits, validCPF } from "./br-docs";
import { brl } from "./constants";

export const MIN_AGE = 13;
export const ADULT_AGE = 18;
const hash = (t: string) => createHash("sha256").update(t).digest("hex");
const TOKEN_DAYS = 14;

/** Idade completa hoje (fuso de Brasília) a partir de "AAAA-MM-DD" */
export function ageFrom(birth: string | null | undefined) {
  if (!birth || !/^\d{4}-\d{2}-\d{2}$/.test(birth)) return null;
  const today = new Date().toLocaleDateString("sv-SE", { timeZone: "America/Sao_Paulo" });
  const [y, m, d] = birth.split("-").map(Number), [ty, tm, td] = today.split("-").map(Number);
  return ty - y - (tm < m || (tm === m && td < d) ? 1 : 0);
}
export const isMinor = (u: { birthDate: string | null }) => { const a = ageFrom(u.birthDate); return a !== null && a < ADULT_AGE; };
/** Menor sem autorização do responsável ainda: não negocia, não assina, não aparece */
export const awaitingGuardian = (u: { birthDate: string | null; guardianConsentAt: Date | null }) => isMinor(u) && !u.guardianConsentAt;
export function assertCanDeal(u: { birthDate: string | null; guardianConsentAt: Date | null }) {
  if (awaitingGuardian(u)) throw new DealError("Sua conta está esperando a autorização do seu responsável. Assim que ele confirmar pelo e-mail, você pode negociar.");
}

export type GuardianInput = { name: string; email: string; taxId: string; relation: string };
/** Valida os dados do responsável informados no cadastro */
export function checkGuardian(g: GuardianInput, minorEmail: string) {
  if (g.name.trim().split(/\s+/).length < 2) throw new DealError("Informe o nome completo do responsável.");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(g.email)) throw new DealError("Informe um e-mail válido do responsável.");
  if (g.email.trim().toLowerCase() === minorEmail.trim().toLowerCase()) throw new DealError("O e-mail do responsável precisa ser diferente do seu.");
  if (!validCPF(g.taxId)) throw new DealError("CPF do responsável inválido.");
  if (!["Mãe", "Pai", "Tutor(a) legal"].includes(g.relation)) throw new DealError("Escolha o parentesco do responsável.");
  return { guardianName: g.name.trim(), guardianEmail: g.email.trim().toLowerCase(), guardianTaxId: onlyDigits(g.taxId), guardianRelation: g.relation };
}

// ---------------- autorização da conta ----------------
export async function sendGuardianConsent(userId: string) {
  const u = await db.query.users.findFirst({ where: eq(users.id, userId) });
  if (!u?.guardianEmail || u.guardianConsentAt) return;
  const token = randomBytes(24).toString("base64url");
  await db.update(users).set({ guardianToken: hash(token), guardianTokenExpiresAt: new Date(Date.now() + TOKEN_DAYS * 86400_000) }).where(eq(users.id, u.id));
  const url = `${appUrl()}/responsavel/${token}`;
  sendEmail({
    to: u.guardianEmail, kind: "RESPONSAVEL", userId: u.id,
    subject: `${u.name.split(" ")[0]} quer usar a Influ e precisa da sua autorização`,
    html: emailLayout({
      title: "Autorização do responsável",
      paragraphs: [
        `Olá, ${esc(u.guardianName ?? "")}. <b>${esc(u.name)}</b> (${ageFrom(u.birthDate)} anos) criou uma conta de criador(a) de conteúdo na <b>Influ</b>, uma plataforma que conecta criadores e marcas com contrato e pagamento protegido.`,
        "Como é menor de idade, a conta só funciona com a sua autorização. Você também vai assinar junto cada contrato de publicidade, e pode acompanhar tudo.",
        "Se você não conhece essa conta, é só ignorar este e-mail: ela continua bloqueada.",
      ],
      cta: { label: "Ver e autorizar", url },
      note: `O link vale por ${TOKEN_DAYS} dias.`,
    }),
  });
}

export async function findConsentRequest(token: string) {
  return db.query.users.findFirst({
    where: and(eq(users.guardianToken, hash(token)), gt(users.guardianTokenExpiresAt, new Date()), isNull(users.guardianConsentAt)),
    with: { influencer: true },
  });
}

export async function confirmConsent(token: string, typedName: string, typedCpf: string, meta: string) {
  const u = await findConsentRequest(token);
  if (!u) throw new DealError("Link inválido ou vencido. Peça para enviar de novo.");
  if (onlyDigits(typedCpf) !== u.guardianTaxId) throw new DealError("O CPF não confere com o informado no cadastro.");
  const norm = (s: string) => s.normalize("NFD").replace(/[̀-ͯ]/g, "").trim().toLowerCase().replace(/\s+/g, " ");
  if (norm(typedName) !== norm(u.guardianName ?? "")) throw new DealError("O nome não confere com o informado no cadastro.");
  await db.update(users).set({ guardianConsentAt: new Date(), guardianConsentMeta: meta.slice(0, 300), guardianToken: null, guardianTokenExpiresAt: null }).where(eq(users.id, u.id));
  await notify({ userId: u.id, kind: "CONTA", link: "/painel", title: "Seu responsável autorizou sua conta ✅", body: "Agora seu perfil aparece para as marcas e você já pode negociar." });
  return u;
}

// ---------------- assinatura do responsável em cada contrato ----------------
export async function requestGuardianSignature(dealId: string) {
  const d = await db.query.deals.findFirst({ where: eq(deals.id, dealId), with: { influencer: true, brand: { with: { brand: true } } } });
  if (!d?.influencer.guardianEmail || d.guardianSignedAt) return;
  const token = randomBytes(24).toString("base64url");
  await db.update(deals).set({ guardianSignToken: hash(token) }).where(eq(deals.id, d.id));
  sendEmail({
    to: d.influencer.guardianEmail, kind: "RESPONSAVEL", userId: d.influencerId,
    subject: `Assine o contrato de ${d.influencer.name.split(" ")[0]} com ${d.brand.brand?.companyName ?? d.brand.name}`,
    html: emailLayout({
      title: "Contrato para você assinar",
      paragraphs: [
        `<b>${esc(d.influencer.name)}</b> e <b>${esc(d.brand.brand?.companyName ?? d.brand.name)}</b> fecharam a parceria <b>"${esc(d.title)}"</b> (${brl(d.amount)}${d.paymentType !== "DINHEIRO" ? " + permuta" : ""}).`,
        "Como responsável legal, você precisa ler e assinar o contrato. Sem a sua assinatura, a parceria não começa.",
      ],
      cta: { label: "Ler e assinar o contrato", url: `${appUrl()}/responsavel/contrato/${token}` },
    }),
  });
}

export async function findGuardianDeal(token: string) {
  return db.query.deals.findFirst({
    where: and(eq(deals.guardianSignToken, hash(token)), isNull(deals.guardianSignedAt)),
    with: { influencer: true, brand: { with: { brand: true } } },
  });
}
