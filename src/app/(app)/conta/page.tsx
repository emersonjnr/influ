// PRIVACIDADE E DADOS — vale para todas as contas (influencer, marca, agência)
import Link from "next/link";
import { requireUser } from "@/lib/auth";
import { deletionBlockers } from "@/lib/account";
import { LEGAL, TERMS_VERSION } from "@/lib/legal";
import { dateBR } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { deleteAccountAction, logoutEverywhereAction } from "@/app/actions";

export const metadata = { title: "Privacidade e dados" };

export default async function AccountPage() {
  const me = await requireUser();
  const blockers = await deletionBlockers(me.id);
  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <div>
        <h1 className="text-[2rem] font-extrabold">Privacidade e dados</h1>
        <p className="text-ink-soft">Seus direitos pela LGPD, sem precisar pedir para ninguém.</p>
      </div>

      <section className="panel p-5">
        <h2 className="text-lg font-extrabold">Documentos que você aceitou</h2>
        <p className="mt-1 text-sm text-ink-soft">
          {me.termsAcceptedAt ? <>Versão {TERMS_VERSION}, aceita em {dateBR(me.termsAcceptedAt)}.</> : "Aceite pendente."}
        </p>
        <div className="mt-3 flex flex-wrap gap-2">
          <Link href="/termos" className="btn btn-ghost btn-sm">Termos de Uso</Link>
          <Link href="/privacidade" className="btn btn-ghost btn-sm">Política de Privacidade</Link>
        </div>
      </section>

      <section className="panel p-5">
        <h2 className="text-lg font-extrabold">Baixar meus dados</h2>
        <p className="mt-1 text-sm text-ink-soft">Um arquivo com sua conta, perfil, parcerias, mensagens que você enviou, transações, avaliações e avisos.</p>
        <a href="/api/meus-dados" className="btn btn-hot mt-3 w-fit" download>Baixar arquivo (.json)</a>
      </section>

      <section className="panel p-5">
        <h2 className="text-lg font-extrabold">Segurança</h2>
        <p className="mt-1 text-sm text-ink-soft">Esqueceu a conta aberta em outro celular ou computador? Saia de todos os aparelhos de uma vez (você continua logado só neste). Trocar a senha também faz isso automaticamente.</p>
        <form action={logoutEverywhereAction} className="mt-3"><button className="btn btn-ghost btn-sm">Sair de todos os outros aparelhos</button></form>
      </section>

      <section className="panel p-5">
        <h2 className="text-lg font-extrabold">Avisos por WhatsApp</h2>
        <p className="mt-1 text-sm text-ink-soft">{me.whatsappOptIn ? "Ligados. " : "Desligados. "}
          {me.role === "AGENCY" ? "Agências recebem avisos por e-mail." : <>Você liga ou desliga no <Link href="/perfil" className="font-semibold text-brand-deep underline">seu perfil</Link>.</>}
        </p>
      </section>

      <section id="excluir" className="panel border-2 border-alert/30 p-5">
        <h2 className="text-lg font-extrabold text-alert">Excluir minha conta</h2>
        <p className="mt-1 text-sm text-ink-soft">
          Apagamos seu nome, e-mail, fotos, telefone, redes, publicações e portfólio, e seu perfil some da Influ.
          Contratos e pagamentos ficam guardados pelo prazo da lei, aparecendo como &ldquo;Conta excluída&rdquo;. <b>Não dá para desfazer.</b>
        </p>
        {blockers.length ? (
          <ul className="mt-3 flex flex-col gap-1 rounded-xl bg-alert-soft p-3 text-sm text-alert">{blockers.map((b) => <li key={b}>• {b}</li>)}</ul>
        ) : (
          <ActionForm action={deleteAccountAction} className="mt-4 grid gap-3 sm:grid-cols-2">
            <label className="field"><span>Sua senha</span><input className="input" type="password" name="password" required autoComplete="current-password" /></label>
            <label className="field"><span>Digite EXCLUIR</span><input className="input" name="confirm" required autoComplete="off" /></label>
            <SubmitButton className="btn bg-alert text-white sm:col-span-2" pending="Excluindo…">Excluir minha conta para sempre</SubmitButton>
          </ActionForm>
        )}
        <p className="mt-3 text-xs text-mute">Outros pedidos (correção, informação sobre compartilhamento, oposição): {LEGAL.contact}</p>
      </section>
    </div>
  );
}
