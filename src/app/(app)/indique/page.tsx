// Indique e ganhe: link pessoal + números.
import { requireUser } from "@/lib/auth";
import { ensureReferralCode, referralStats, REFERRAL_REWARD, REFERRAL_WELCOME } from "@/lib/referral";
import { appUrl } from "@/lib/email";
import { CopyButton } from "@/components/copy-button";

export const metadata = { title: "Indique e ganhe" };
export const dynamic = "force-dynamic";

export default async function Indique() {
  const me = await requireUser();
  const code = await ensureReferralCode(me.id, me.name);
  const s = await referralStats(me.id);
  const link = `${appUrl()}/cadastro?ref=${code}`;
  const msg = encodeURIComponent(`Tô usando a Influ para fechar parcerias entre marcas e influenciadores, com contrato e pagamento protegido. Entra pelo meu link e ganha ${REFERRAL_WELCOME} candidaturas extras: ${link}`);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <section className="hero rounded-[28px] p-6 sm:p-8">
        <div className="hero-blob hero-blob-1" aria-hidden /><div className="hero-blob hero-blob-3" aria-hidden />
        <p className="text-sm font-semibold text-white/80">Indique e ganhe</p>
        <h1 className="mt-1 text-[2rem] font-extrabold leading-tight sm:text-[2.5rem]">Traga quem você conhece.<br />Os dois ganham.</h1>
        <ul className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <li className="rounded-2xl bg-white/15 p-4 ring-1 ring-white/30 backdrop-blur"><b className="display text-3xl">+{REFERRAL_WELCOME}</b><br />candidaturas extras para quem entra pelo seu link</li>
          <li className="rounded-2xl bg-white/15 p-4 ring-1 ring-white/30 backdrop-blur"><b className="display text-3xl">+{REFERRAL_REWARD}</b><br />para você, quando a pessoa concluir a primeira parceria</li>
        </ul>
      </section>
      <section className="panel p-5">
        <p className="text-sm font-semibold">Seu link</p>
        <div className="mt-2 flex flex-wrap items-center gap-2 rounded-xl bg-bg p-3">
          <code className="min-w-0 flex-1 break-all text-sm">{link}</code>
          <CopyButton text={link} label="Copiar link" />
        </div>
        <a href={`https://wa.me/?text=${msg}`} target="_blank" rel="noopener noreferrer" className="btn mt-3 w-full bg-[#25d366] hover:bg-[#1ebe5b] sm:w-auto">Enviar pelo WhatsApp</a>
      </section>
      <dl className="grid grid-cols-3 gap-3">
        {[["Cadastros pelo seu link", s.signed], ["Já fecharam parceria", s.active], ["Candidaturas que você ganhou", s.earned]].map(([l, v]) => (
          <div key={String(l)} className="panel p-4 text-center"><dd className="display text-3xl font-extrabold">{v}</dd><dt className="text-xs text-mute">{l}</dt></div>
        ))}
      </dl>
      <p className="text-xs text-mute">O bônus de quem indica é pago na primeira parceria <b>concluída</b> do indicado, não no cadastro. Assim ninguém ganha criando contas falsas.</p>
    </div>
  );
}
