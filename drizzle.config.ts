import { defineConfig } from "drizzle-kit";
import { readFileSync, existsSync } from "fs";

// carrega o .env sem depender de bibliotecas extras
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

export default defineConfig({
  schema: "./src/db/schema.ts",
  out: "./drizzle", // migrações SQL versionadas (geradas com: npm run db:generate)
  dialect: "postgresql",
  // migrações usam a conexão direta do Neon quando existir (recomendado); senão a normal
  dbCredentials: { url: (process.env.DATABASE_URL_UNPOOLED || process.env.DATABASE_URL)! },
  // Em produção o influ mora no schema "influ" de um projeto Supabase compartilhado (o usuário
  // influ_app tem search_path = influ; o site de verdade usa o schema influ_real e o usuário influ_real_app).
  // A tabela de controle das migrações fica no mesmo schema.
  migrations: { schema: process.env.DB_SCHEMA || "influ", table: "__drizzle_migrations" }, // site de verdade: DB_SCHEMA=influ_real
});
