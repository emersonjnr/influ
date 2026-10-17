// Salva imagens enviadas e devolve a URL pública.
//
// - Com Cloudflare R2 configurado (variáveis R2_*): a imagem vai para o R2,
//   que é barato, rápido e não pesa no banco. Recomendado em produção.
// - Sem R2: a imagem fica no próprio banco e é servida por /api/media/<id>.
//   Funciona igual no seu PC e no Docker, sem configurar nada.
import "server-only";
import { db, media } from "@/db";
import { DealError } from "./deals";

const ALLOWED: Record<string, string> = { "image/jpeg": "jpg", "image/png": "png", "image/webp": "webp" };
const MAX = 3 * 1024 * 1024;
/** Tipo real do arquivo pelos primeiros bytes */
function sniff(b: Buffer) {
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return "image/jpeg";
  if (b.length > 8 && b.subarray(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "image/png";
  if (b.length > 12 && b.toString("ascii", 0, 4) === "RIFF" && b.toString("ascii", 8, 12) === "WEBP") return "image/webp";
  return null;
} // 3 MB (o navegador já reduz a imagem antes de enviar)

const r2 = () => {
  const { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL } = process.env;
  if (!R2_ACCOUNT_ID || !R2_ACCESS_KEY_ID || !R2_SECRET_ACCESS_KEY || !R2_BUCKET || !R2_PUBLIC_URL) return null;
  return { R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, R2_BUCKET, R2_PUBLIC_URL: R2_PUBLIC_URL.replace(/\/$/, "") };
};

async function uploadToR2(key: string, body: Buffer, contentType: string) {
  const cfg = r2()!;
  const { S3Client, PutObjectCommand } = await import("@aws-sdk/client-s3");
  const client = new S3Client({
    region: "auto",
    endpoint: `https://${cfg.R2_ACCOUNT_ID}.r2.cloudflarestorage.com`,
    credentials: { accessKeyId: cfg.R2_ACCESS_KEY_ID, secretAccessKey: cfg.R2_SECRET_ACCESS_KEY },
  });
  await client.send(new PutObjectCommand({
    Bucket: cfg.R2_BUCKET, Key: key, Body: body, ContentType: contentType, CacheControl: "public, max-age=31536000, immutable",
  }));
  return `${cfg.R2_PUBLIC_URL}/${key}`;
}

/** Retorna a URL da imagem, ou null se nenhum arquivo foi enviado */
export async function saveImage(ownerId: string, file: FormDataEntryValue | null) {
  if (!file || typeof file === "string" || file.size === 0) return null;
  if (!ALLOWED[file.type]) throw new DealError("Envie uma imagem JPG, PNG ou WEBP.");
  if (file.size > MAX) throw new DealError("Imagem muito grande (máximo 3 MB).");
  const data = Buffer.from(await file.arrayBuffer());
  // confere a "assinatura" do arquivo: alguém pode mandar outra coisa dizendo que é imagem
  if (sniff(data) !== file.type) throw new DealError("Esse arquivo não é uma imagem JPG, PNG ou WEBP válida.");
  if (r2()) {
    return uploadToR2(`uploads/${ownerId}/${crypto.randomUUID()}.${ALLOWED[file.type]}`, data, file.type);
  }
  const [m] = await db.insert(media).values({ ownerId, mime: file.type, data }).returning({ id: media.id });
  return `/api/media/${m.id}`;
}

export const storageMode = () => (r2() ? "Cloudflare R2" : "banco de dados");
