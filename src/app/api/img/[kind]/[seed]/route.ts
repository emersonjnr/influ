// Imagens ilustrativas da demo, geradas na hora (SVG) e guardadas em cache para sempre.
//   /api/img/avatar/<id>?g=F            personagem ilustrado
//   /api/img/logo/<id>?n=Nome&s=moda    logo da marca
//   /api/img/cover/<id>?s=moda          capa com o tema do nicho
import { avatarSvg, coverSvg, logoSvg } from "@/lib/illustrations";

export async function GET(req: Request, { params }: { params: Promise<{ kind: string; seed: string }> }) {
  const { kind, seed } = await params;
  const q = new URL(req.url).searchParams;
  const s = (q.get("s") ?? "lifestyle").slice(0, 40);
  const svg = kind === "avatar" ? avatarSvg(seed, q.get("g") === "F" ? "F" : "M")
    : kind === "logo" ? logoSvg(seed, (q.get("n") ?? "Influ").slice(0, 60), s)
    : kind === "cover" ? coverSvg(seed, s) : null;
  if (!svg) return new Response("não encontrado", { status: 404 });
  return new Response(svg, {
    headers: {
      "Content-Type": "image/svg+xml; charset=utf-8",
      "Cache-Control": "public, max-age=31536000, s-maxage=31536000, immutable",
      // SVG servido sozinho: sem scripts, por segurança
      "Content-Security-Policy": "default-src 'none'; style-src 'unsafe-inline'",
    },
  });
}
