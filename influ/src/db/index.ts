// Conexão única com o banco, reaproveitada entre requisições.
// Na Vercel cada função é pequena e efêmera, então usamos poucas conexões
// por instância e a URL "pooled" do Neon (veja DEPLOY.md).
import { drizzle } from "drizzle-orm/node-postgres";
import { Pool } from "pg";
import * as schema from "./schema";

const globalForDb = globalThis as unknown as { pool?: Pool };
const pool = globalForDb.pool ?? new Pool({
  connectionString: process.env.DATABASE_URL,
  max: process.env.VERCEL ? 3 : 10,
  idleTimeoutMillis: 10_000,
  connectionTimeoutMillis: 10_000,
});
globalForDb.pool = pool; // reaproveita entre requisições na mesma instância

export const db = drizzle(pool, { schema });
export * from "./schema";
