// Exporta a lista de espera em CSV (abre no Excel / Google Planilhas). Só admin.
import { getCurrentUser } from "@/lib/auth";
import { csv } from "@/lib/waitlist";

export async function GET() {
  const me = await getCurrentUser();
  if (me?.role !== "ADMIN") return new Response("Não autorizado", { status: 403 });
  return new Response(await csv(), {
    headers: { "content-type": "text/csv; charset=utf-8", "content-disposition": `attachment; filename="lista-de-espera-${new Date().toISOString().slice(0, 10)}.csv"`, "cache-control": "no-store" },
  });
}
