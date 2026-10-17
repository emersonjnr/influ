// ============================================================
// Middleware: roda ANTES de cada página.
// Aqui ele só faz uma coisa: contas de AGÊNCIA não entram nas telas
// que são de influenciador/marca (anunciar, meu perfil, destaque...).
// A agência acompanha o time pelo painel /agencia.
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

export async function middleware(req: NextRequest) {
  const path = req.nextUrl.pathname;
  const blocked = AGENCY_BLOCKED.some((p) => path === p || path.startsWith(p + "/")) || AGENCY_BLOCKED_EXACT.includes(path);
  if (!blocked) return NextResponse.next();
  if ((await roleFromCookie(req)) === "AGENCY") return NextResponse.redirect(new URL("/agencia", req.url));
  return NextResponse.next();
}

export const config = {
  // só nas telas que importam (não em imagens, API, arquivos estáticos)
  matcher: ["/painel/:path*", "/perfil/:path*", "/destaque/:path*", "/anunciar/:path*", "/favoritos/:path*", "/admin/:path*", "/parcerias", "/parcerias/nova"],
};
