// As migrações geradas pelo drizzle-kit escrevem "public"."tabela". A Influ mora em outros schemas
// (influ na demonstração, influ_real no site de verdade), escolhidos pelo search_path do usuário
// do banco. Este script tira o "public". das migrações para elas valerem em qualquer schema.
// Roda sozinho depois de "npm run db:generate".
import { readdirSync, readFileSync, writeFileSync } from "fs";
const dir = new URL("../drizzle/", import.meta.url);
for (const f of readdirSync(dir).filter((f) => f.endsWith(".sql"))) {
  const before = readFileSync(new URL(f, dir), "utf8");
  const after = before.replaceAll('"public".', "");
  if (after !== before) { writeFileSync(new URL(f, dir), after); console.log("sem public.:", f); }
}
