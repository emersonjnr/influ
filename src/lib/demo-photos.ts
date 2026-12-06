// Fotos realistas, geradas por IA, de pessoas fictícias para os perfis da demonstração.
// Ficam em public/demo/criadores e são ligadas pelo e-mail da conta de exemplo.
// Nenhuma é de pessoa real. Perfis sem foto mostram as iniciais.
const FILES = new Set<string>(["beatrizcampos-10", "beatrizlima-31", "biakowalski", "brunagomes-121", "brunopereira-33", "brunosaraiva", "brunosouza-67", "caiogamer", "camilalima-1", "camilapereira-20", "camilapinto-129", "carolandrade", "danielabarbosa-125", "danilomoreira-26", "danilosantos-48", "drapaulanunes", "dudaventura", "felipekato", "gabitorres", "gabrielagomes-83", "gabrielasouza-39", "guiviaja", "helenapinto-40", "igorrodrigues-3", "juliacastro-122", "juliamonteiro-59", "juliamoreira-130", "juliamoura-16", "juliateixeira-60", "jupradofit", "larissamoreira-13", "leofuracao", "liafontes", "luanaferreira-106", "luanarocha-105", "marilinsbeauty", "matheuslima-92", "matheuspinto-46", "mestrekenji", "nandacozinha", "otaviocastro-112", "otavionunes-107", "patricianunes-87", "patriciasilva-41", "renatafinancas", "renatanunes-89", "tatianearaujo-102", "tatianecastro-98", "thaiscardoso-43", "thiagobolso", "tiojucapets", "valentinamoura-73", "yasminalmeida-28"]);

/** Caminho da foto da conta de demonstração, ou null se ela não tiver uma. */
export function demoPhoto(email: string): string | null {
  const [local, domain] = email.toLowerCase().split("@");
  if (domain !== "demo.influ.app" && domain !== "gen.influ.app") return null;
  const key = local.replace(/\./g, "-");
  return FILES.has(key) ? `/demo/criadores/${key}.webp` : null;
}
