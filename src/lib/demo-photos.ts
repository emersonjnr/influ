// Fotos realistas, geradas por IA, de pessoas fictícias para os perfis da demonstração.
// Ficam em public/demo/criadores e são ligadas pelo e-mail da conta de exemplo.
// Nenhuma é de pessoa real. Perfis sem foto mostram as iniciais.
const FILES = new Set<string>(["anaalmeida-103", "anabarbosa-97", "anasilva-74", "andremonteiro-88", "andreteixeira-25", "arthurferreira-78", "arthurlima-51", "arthurvieira-30", "arthurvieira6-47", "beatrizcampos-10", "beatrizlima-31", "beatrizrocha-80", "biakowalski", "brunagomes-121", "brunocastro-55", "brunopereira-33", "brunorocha-82", "brunosaraiva", "brunosouza-67", "caiogamer", "camilalima-1", "camilamoreira-23", "camilapereira-20", "camilapinto-129", "carolandrade", "carolmonteiro-24", "carolpereira-126", "danielabarbosa-125", "danielabarbosa-38", "danielamoura-123", "danilogomes-115", "danilomoreira-26", "danilosantos-48", "davifreitas-32", "diegolima-84", "drapaulanunes", "dudaventura", "eduardaalmeida-118", "eduardabarbosa-15", "eduardanunes-5", "eduardarocha-42", "eduardateixeira-37", "enzogomes-68", "felipekato", "felipenunes-27", "fernandalima-19", "gabitorres", "gabrielabarbosa-127", "gabrielacarvalho-53", "gabrielagomes-83", "gabrielamendes-111", "gabrielanunes-93", "gabrielasouza-39", "gabrielmoreira-116", "guiviaja", "gustavocampos-85", "gustavolima-124", "gustavopinto-9", "helenapinto-40", "igorrodrigues-3", "juliacastro-122", "juliamonteiro-59", "juliamoreira-130", "juliamoura-16", "juliateixeira-60", "jupradofit", "larissamoreira-13", "leofuracao", "liafontes", "luanaferreira-106", "luanarocha-105", "marilinsbeauty", "matheuslima-92", "matheuspinto-46", "mestrekenji", "nandacozinha", "otaviocastro-112", "otavionunes-107", "patricianunes-87", "patriciasilva-41", "renatafinancas", "renatanunes-89", "tatianearaujo-102", "tatianecastro-98", "thaiscardoso-43", "thiagobolso", "tiojucapets", "valentinamoura-73", "yasminalmeida-28"]);

/** Caminho da foto da conta de demonstração, ou null se ela não tiver uma. */
export function demoPhoto(email: string): string | null {
  const [local, domain] = email.toLowerCase().split("@");
  if (domain !== "demo.influ.app" && domain !== "gen.influ.app") return null;
  const key = local.replace(/\./g, "-");
  return FILES.has(key) ? `/demo/criadores/${key}.webp` : null;
}
