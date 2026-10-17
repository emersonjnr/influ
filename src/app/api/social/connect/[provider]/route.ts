// "Conectar Instagram/TikTok/YouTube": guarda um código anti-falsificação (state) num cookie
// e manda a pessoa para o login oficial da rede.
import { NextResponse } from "next/server";
import { randomBytes } from "crypto";
import { getCurrentUser } from "@/lib/auth";
import { authorizeUrl, providerEnabled, PROVIDERS, type Provider } from "@/lib/social-connect";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const p = (await params).provider.toUpperCase() as Provider;
  const me = await getCurrentUser();
  if (!me) return NextResponse.redirect(new URL("/login", req.url));
  if (!me.influencer || !PROVIDERS.includes(p) || !providerEnabled(p)) return NextResponse.redirect(new URL("/perfil/redes?erro=indisponivel", req.url));
  const state = randomBytes(18).toString("base64url");
  const res = NextResponse.redirect(authorizeUrl(p, state));
  res.cookies.set("influ_oauth", `${p}.${me.id}.${state}`, { httpOnly: true, sameSite: "lax", path: "/api/social", maxAge: 600, secure: new URL(req.url).protocol === "https:" });
  return res;
}
