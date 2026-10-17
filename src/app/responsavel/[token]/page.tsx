// O RESPONSÁVEL AUTORIZA A CONTA DO MENOR (link do e-mail, sem precisar de conta)
import Link from "next/link";
import { findConsentRequest, ageFrom } from "@/lib/minors";
import { GuardianShell } from "@/components/guardian-shell";
import { ActionForm, SubmitButton } from "@/components/forms";
import { guardianConsentAction } from "@/app/actions";

export const metadata = { title: "Autorização do responsável", robots: { index: false } };
export const dynamic = "force-dynamic";

export default async function GuardianConsent({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params;
  const u = await findConsentRequest(token);
  if (!u) return <GuardianShell><h1 className="text-2xl font-extrabold">Link inválido ou vencido</h1><p className="mt-2 text-ink-soft">Este link já foi usado ou passou do prazo. Peça para o(a) menor reenviar o e-mail pela conta dele(a) na Influ.</p></GuardianShell>;
  const first = u.name.split(" ")[0];
  return (
    <GuardianShell>
      <p className="text-sm font-semibold text-violet">Autorização do responsável legal</p>
      <h1 className="mt-1 text-[2rem] font-extrabold leading-tight">{first} quer usar a Influ</h1>
      <div className="panel mt-5 p-5 text-ink-soft">
        <p><b className="text-ink">{u.name}</b> ({ageFrom(u.birthDate)} anos{u.influencer?.handle ? `, ${u.influencer.handle}` : ""}) criou uma conta de criador(a) de conteúdo e informou você como <b className="text-ink">{u.guardianRelation?.toLowerCase()}</b>.</p>
        <h2 className="mt-4 font-extrabold text-ink">O que é a Influ</h2>
        <ul className="mt-1 list-disc space-y-1 pl-5 text-sm">
          <li>Uma plataforma onde marcas contratam criadores para divulgar produtos, sempre com <b>contrato</b> e com o pagamento <b>guardado</b> até a entrega ser aprovada.</li>
          <li>Você <b>assina junto cada contrato</b> (enviamos um link por e-mail). Sem a sua assinatura, nenhuma parceria começa.</li>
          <li>Marcas não podem pedir conteúdo de bebida alcoólica, apostas, tabaco, armas ou adulto para menores.</li>
          <li>O chat bloqueia troca de telefone e contatos externos.</li>
          <li>Você pode pedir a exclusão da conta a qualquer momento.</li>
        </ul>
        <p className="mt-3 text-sm">Leia os <Link href="/termos" target="_blank" className="font-semibold text-brand-deep underline">Termos de Uso</Link> e a <Link href="/privacidade" target="_blank" className="font-semibold text-brand-deep underline">Política de Privacidade</Link>.</p>
      </div>
      <ActionForm action={guardianConsentAction} hidden={{ token }} className="panel mt-5 flex flex-col gap-3 p-5">
        <h2 className="font-extrabold">Confirme seus dados</h2>
        <p className="text-sm text-mute">Para sabermos que é você mesmo(a), digite seu nome completo e CPF como foram informados no cadastro.</p>
        <label className="field"><span>Seu nome completo</span><input name="name" className="input" required autoComplete="name" /></label>
        <label className="field"><span>Seu CPF</span><input name="cpf" className="input" inputMode="numeric" required /></label>
        <label className="flex items-start gap-3 text-sm text-ink-soft">
          <input type="checkbox" name="accept" required className="mt-0.5 size-5 shrink-0" />
          <span>Sou o(a) responsável legal de {u.name}, li os Termos e a Política de Privacidade e <b>autorizo</b> a conta na Influ e o tratamento dos dados dele(a) (LGPD, art. 14).</span>
        </label>
        <SubmitButton className="btn btn-vivid" pending="Confirmando…">Autorizar a conta</SubmitButton>
      </ActionForm>
      <p className="mt-4 text-center text-sm text-mute">Não reconhece? Ignore este e-mail: a conta continua bloqueada.</p>
    </GuardianShell>
  );
}
