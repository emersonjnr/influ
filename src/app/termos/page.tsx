// TERMOS DE USO — página pública (não precisa de login)
import type { Metadata } from "next";
import Link from "next/link";
import { LegalShell } from "@/components/legal-shell";
import { LEGAL } from "@/lib/legal";
import { PROMO_FREE_DEALS, PROMO_UNTIL, promoActive, FEE_PERCENT, AUTO_RELEASE_DAYS, MAX_STRIKES, BARTER_AUTO_CONFIRM_DAYS, brl, BARTER_MIN_FEE, MIN_DEAL_FEE } from "@/lib/constants";

export const metadata: Metadata = { title: "Termos de Uso" };

const TOC: [string, string][] = [
  ["quem", "Quem somos e o que a Influ faz"], ["conta", "Cadastro e conta"], ["niveis", "Níveis e quem vê quem"],
  ["parcerias", "Como funciona uma parceria"], ["pagamento", "Pagamento protegido e liberação"], ["taxas", "Taxas e serviços pagos"],
  ["permuta", "Permuta (pagamento em produto)"], ["fora", "Negociação fora da Influ"], ["conteudo", "Conteúdo e publicidade"],
  ["agencias", "Agências"], ["disputas", "Disputas"], ["proibido", "O que não é permitido"],
  ["responsabilidade", "Responsabilidades"], ["encerramento", "Suspensão e encerramento"], ["mudancas", "Mudanças nos Termos"], ["foro", "Lei e foro"],
];

export default function TermsPage() {
  return (
    <LegalShell title="Termos de Uso" toc={TOC} summary={
      <ul>
        <li>A Influ aproxima marcas e criadores de conteúdo e guarda o pagamento até a entrega ser aprovada. A parceria é entre vocês dois; a Influ intermedia.</li>
        <li>Você precisa ter 18 anos ou mais. Criadores de 13 a 17 anos podem usar com autorização do responsável legal, que também assina cada contrato.</li>
        <li>A Influ fica com {FEE_PERCENT}% do valor de cada parceria concluída (mínimo de {brl(MIN_DEAL_FEE)}).</li>
        <li>Negociar ou pagar por fora da Influ é proibido: o chat avisa e, na {MAX_STRIKES}ª advertência, bloqueia.</li>
        <li>Publi tem que ser identificada como publicidade (#publi), como manda o CONAR.</li>
        <li>Você pode baixar seus dados e excluir sua conta quando quiser, em Privacidade e dados.</li>
      </ul>
    }>
      <h2 id="quem">1. Quem somos e o que a Influ faz</h2>
      <p>A Influ é uma plataforma operada por <b>{LEGAL.company}</b>, inscrita no CNPJ <b>{LEGAL.cnpj}</b>, com sede em {LEGAL.address} (&ldquo;Influ&rdquo;, &ldquo;nós&rdquo;).</p>
      <p>A Influ é um <b>marketplace</b>: um lugar onde <b>marcas</b> (empresas e profissionais que querem divulgar algo), <b>criadores de conteúdo</b> (&ldquo;influenciadores&rdquo;) e <b>agências</b> que representam criadores se encontram, negociam, assinam contrato, fazem e aprovam entregas e recebem pagamentos.</p>
      <p>A Influ <b>não é parte</b> do contrato de publicidade entre marca e criador. Nós fornecemos as ferramentas (busca, chat, modelo de contrato, pagamento protegido, avaliação) e intermediamos o pagamento. Quem combina o que vai ser feito, por quanto e quando são as partes.</p>
      <p>Ao criar uma conta ou usar a Influ, você concorda com estes Termos e com a <Link href="/privacidade" className="font-semibold text-brand-deep underline">Política de Privacidade</Link>.</p>

      <h2 id="conta">2. Cadastro e conta</h2>
      <ul>
        <li>Para usar a Influ você precisa ter <b>18 anos ou mais</b> e capacidade para assinar contratos. <b>Exceção:</b> criadores de conteúdo de <b>13 a 17 anos</b> podem ter conta se um responsável legal (mãe, pai ou tutor) <b>autorizar</b> pelo link que enviamos ao e-mail dele. O responsável também <b>assina junto cada contrato</b> (o menor de 16 anos é representado e o de 16 e 17 é assistido, como manda o Código Civil). Até a autorização, o perfil não aparece e não negocia. Menores de 13 anos não podem ter conta. Marcas não podem propor a menores conteúdo de bebidas alcoólicas, apostas, tabaco, armas ou adulto. Quem cadastra uma marca declara ter autorização para representá-la.</li>
        <li>Os dados do cadastro precisam ser verdadeiros e atualizados. Números de seguidores, engajamento e público são <b>informados por você</b> e você responde por eles; a Influ mostra separadamente o que foi <b>comprovado</b> dentro da plataforma.</li>
        <li>A conta é pessoal. Guarde sua senha; ações feitas com seu login são consideradas suas. Se suspeitar de uso indevido, troque a senha e nos avise.</li>
        <li>Uma pessoa ou empresa pode ter uma conta por papel (marca, criador ou agência).</li>
      </ul>

      <h2 id="niveis">3. Níveis e quem vê quem</h2>
      <p>Criadores são classificados em níveis (Bronze, Prata, Ouro e Diamante) pelo número de seguidores informado; marcas, pela verba mensal de marketing informada. Marcas e criadores só se veem e negociam no <b>mesmo nível ou em níveis vizinhos</b>. A Influ pode reclassificar uma conta quando os dados informados não forem compatíveis com a realidade.</p>

      <h2 id="parcerias">4. Como funciona uma parceria</h2>
      <ol>
        <li><b>Proposta e negociação:</b> pelo chat da parceria. Propostas e candidaturas têm um limite diário gratuito; acima dele é possível comprar créditos extras.</li>
        <li><b>Contrato:</b> quando as partes chegam a um acordo, a Influ gera um contrato com o que foi combinado (entregas, prazo, valor, regras de uso de imagem, roteiro e recorrência, quando houver). O contrato só vale depois que <b>as duas partes assinam</b> eletronicamente na plataforma. Guardamos uma impressão digital (hash) do texto assinado para provar que ele não foi alterado.</li>
        <li><b>Pagamento:</b> a marca deposita o valor, que fica guardado pela Influ.</li>
        <li><b>Execução e entrega:</b> o criador publica e envia o link/prova da entrega.</li>
        <li><b>Aprovação:</b> a marca aprova e o valor é liberado. Se a marca não se manifestar em <b>{AUTO_RELEASE_DAYS} dias</b> depois da entrega, o valor é liberado automaticamente.</li>
        <li><b>Avaliação e resultados:</b> as partes se avaliam e o criador pode enviar os resultados (alcance, cliques, prints), que aparecem no perfil como &ldquo;comprovado na Influ&rdquo;.</li>
      </ol>

      <h2 id="pagamento">5. Pagamento protegido e liberação</h2>
      <ul>
        <li>O valor depositado pela marca fica retido até a aprovação da entrega, a liberação automática ou a decisão de uma disputa.</li>
        <li>Valores liberados ficam no saldo da carteira e podem ser sacados por Pix para uma chave de mesma titularidade (ou do responsável legal, no caso de menores). O saque mínimo é de R$ 50,00; o primeiro saque de cada semana é grátis e os seguintes na mesma semana têm tarifa de R$ 2,00.</li>
        <li>Se a parceria for cancelada antes da execução, o valor depositado volta para a marca, descontadas apenas taxas de meios de pagamento quando houver.</li>
        <li>Pagamentos podem ser processados por empresas parceiras de pagamento, que têm seus próprios termos. Enquanto a Influ estiver em fase de demonstração, os pagamentos exibidos são <b>simulados</b> e nenhum dinheiro real é movimentado.</li>
      </ul>

      <h2 id="taxas">6. Taxas e serviços pagos</h2>
      <ul>
        <li><b>Comissão por parceria concluída:</b> {FEE_PERCENT}% do valor em dinheiro, com mínimo de {brl(MIN_DEAL_FEE)} por parceria, descontado no momento da liberação. O valor que o criador recebe aparece no contrato antes da assinatura.</li>
        {promoActive() && <li><b>Promoção de lançamento:</b> até {PROMO_UNTIL.split("-").reverse().join("/")}, as {PROMO_FREE_DEALS} primeiras parcerias em dinheiro de cada conta (marca ou criador) saem sem comissão. Parcerias canceladas não contam. A promoção fica registrada no contrato de cada parceria.</li>}
        <li><b>Agências:</b> quando o criador é gerenciado por uma agência, a parte da agência é a porcentagem que <b>criador e agência aceitaram</b> na plataforma, e é separada na liberação.</li>
        <li><b>Destaque</b> (perfil ou campanha em evidência) e <b>pacotes de créditos</b> são pagos à parte, com preço mostrado antes da compra. Créditos extras não expiram. Quem compra destaque também pode aparecer em cards marcados como <b>&ldquo;Patrocinado&rdquo;</b> entre os resultados de quem é do mesmo nível ou vizinho.</li>
        <li><b>Plano Pro</b> (opcional): mensalidade debitada do saldo da carteira, com os limites e recursos mostrados em <Link href="/planos" className="font-semibold text-brand-deep underline">Planos</Link>. Renova sozinho a cada 30 dias enquanto houver saldo e a renovação estiver ligada; você pode desligar a qualquer momento, e o Pro vale até o fim do período pago. Sem saldo, a conta volta ao plano Grátis sem perder dados. O plano não muda a comissão nem dá preferência em parcerias.</li>
        <li>As taxas podem mudar; a mudança não atinge parcerias com contrato já assinado.</li>
      </ul>

      <h2 id="permuta">7. Permuta (pagamento em produto ou serviço)</h2>
      <ul>
        <li>Só a marca pode oferecer permuta (total ou junto com dinheiro), declarando o que vai entregar e o valor de mercado.</li>
        <li>Na permuta, a Influ cobra da marca {FEE_PERCENT}% do valor declarado (mínimo de {brl(BARTER_MIN_FEE)}), em dinheiro, no momento da confirmação.</li>
        <li>O recebimento é confirmado por código de voucher validado pela marca ou pela confirmação do criador. Se a marca marcar como enviado e o criador não responder em {BARTER_AUTO_CONFIRM_DAYS} dias, considera-se recebido. O criador só precisa entregar o conteúdo depois de receber a permuta e pode contestar se não receber ou se o produto for diferente do combinado.</li>
        <li>Questões fiscais da permuta (notas e tributos) são responsabilidade das partes.</li>
      </ul>

      <h2 id="fora">8. Negociação fora da Influ</h2>
      <p>Para proteger as duas partes (e para que a Influ continue existindo), é <b>proibido</b> usar a Influ para encontrar alguém e depois negociar, contratar ou pagar por fora. O chat esconde telefones, e-mails e links de contato e registra uma advertência a cada tentativa. Na {MAX_STRIKES}ª advertência o chat é bloqueado temporariamente; reincidência pode levar à suspensão da conta. Parcerias feitas por fora <b>não têm</b> pagamento protegido, contrato da Influ nem mediação.</p>

      <h2 id="conteudo">9. Conteúdo e publicidade</h2>
      <ul>
        <li>Você é responsável pelo que publica na Influ (perfil, fotos, posts, mensagens, roteiros) e pelo conteúdo que produz para as marcas.</li>
        <li>Publicidade feita a partir da Influ deve ser <b>claramente identificada como publicidade</b> (por exemplo, #publi ou &ldquo;parceria paga&rdquo;), conforme o Código de Defesa do Consumidor e o Guia de Publicidade por Influenciadores Digitais do CONAR.</li>
        <li>A marca é responsável pela veracidade do que pede para divulgar e por ter os direitos de marcas, imagens e materiais que fornece.</li>
        <li>Você mantém os direitos sobre seu conteúdo. Ao publicar na Influ, autoriza a Influ a exibi-lo na plataforma (perfil, feed, busca) enquanto ele estiver publicado. O uso do conteúdo pela marca fora da Influ segue o que estiver no contrato da parceria.</li>
        <li>Podemos remover conteúdo que viole estes Termos ou a lei.</li>
        <li><b>Hype da comunidade:</b> cada conta pode dar até 3 hypes por semana, um por perfil. É proibido usar contas falsas, combinar troca de hypes ou hypar quem tem parceria em andamento com você; hypes assim podem ser removidos e a conta, advertida.</li>
        <li><b>Conversas entre criadores:</b> só abrem quando o convidado aceita o convite de collab, não estão disponíveis para menores de idade e seguem as mesmas regras do chat das parcerias (sem contatos externos, sem ofensas). Parcerias com marcas devem ser fechadas sempre pela Influ.</li>
      </ul>

      <h2 id="agencias">10. Agências</h2>
      <p>Um criador pode ser gerenciado por uma agência somente se aceitar o convite. O criador escolhe se a agência pode <b>negociar</b> e/ou <b>assinar</b> em seu nome e pode mudar ou encerrar o vínculo a qualquer momento (sem afetar parcerias já assinadas). A divisão de valores só vale quando os dois aceitam a mesma porcentagem. O que a agência faz em nome do criador, dentro das permissões dadas, vale como se fosse feito pelo criador.</p>

      <h2 id="disputas">11. Disputas</h2>
      <p>Se a marca não concordar com a entrega, ou o criador contestar uma permuta, a parceria entra em disputa. A Influ analisa o contrato, o chat e as provas enviadas e decide pela liberação total, parcial ou devolução do valor retido. A decisão da Influ resolve o valor guardado na plataforma, mas não impede que as partes busquem seus direitos na Justiça.</p>

      <h2 id="proibido">12. O que não é permitido</h2>
      <ul>
        <li>Informar dados falsos, comprar seguidores ou inflar números.</li>
        <li>Criar contas falsas, avaliações combinadas ou se passar por outra pessoa ou marca.</li>
        <li>Divulgar produtos ou serviços ilegais, enganosos, ou proibidos para publicidade (como apostas não autorizadas, armas e medicamentos sem registro), ou propor a criadores menores de idade conteúdo impróprio para a idade.</li>
        <li>Assédio, discriminação, discurso de ódio ou conteúdo sexual envolvendo menores.</li>
        <li>Tentar acessar dados de outros usuários, burlar limites ou atacar a plataforma.</li>
      </ul>

      <h2 id="responsabilidade">13. Responsabilidades</h2>
      <ul>
        <li>A Influ se esforça para manter a plataforma no ar e segura, mas ela pode ter interrupções para manutenção ou por problemas de terceiros.</li>
        <li>A Influ não garante resultados de campanhas (alcance, vendas) nem a veracidade dos dados <b>declarados</b> pelos usuários.</li>
        <li>Cada parte responde pelo cumprimento do contrato que assinou e pelos tributos sobre o que recebe.</li>
        <li>Nada nestes Termos afasta direitos garantidos por lei ao consumidor.</li>
      </ul>

      <h2 id="encerramento">14. Suspensão e encerramento</h2>
      <p>Você pode excluir sua conta a qualquer momento em <b>menu da sua foto → Privacidade e dados</b>, desde que não tenha parcerias em andamento nem saldo a sacar. A Influ pode, conforme a gravidade, <b>advertir</b>, <b>suspender temporariamente</b> ou <b>encerrar</b> contas que violem estes Termos, sempre avisando o motivo por e-mail, sem prejuízo das parcerias já assinadas e dos valores devidos. Durante a suspensão a conta não acessa a plataforma e o perfil não aparece.</p>

      <h2 id="mudancas">15. Mudanças nos Termos</h2>
      <p>Podemos atualizar estes Termos. Quando a mudança for relevante, você será avisado e precisará aceitar a nova versão no próximo acesso para continuar usando a Influ.</p>

      <h2 id="foro">16. Lei e foro</h2>
      <p>Estes Termos seguem a lei brasileira. Fica eleito o foro da comarca de <b>{LEGAL.forum}</b> para resolver questões sobre eles, ressalvado o direito do consumidor de propor ação no foro do seu domicílio.</p>
      <p>Contato: <a href={`mailto:${LEGAL.contact}`} className="font-semibold text-brand-deep underline">{LEGAL.contact}</a>.</p>
    </LegalShell>
  );
}
