// Executa o seed pelo terminal: npm run db:seed  (ou npm run db:seed -- --if-empty)
import { readFileSync, existsSync } from "fs";
if (existsSync(".env")) {
  for (const line of readFileSync(".env", "utf8").split("\n")) {
    const m = line.match(/^\s*([A-Z_]+)\s*=\s*"?(.*?)"?\s*$/);
    if (m && !process.env[m[1]]) process.env[m[1]] = m[2];
  }
}

async function main() {
  const ifEmpty = process.argv.includes("--if-empty");
  // Trava de segurança: apagar tudo num banco de produção exige confirmação explícita
  if (!ifEmpty && process.env.NODE_ENV === "production" && process.env.ALLOW_SEED !== "1") {
    console.error("Recusado: em produção o seed APAGA todos os dados. Use --if-empty ou defina ALLOW_SEED=1 se tiver certeza.");
    process.exit(1);
  }
  if (!ifEmpty) console.log("Limpando dados antigos e recriando a demonstração...");
  const { seedDemo } = await import("./seed");
  const r = await seedDemo({ ifEmpty });
  console.log(r.message);
  process.exit(0);
}
main().catch((e) => { console.error(e); process.exit(1); });
