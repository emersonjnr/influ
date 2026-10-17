// Volta do login da rede: confere o "state", troca o código por tokens e lê os números.
import { NextResponse } from "next/server";
import { cookies } from "next/headers";
import { getCurrentUser } from "@/lib/auth";
import { connect, PROVIDERS, type Provider } from "@/lib/social-connect";
import { safeEqual } from "@/lib/security";

export const dynamic = "force-dynamic";

export async function GET(req: Request, { params }: { params: Promise<{ provider: string }> }) {
  const p = (await params).provider.toUpperCase() as Provider;
  const u = new URL(req.url);
  const back = (q: string) => { const r = NextResponse.redirect(new URL(`/perfil/redes?${q}`, req.url)); r.cookies.delete({ name: "influ_oauth", path: "/api/social" }); return r; };
  const me = await getCurrentUser();
  if (!me?.influencer) return NextResponse.redirect(new URL("/login", req.url));
  if (u.searchParams.get("error")) return back("erro=cancelado");
  const [cp, cu, cs] = ((await cookies()).get("influ_oauth")?.value ?? "").split(".");
  if (!PROVIDERS.includes(p) || cp !== p || cu !== me.id || !safeEqual(cs, u.searchParams.get("state"))) return back("erro=sessao");
  const code = u.searchParams.get("code");
  if (!code) return back("erro=cancelado");
  try {
    const s = await connect(me.id, p, code);
    return back(`ok=${p}&seguidores=${s.followers}`);
  } catch (e) {
    return back(`erro=${encodeURIComponent((e as Error).message.slice(0, 160))}`);
  }
}
