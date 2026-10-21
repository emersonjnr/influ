import { redirect } from "next/navigation";
import { asc, eq } from "drizzle-orm";
import { db, socialAccounts } from "@/db";
import { requireUser } from "@/lib/auth";
import { PLATFORMS, PLATFORM_LABEL, TIER_INFO, compact, audience, audienceWord, audienceField, mainNetwork, MIN_MAIN_TEXT } from "@/lib/constants";
import { ActionForm, SubmitButton } from "@/components/forms";
import { deleteSocialAction, saveSocialAction, syncSocialNowAction, disconnectSocialAction, socialProofAction, telegramVerifyAction } from "@/app/actions";
import { ImageInput } from "@/components/image-input";
import { telegramEnabled, botUsername } from "@/lib/telegram";
import { enabledProviders, PROVIDERS, type Provider } from "@/lib/social-connect";
import { STREAM_PLATFORMS } from "@/lib/constants";
import { dateBR } from "@/lib/constants";
import { PlatformIcon } from "@/components/cards";

export const metadata = { title: "Redes sociais" };

const ERRORS: Record<string, string> = {
  cancelado: "A conexão foi cancelada na rede social.", sessao: "A conexão expirou. Tente de novo.", indisponivel: "Essa rede ainda não está disponível para conectar.",
};

export default async function Redes({ searchParams }: { searchParams: Promise<{ ok?: string; erro?: string; seguidores?: string }> }) {
  const sp = await searchParams;
  const me = await requireUser();
  if (!me.influencer) redirect("/perfil");
  const accs = await db.select().from(socialAccounts).where(eq(socialAccounts.userId, me.id)).orderBy(asc(socialAccounts.createdAt));
  const total = accs.reduce((a, b) => a + b.followers, 0);
  const missing = PLATFORMS.filter((p) => !accs.some((a) => a.platform === p));
  const providers = enabledProviders();
  const connected = new Set(accs.filter((a) => a.verified).map((a) => a.platform));

  return (
    <div className="flex flex-col gap-5">
      <section className="rounded-[20px] bg-ink p-5 text-white">
        <p className="text-white/70">Seguidores somando todas as redes</p>
        <p className="display text-[2.4rem] font-extrabold">{compact(total)}</p>
        <p className="text-sm text-white/70">Nível {TIER_INFO[me.influencer.tier].label}: {TIER_INFO[me.influencer.tier].influencer}. Atualize sempre que crescer — o nível sobe sozinho.</p>
        <p className="mt-2 text-sm text-white/85" data-testid="main-network">{me.influencer.seed
          ? <>🌱 <b>Semente</b>: as parcerias pagas abrem com {MIN_MAIN_TEXT()}. Maior rede principal hoje: {(() => { const m = mainNetwork(accs); return m ? `${PLATFORM_LABEL[m.platform]} com ${compact(m.followers)}` : "nenhuma"; })()}.</>
          : <>✅ Rede principal: {(() => { const m = mainNetwork(accs); return m ? `${PLATFORM_LABEL[m.platform]} com ${compact(m.followers)}` : "—"; })()}. Parcerias pagas liberadas.</>}</p>
      </section>

      {sp.ok && <p role="status" className="rounded-xl bg-jade-soft p-3 text-sm text-jade">✓ {PLATFORM_LABEL[sp.ok]} conectado! {sp.seguidores && `${audience(sp.ok, Number(sp.seguidores))} confirmados pela rede.`}</p>}
      {sp.erro && <p role="alert" className="rounded-xl bg-alert-soft p-3 text-sm text-alert">{ERRORS[sp.erro] ?? sp.erro}</p>}

      {/* conexão oficial: números confirmados pela própria rede */}
      <section className="panel p-5">
        <h2 className="display text-lg font-bold">Conecte suas redes e ganhe o selo ✓ verificado</h2>
        <p className="mt-1 text-sm text-ink-soft">Marcas confiam muito mais em seguidores confirmados, e quem tem o selo fecha mais parcerias. Os números se atualizam sozinhos todo dia.</p>
        {/* explicação curta para quebrar a desconfiança de "dar acesso à minha conta" */}
        <ul className="mt-3 grid grid-cols-1 gap-2 text-sm sm:grid-cols-3" data-testid="connect-trust">
          <li className="rounded-xl bg-bg p-3"><b className="block">🔐 Login no site oficial</b><span className="text-mute">Você entra no Instagram, TikTok ou Google, não na Influ. Nunca vemos sua senha.</span></li>
          <li className="rounded-xl bg-bg p-3"><b className="block">👀 Só leitura</b><span className="text-mute">Lemos seguidores, visualizações e publicações. Não postamos, não mandamos mensagem e não seguimos ninguém por você.</span></li>
          <li className="rounded-xl bg-bg p-3"><b className="block">↩️ Desconecte quando quiser</b><span className="text-mute">Aqui na Influ ou nas configurações da própria rede. O acesso some na hora.</span></li>
        </ul>
        {[["Redes sociais", PROVIDERS.filter((p) => !(STREAM_PLATFORMS as readonly string[]).includes(p) && p !== "DISCORD")], ["🎮 Lives e streaming", PROVIDERS.filter((p) => (STREAM_PLATFORMS as readonly string[]).includes(p))], ["💬 Comunidades", PROVIDERS.filter((p) => p === "DISCORD")]].map(([title, list]) => (
          <div key={title as string} className="mt-4">
            <p className="mb-2 text-xs font-bold uppercase tracking-wide text-mute">{title as string}</p>
            <div className="flex flex-wrap gap-2">
              {(list as Provider[]).map((p) => connected.has(p)
                ? <span key={p} className="inline-flex items-center gap-2 rounded-full bg-jade-soft px-4 py-2 text-sm font-bold text-jade"><PlatformIcon p={p} size={18} />{PLATFORM_LABEL[p]} conectado ✓</span>
                : providers.includes(p)
                  ? <a key={p} href={`/api/social/connect/${p.toLowerCase()}`} className="btn btn-ghost inline-flex items-center gap-2"><PlatformIcon p={p} size={18} />Conectar {PLATFORM_LABEL[p]}</a>
                  : <span key={p} title="A conexão oficial desta rede está sendo liberada" className="inline-flex items-center gap-2 rounded-full bg-bg px-4 py-2 text-sm font-semibold text-mute ring-1 ring-line"><PlatformIcon p={p} size={18} />{PLATFORM_LABEL[p]} · em breve</span>)}
            </div>
          </div>
        ))}
        {/* Telegram: sem login; o robô da Influ vira admin do canal e lê os inscritos */}
        <div className="mt-4" data-testid="telegram-connect">
          {connected.has("TELEGRAM")
            ? <span className="inline-flex items-center gap-2 rounded-full bg-jade-soft px-4 py-2 text-sm font-bold text-jade"><PlatformIcon p="TELEGRAM" size={18} />Telegram conectado ✓</span>
            : telegramEnabled() ? (
              <details className="rounded-xl bg-bg p-3">
                <summary className="flex cursor-pointer list-none items-center gap-2 text-sm font-semibold"><PlatformIcon p="TELEGRAM" size={18} />Conectar canal do Telegram</summary>
                <ol className="mt-2 list-decimal pl-5 text-sm text-ink-soft">
                  <li>No Telegram, abra o seu canal → Administradores → Adicionar administrador → procure <b>@{botUsername()}</b>. Pode tirar todas as permissões: ele não posta nada.</li>
                  <li>Informe o @ do canal e toque em Verificar.</li>
                </ol>
                <ActionForm action={telegramVerifyAction} className="mt-2 flex flex-col gap-2 sm:flex-row">
                  <input name="channel" className="input min-w-0 flex-1" placeholder="@meucanal" required />
                  <SubmitButton className="btn btn-ghost" pending="Verificando…">Verificar</SubmitButton>
                </ActionForm>
              </details>
            ) : <span className="inline-flex items-center gap-2 rounded-full bg-bg px-4 py-2 text-sm font-semibold text-mute ring-1 ring-line"><PlatformIcon p="TELEGRAM" size={18} />Telegram · em breve</span>}
        </div>
        <p className="mt-3 text-xs text-mute">Kick, Kwai, X, Snapchat e LinkedIn não liberam o número de seguidores para apps. Nelas, informe o número abaixo e envie um print para ganhar o selo “✓ conferido pela Influ”.</p>
        {!providers.length && <p className="mt-3 rounded-xl bg-bg p-3 text-sm text-mute">As conexões oficiais estão sendo liberadas. Por enquanto, informe seus números abaixo.</p>}
        {providers.includes("INSTAGRAM") && !connected.has("INSTAGRAM") && <p className="mt-2 text-xs text-mute">Instagram: funciona com conta profissional (Criador ou Empresa). Dá para mudar de graça no app do Instagram em Configurações → Tipo de conta.</p>}
      </section>

      <ul className="flex flex-col gap-3">
        {accs.map((a) => a.verified ? (
          <li key={a.id} className="panel p-4">
            <div className="flex flex-wrap items-center gap-3">
              <PlatformIcon p={a.platform} size={32} />
              <div className="min-w-0 flex-1 basis-48">
                <p className="display text-lg font-bold">{PLATFORM_LABEL[a.platform]} <span className="text-sm text-jade">✓ verificado</span></p>
                <p className="text-sm text-ink-soft"><a href={a.url ?? "#"} target="_blank" rel="noopener noreferrer" className="underline">{a.handle}</a> · <b>{compact(a.followers)}</b> {audienceWord(a.platform, a.followers)}
                  {a.stats?.posts ? <> · {compact(a.stats.posts)} {a.platform === "DISCORD" ? "servidor(es)" : "publicações"}</> : null}{a.stats?.views ? <> · {compact(a.stats.views)} visualizações</> : null}{a.stats?.likes ? <> · {compact(a.stats.likes)} curtidas</> : null}</p>
                <p className="text-xs text-mute">Atualizado em {a.lastSyncAt ? dateBR(a.lastSyncAt, true) : "—"}{a.syncError && <span className="text-alert"> · {a.syncError}</span>}</p>
              </div>
              <form action={syncSocialNowAction}><input type="hidden" name="platform" value={a.platform} /><button className="btn btn-ghost btn-sm">Atualizar agora</button></form>
              <form action={disconnectSocialAction}><input type="hidden" name="platform" value={a.platform} /><button className="text-sm text-mute underline hover:text-danger">Desconectar</button></form>
            </div>
          </li>
        ) : (
          <li key={a.id} className="panel p-4">
            <ActionForm action={saveSocialAction} hidden={{ platform: a.platform }} className="grid grid-cols-1 items-end gap-3 sm:grid-cols-[8rem_1fr_9rem_auto]">
              <div>
                <p className="display text-lg font-bold">{PLATFORM_LABEL[a.platform]}</p>
                <p className="text-xs text-mute">{a.verified ? "Verificado" : a.proofStatus === "APROVADO" ? "✓ Conferido pela Influ" : "Informado por você"}</p>
              </div>
              <label className="field"><span>@ da conta</span><input name="handle" className="input" defaultValue={a.handle} required /></label>
              <label className="field"><span>{audienceField(a.platform).split(" no ")[0]}</span><input name="followers" className="input" inputMode="numeric" defaultValue={a.followers} required /></label>
              <SubmitButton className="btn btn-ghost" pending="Salvando…">Salvar</SubmitButton>
              <input type="hidden" name="url" value={a.url ?? ""} />
            </ActionForm>
            <div className="mt-2 flex items-center justify-between text-sm">
              {a.url && <a href={a.url} target="_blank" rel="noopener noreferrer" className="truncate text-plum underline">{a.url}</a>}
              <form action={deleteSocialAction}><input type="hidden" name="id" value={a.id} /><button className="text-mute underline hover:text-danger">Remover</button></form>
            </div>
            {/* redes sem conexão oficial: verificação por print, conferida pela equipe */}
            <div className="mt-3 border-t border-line pt-3" data-testid={`proof-${a.platform}`}>
              {a.proofStatus === "APROVADO" ? <p className="text-sm font-semibold text-jade">✓ Conferido pela Influ{a.proofReviewedAt && ` em ${dateBR(a.proofReviewedAt)}`}</p>
                : a.proofStatus === "PENDENTE" ? <p className="text-sm text-mute">⏳ Print enviado: a equipe confere em até 2 dias úteis.</p>
                : (
                <ActionForm action={socialProofAction} hidden={{ id: a.id }} className="flex flex-col gap-2">
                  <p className="text-sm text-ink-soft">{a.proofStatus === "RECUSADO" ? <b className="text-alert">Print não aprovado{a.proofNote ? `: ${a.proofNote}` : ""}. </b> : null}
                    <b>Ganhe o selo “✓ conferido”:</b> envie um print do perfil mostrando o @ e o número de {audienceWord(a.platform)}.</p>
                  <div className="flex flex-wrap items-end gap-2">
                    <ImageInput name="proof" label="Print do perfil" />
                    <SubmitButton className="btn btn-ghost btn-sm" pending="Enviando…">Enviar print</SubmitButton>
                  </div>
                </ActionForm>
              )}
            </div>
          </li>
        ))}
      </ul>

      {missing.length > 0 && (
        <ActionForm action={saveSocialAction} className="panel grid grid-cols-1 items-end gap-3 p-5 sm:grid-cols-[10rem_1fr_9rem_auto]">
          <label className="field"><span>Adicionar rede</span>
            <select name="platform" className="input">
              <optgroup label="Redes sociais">{missing.filter((p) => !(STREAM_PLATFORMS as readonly string[]).includes(p)).map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</optgroup>
              <optgroup label="Lives e streaming">{missing.filter((p) => (STREAM_PLATFORMS as readonly string[]).includes(p)).map((p) => <option key={p} value={p}>{PLATFORM_LABEL[p]}</option>)}</optgroup>
            </select>
          </label>
          <label className="field"><span>@ da conta</span><input name="handle" className="input" placeholder="@seuperfil" required /></label>
          <label className="field"><span>Seguidores / inscritos / membros</span><input name="followers" className="input" inputMode="numeric" required /></label>
          <SubmitButton pending="Adicionando…">Adicionar</SubmitButton>
        </ActionForm>
      )}

      <p className="text-sm text-mute">
        Redes sem conexão aparecem como &ldquo;informado por você&rdquo;. Kwai, X, LinkedIn, Snapchat e Kick ainda não oferecem (ou cobram caro por) uma forma oficial de ler os seguidores; nelas, a marca vê o número informado, o selo “✓ conferido” quando o print foi aprovado e os resultados comprovados nas parcerias.
      </p>
    </div>
  );
}
