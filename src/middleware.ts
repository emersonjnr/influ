// ============================================================
// Middleware: roda ANTES de cada página.
// 1) contas de AGÊNCIA não entram nas telas que são de influenciador/marca
//    (anunciar, meu perfil, destaque...); a agência acompanha o time pelo painel /agencia.
// 2) guarda a origem do visitante (?origem=panfleto) para medir de onde vêm os cadastros.
// ============================================================
import { NextResponse, type NextRequest } from "next/server";
import { jwtVerify } from "jose";

const AGENCY_BLOCKED = ["/painel", "/perfil", "/destaque", "/anunciar", "/favoritos", "/admin"];
const AGENCY_BLOCKED_EXACT = ["/parcerias", "/parcerias/nova"];

async function roleFromCookie(req: NextRequest) {
  const token = req.cookies.get("influ_session")?.value;
  const s = process.env.AUTH_SECRET || (process.env.NODE_ENV === "production" ? "" : "dev-secret-change-me");
  if (!token || !s) return null;
  try {
    const { payload } = await jwtVerify(token, new TextEncoder().encode(s));
    return payload.role as string;
  } catch {
    return null;
  }
}

/** De onde a pessoa veio (?origem=panfleto ou ?utm_source=instagram): guardado 30 dias e gravado no cadastro. */
function withOrigin(req: NextRequest, res: NextResponse) {
  const raw = req.nextUrl.searchParams.get("origem") ?? req.nextUrl.searchParams.get("utm_source");
  const origin = raw?.toLowerCase().replace(/[^a-z0-9_-]/g, "").slice(0, 40);
  if (origin) res.cookies.set("influ_origem", origin, { maxAge: 30 * 86400, path: "/", sameSite: "lax", httpOnly: true });
  return res;
}

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const blocked = AGENCY_BLOCKED.some((p) => path === p || path.startsWith(p + "/")) || AGENCY_BLOCKED_EXACT.includes(path);
  if (blocked && (await roleFromCookie(req)) === "AGENCY") return NextResponse.redirect(new URL("/agencia", req.url));
  return withOrigin(req, NextResponse.next());
}

export const config = {
  // só nas telas que importam (não em imagens, API, arquivos estáticos)
  matcher: ["/", "/cadastro", "/login", "/como-funciona", "/painel/:path*", "/perfil/:path*", "/destaque/:path*", "/anunciar/:path*", "/favoritos/:path*", "/admin/:path*", "/parcerias", "/parcerias/nova"],
};
