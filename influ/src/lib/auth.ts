// Login simples e seguro: senha com bcrypt + sessão em cookie assinado (JWT).
import "server-only";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import { SignJWT, jwtVerify } from "jose";
import { eq } from "drizzle-orm";
import { db, users } from "@/db";

export const SESSION_COOKIE = "influ_session";
/** Segredo que assina o login. Em produção é obrigatório e precisa ser longo. */
const secret = () => {
  const s = process.env.AUTH_SECRET;
  if (process.env.NODE_ENV === "production" && (!s || s.length < 32 || s.startsWith("troque"))) {
    throw new Error("AUTH_SECRET ausente ou fraco. Defina um texto aleatório com 32+ caracteres nas variáveis de ambiente.");
  }
  return new TextEncoder().encode(s || "dev-secret-change-me");
};

/** Cookie "Secure" (só via HTTPS): automático quando o site está em HTTPS (Vercel), ou forçado por COOKIE_SECURE=1 */
async function secureCookie() {
  if (process.env.COOKIE_SECURE === "1") return true;
  if (process.env.COOKIE_SECURE === "0") return false;
  return (await headers()).get("x-forwarded-proto") === "https";
}

export type SessionPayload = { userId: string; role: "INFLUENCER" | "BRAND" | "ADMIN" | "AGENCY" };

export async function createSession(payload: SessionPayload) {
  const token = await new SignJWT(payload)
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("7d")
    .sign(secret());
  (await cookies()).set(SESSION_COOKIE, token, {
    httpOnly: true, sameSite: "lax", path: "/", maxAge: 60 * 60 * 24 * 7,
    secure: await secureCookie(),
  });
}

export async function destroySession() {
  (await cookies()).delete(SESSION_COOKIE);
}

export async function getSession(): Promise<SessionPayload | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const { payload } = await jwtVerify(token, secret());
    return payload as unknown as SessionPayload;
  } catch {
    return null;
  }
}

/** Usuário logado com perfil completo, ou null */
export async function getCurrentUser() {
  const s = await getSession();
  if (!s) return null;
  const user = await db.query.users.findFirst({
    where: eq(users.id, s.userId),
    with: { influencer: true, brand: true, agency: true },
  });
  // conta excluída a pedido: a sessão antiga não vale mais
  return user && !user.deletedAt ? user : null;
}
export type CurrentUser = NonNullable<Awaited<ReturnType<typeof getCurrentUser>>>;

/** Use nas páginas protegidas: redireciona para o login se não houver sessão */
export async function requireUser(role?: SessionPayload["role"]) {
  const user = await getCurrentUser();
  if (!user) redirect("/login");
  if (role && user.role !== role && user.role !== "ADMIN") redirect(user.role === "AGENCY" ? "/agencia" : "/painel");
  return user;
}

/** Nível do usuário (influencer ou marca) */
export function userTier(u: CurrentUser) {
  return u.influencer?.tier ?? u.brand?.tier ?? "DIAMANTE";
}
