// Entrega as imagens guardadas no banco, com cache longo no navegador.
import { eq } from "drizzle-orm";
import { db, media } from "@/db";

export async function GET(_: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const m = await db.query.media.findFirst({ where: eq(media.id, id) });
  if (!m) return new Response("Imagem não encontrada", { status: 404 });
  return new Response(new Uint8Array(m.data), {
    headers: {
      "Content-Type": m.mime, "Cache-Control": "public, max-age=31536000, immutable",
      // a imagem é só imagem: o navegador não pode "achar" que é página/script
      "X-Content-Type-Options": "nosniff", "Content-Security-Policy": "default-src 'none'; sandbox",
    },
  });
}
