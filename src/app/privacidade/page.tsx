// POLÍTICA DE PRIVACIDADE (LGPD — Lei 13.709/2018) — página pública
import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/legal-shell";
import { LEGAL } from "@/lib/legal";

export const metadata: Metadata = { title: "Política de Privacidade" };

const TOC: [string, string][] = [
  ["controlador", "Quem cuida dos seus dados"], ["coletamos", "Que dados coletamos"], ["usamos", "Para que usamos e com que base legal"],
  ["publico", "O que fica visível para outros usuários"], ["ia", "Inteligência artificial"], ["compartilhamos", "Com quem compartilhamos"],
  ["internacional", "Transferência internacional"], ["guardamos", "Por quanto tempo guardamos"], ["direitos", "Seus direitos e como exercer"],
  ["cookies", "Cookies"], ["seguranca", "Segurança"], ["menores", "Menores de idade"], ["mudancas", "Mudanças nesta Política"],
];

export default function PrivacyPage() {
  return (
    <LegalShell title="Política de Privacidade" toc={TOC} summary={
      <ul>
        <li>Usamos seus dados para fazer a Influ funcionar: seu perfil, as parcerias, os pagamentos e os avisos.</li>
        <li>Não vendemos seus dados. Compartilhamos só com quem ajuda a Influ a funcionar (hospedagem, e-mail, pagamentos) e com a outra parte de cada parceria.</li>
        <li>O chat das parcerias é verificado automaticamente para impedir golpes e negociação por fora.</li>
        <li>WhatsApp só com a sua autorização, e você desliga quando quiser.</li>
        <li>Você baixa uma cópia dos seus dados ou exclui sua conta sozinho, em menu da sua foto → Privacidade e dados.</li>
      </ul>
    }>
      <h2 id="controlador">1. Quem cuida dos seus dados</h2>
      <p>O controlador dos dados é <b>{LEGAL.company}</b>, CNPJ <b>{LEGAL.cnpj}</b>, {LEGAL.address}. O encarregado pelo tratamento de dados pessoais (DPO) é <b>{LEGAL.dpo}</b>, que atende pelo e-mail <a href={`mailto:${LEGAL.contact}`} className="font-semibold text-brand-deep underline">{LEGAL.contact}</a>.</p>

      <h2 id="coletamos">2. Que dados coletamos</h2>
      <ul>
        <li><b>Cadastro:</b> nome, e-mail, senha (guardada de forma criptografada, nem nós conseguimos ler), cidade e estado, tipo de conta e, para criadores, data de nascimento (e dados do responsável, se for menor de idade).</li>
        <li><b>Perfil de criador:</b> @ nas redes, nichos, redes e seguidores, engajamento, informações de público, preços, serviços, portfólio, fotos. Se você <b>conectar</b> Instagram, TikTok, YouTube, Twitch, Threads ou Pinterest, recebemos da própria rede só dados públicos da conta (nome de usuário, seguidores, número de publicações, curtidas/visualizações) e um código de acesso de leitura, guardado criptografado. Você pode desconectar quando quiser.</li>
        <li><b>Perfil de marca ou agência:</b> nome da empresa, segmento, verba mensal informada, site e redes, descrição.</li>
        <li><b>Uso da plataforma:</b> propostas, mensagens do chat das parcerias, das collabs e das conversas entre criadores, hypes dados e recebidos, plano assinado, contratos e assinaturas (com data e hora), entregas, roteiros, resultados enviados, avaliações, publicações no feed, favoritos e seguidores.</li>
        <li><b>Financeiro:</b> CPF ou CNPJ de quem paga, chave Pix de quem saca, depósitos, liberações, saques, taxas, cupons e vendas registradas pelas marcas. Dados de cartão são digitados direto no Asaas e nunca passam pela Influ.</li>
        <li><b>Contato opcional:</b> telefone de WhatsApp, só se você informar e autorizar.</li>
        <li><b>Técnicos:</b> registros de erro do sistema (com a página e a conta envolvidas) e dados de acesso necessários para segurança, como tentativas de login.</li>
      </ul>

      <h2 id="usamos">3. Para que usamos e com que base legal</h2>
      <ul>
        <li><b>Criar e manter sua conta, mostrar seu perfil, conectar marcas e criadores, gerar contratos, guardar e liberar pagamentos</b> — execução do contrato com você (LGPD, art. 7º, V).</li>
        <li><b>Guardar registros de contratos, pagamentos e acesso</b> — cumprimento de obrigação legal e exercício de direitos (art. 7º, II e VI; Marco Civil da Internet).</li>
        <li><b>Verificar o chat para bloquear contatos externos, golpes e conteúdo ofensivo, prevenir fraude e manter a plataforma segura</b> — legítimo interesse e proteção ao crédito (art. 7º, IX e X).</li>
        <li><b>Mostrar números &ldquo;comprovados na Influ&rdquo; no seu perfil</b> (parcerias concluídas, prazos, resultados) — legítimo interesse, porque é isso que dá confiança às duas partes. Marcas e criadores aparecem com nome nos cases só quando os dois autorizam.</li>
        <li><b>Enviar avisos por e-mail sobre suas parcerias e sua conta</b> — execução do contrato.</li>
        <li><b>Enviar avisos por WhatsApp</b> — seu consentimento (art. 7º, I), que você pode retirar a qualquer momento no perfil.</li>
        <li><b>Estatísticas internas</b> do marketplace — legítimo interesse, de forma agregada.</li>
      </ul>

      <h2 id="publico">4. O que fica visível para outros usuários</h2>
      <p>Seu perfil público (nome ou nome da empresa, foto, cidade, nichos, redes, seguidores declarados, serviços, portfólio, avaliações, publicações, número de hypes e os números comprovados) aparece para usuários logados dos níveis que podem ver você. Os dados detalhados de público (faixas etárias e cidade principal) aparecem para marcas do plano Pro. Se você salvar alguém nos favoritos, essa pessoa vê o número de quem a salvou e, se for assinante Pro, vê também o seu nome. <b>Não</b> mostramos seu e-mail, telefone, saldo ou dados de pagamento. O chat de uma parceria só é visto pelas partes dela, pela agência autorizada e pela equipe da Influ em caso de disputa ou denúncia.</p>

      <h2 id="ia">5. Inteligência artificial</h2>
      <p>Usamos um serviço de inteligência artificial para: entender buscas escritas em linguagem natural, sugerir briefings de campanha, reescrever e resumir descrições quando você pede (&ldquo;Melhorar com IA&rdquo;), resumir o escopo combinado, conferir se uma entrega bate com o contrato, explicar a compatibilidade entre uma marca e um criador e ajudar a moderar mensagens. Enviamos só o texto necessário para cada tarefa, sem e-mail, telefone ou dados de pagamento. As sugestões da IA não tomam decisões sozinhas sobre você: contratos, aprovações e disputas são decididos por pessoas.</p>

      <h2 id="compartilhamos">6. Com quem compartilhamos</h2>
      <p><b>Não vendemos dados pessoais.</b> Compartilhamos apenas o necessário com:</p>
      <ul>
        <li><b>A outra parte da parceria</b> (e a agência autorizada), para que a parceria aconteça.</li>
        <li><b>Prestadores que fazem a Influ funcionar:</b> hospedagem do site (Vercel), banco de dados (Neon), armazenamento de imagens (Cloudflare), envio de e-mails (Resend), mensagens de WhatsApp (Meta), conexão de redes sociais (Meta/Instagram e Threads, TikTok, Google/YouTube, Twitch e Pinterest, só quando você conecta), inteligência artificial (Microsoft Azure AI Foundry e Groq), monitoramento de erros (Sentry, quando ativo) e pagamentos (Asaas, que recebe nome, CPF/CNPJ e e-mail de quem paga e a chave Pix de quem saca). Eles só podem usar os dados para prestar o serviço à Influ.</li>
        <li><b>Autoridades</b>, quando houver obrigação legal ou ordem judicial.</li>
      </ul>

      <h2 id="internacional">7. Transferência internacional</h2>
      <p>Alguns desses prestadores guardam ou processam dados fora do Brasil (por exemplo, nos Estados Unidos). Nesses casos, a transferência é feita para cumprir o contrato com você e com prestadores que adotam garantias de proteção compatíveis com a LGPD (art. 33).</p>

      <h2 id="guardamos">8. Por quanto tempo guardamos</h2>
      <ul>
        <li><b>Dados da conta e do perfil:</b> enquanto a conta existir.</li>
        <li><b>Contratos, pagamentos e notas:</b> pelo prazo legal (em geral 5 anos), mesmo depois de excluída a conta, porque a lei exige.</li>
        <li><b>Registros de acesso:</b> pelo menos 6 meses (Marco Civil da Internet).</li>
        <li><b>Registros de erro:</b> até 90 dias.</li>
      </ul>
      <p>Quando você exclui a conta, apagamos ou tornamos anônimos seus dados pessoais (nome, e-mail, foto, telefone, bio, redes). O que precisa ficar por lei fica guardado, sem ser exibido.</p>

      <h2 id="direitos">9. Seus direitos e como exercer</h2>
      <p>Pela LGPD (art. 18), você pode: confirmar se tratamos seus dados, acessar, corrigir, pedir anonimização ou exclusão, pedir portabilidade, saber com quem compartilhamos, retirar consentimento e se opor a tratamentos feitos com base em legítimo interesse.</p>
      <ul>
        <li><b>Corrigir:</b> edite seu perfil a qualquer momento.</li>
        <li><b>Baixar seus dados</b> e <b>excluir a conta:</b> em <Link href="/conta" className="font-semibold text-brand-deep underline">menu da sua foto → Privacidade e dados</Link>.</li>
        <li><b>Retirar o consentimento do WhatsApp:</b> desmarque a opção no seu perfil.</li>
        <li><b>Outros pedidos:</b> escreva para <a href={`mailto:${LEGAL.contact}`} className="font-semibold text-brand-deep underline">{LEGAL.contact}</a>. Respondemos em até 15 dias.</li>
      </ul>
      <p>Você também pode reclamar à Autoridade Nacional de Proteção de Dados (ANPD).</p>

      <h2 id="cookies">10. Cookies</h2>
      <p>A Influ usa apenas <b>cookies essenciais</b>: o que mantém você logado (válido por 7 dias) e o que guarda que você já viu este aviso. Não usamos cookies de publicidade nem de rastreamento de terceiros.</p>

      <h2 id="seguranca">11. Segurança</h2>
      <p>Senhas criptografadas, conexão segura (HTTPS), login com bloqueio após várias tentativas erradas, links de troca de senha que valem por 1 hora e uma única vez, e acesso restrito aos dados pela equipe. Nenhum sistema é 100% seguro: se acontecer um incidente que traga risco a você, vamos avisar você e a ANPD.</p>

      <h2 id="menores">12. Menores de idade</h2>
      <p>Adolescentes de 13 a 17 anos podem ter conta de criador(a) somente com o <b>consentimento de um responsável legal</b> (LGPD, art. 14), dado pelo link enviado ao e-mail dele, com confirmação de nome e CPF. Guardamos nome, e-mail, CPF e parentesco do responsável, a data e o IP da autorização, e ele assina junto cada contrato. O responsável pode pedir acesso, correção ou exclusão dos dados a qualquer momento. Menores de 13 anos não podem ter conta; se soubermos de uma, ela será encerrada.</p>

      <h2 id="mudancas">13. Mudanças nesta Política</h2>
      <p>Se mudarmos algo relevante, avisaremos e pediremos que você aceite a nova versão no próximo acesso.</p>
    </LegalShell>
  );
}
