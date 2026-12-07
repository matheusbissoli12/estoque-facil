import { PaginaLegal } from '@/components/PaginaLegal'
import { EMPRESA } from '@/lib/empresa'

/**
 * Política de privacidade (LGPD). Descreve o que o sistema faz de verdade — se mudar
 * o tratamento de dados (novo fornecedor, novo dado coletado), atualize aqui.
 */
export default function Privacidade() {
  return (
    <PaginaLegal titulo="Política de privacidade">
      <p>
        Esta política explica quais dados pessoais o Estoque Fácil trata, para quê, com quem compartilha e como você exerce seus
        direitos pela Lei Geral de Proteção de Dados (Lei nº 13.709/2018 — LGPD). O Estoque Fácil é oferecido por{' '}
        <b>{EMPRESA.nome}</b>, CNPJ {EMPRESA.cnpj} (“nós”).
      </p>

      <h2>1. Papéis</h2>
      <p>
        Quanto aos dados da sua conta (seu e-mail, seu WhatsApp), somos <b>controladores</b>. Quanto aos dados que a sua loja
        coloca no sistema — produtos, notas fiscais de fornecedores, vendas e pedidos vindos de plataformas —, a loja é a
        controladora e nós somos <b>operadores</b>: tratamos esses dados só para prestar o serviço, conforme as suas instruções.
      </p>

      <h2>2. Dados que tratamos</h2>
      <ul>
        <li><b>Conta:</b> e-mail e senha (guardada pelo provedor de autenticação de forma cifrada; nós não vemos a senha).</li>
        <li><b>Loja:</b> nome, CNPJ (opcional), número de WhatsApp do dono e preferências de aviso.</li>
        <li>
          <b>Operação:</b> produtos, quantidades, custos e preços; arquivos XML de NF-e de compra, que contêm dados do fornecedor e
          da sua empresa; vendas e itens vendidos; pedidos recebidos de plataformas integradas.
        </li>
        <li>
          <b>WhatsApp:</b> mensagens trocadas entre o dono da loja e a assistente, e o identificador de usuário que o WhatsApp envia.
        </li>
        <li>
          <b>Integrações:</b> identificador da loja na plataforma (ex.: Nuvemshop) e o token de acesso que ela fornece, guardados em
          área do servidor que nem a sua própria conta consegue ler pelo navegador.
        </li>
        <li>
          <b>Registros técnicos:</b> datas de acesso e registros de erro dos servidores, para segurança e suporte.
        </li>
      </ul>
      <p>
        Não pedimos dados de clientes finais das lojas. Se uma plataforma integrada enviar algum dado pessoal no pedido, usamos só
        o que é necessário para baixar o estoque (produto, quantidade, preço e número do pedido).
      </p>

      <h2>3. Para que usamos e com qual base legal</h2>
      <ul>
        <li>Criar e manter sua conta, controlar o estoque, lançar notas e vendas — execução do contrato (art. 7º, V).</li>
        <li>Enviar avisos de estoque baixo e o resumo diário no WhatsApp que você cadastrou — execução do contrato.</li>
        <li>Responder às perguntas feitas à assistente no WhatsApp — execução do contrato.</li>
        <li>E-mails de confirmação de conta e de troca de senha — execução do contrato.</li>
        <li>Segurança, prevenção a fraudes e registros de acesso — legítimo interesse e obrigação legal (Marco Civil da Internet).</li>
      </ul>
      <p>Não vendemos dados e não usamos seus dados para publicidade.</p>

      <h2>4. Com quem compartilhamos</h2>
      <p>Usamos fornecedores que tratam dados em nosso nome, cada um só para a sua parte do serviço:</p>
      <ul>
        <li><b>Supabase</b> — banco de dados, autenticação, arquivos e funções do servidor (dados hospedados em São Paulo).</li>
        <li><b>Railway</b> — hospedagem do site.</li>
        <li><b>Meta (WhatsApp Business Platform)</b> — envio e recebimento das mensagens de WhatsApp.</li>
        <li>
          <b>Anthropic</b> — modelo de inteligência artificial que redige as respostas da assistente. Recebe a pergunta do dono, o
          histórico recente da conversa e os dados de estoque e vendas consultados para responder.
        </li>
        <li><b>Nuvemshop</b> e outras plataformas — só se a loja conectar a integração, para receber os pedidos.</li>
        <li>Provedor de envio de e-mail — para os e-mails de conta.</li>
      </ul>
      <p>
        Alguns desses fornecedores ficam fora do Brasil (por exemplo, nos Estados Unidos). Nesses casos a transferência
        internacional se apoia nas garantias contratuais dos fornecedores e no art. 33 da LGPD. Também podemos compartilhar dados
        quando a lei ou uma autoridade exigir.
      </p>

      <h2>5. Por quanto tempo guardamos</h2>
      <ul>
        <li>Dados da conta e da loja: enquanto a conta estiver ativa.</li>
        <li>Histórico de estoque, notas e vendas: enquanto a conta estiver ativa, para manter o histórico da loja.</li>
        <li>Mensagens de WhatsApp e registros de integrações: enquanto a conta estiver ativa.</li>
        <li>Registros de acesso: pelo menos 6 meses, como exige o Marco Civil da Internet.</li>
      </ul>
      <p>
        Ao encerrar a conta, apagamos ou anonimizamos os dados em até 30 dias, salvo o que a lei obrigar a guardar e as cópias de
        segurança, que expiram no ciclo normal delas.
      </p>

      <h2>6. Segurança</h2>
      <p>
        Conexões cifradas (HTTPS), separação de dados por loja no próprio banco de dados (cada usuário só acessa as lojas de que
        participa), segredos de integração guardados só no servidor e acesso administrativo restrito. Nenhum sistema é
        invulnerável: se houver um incidente que possa trazer risco relevante, avisaremos você e a ANPD como manda a lei.
      </p>

      <h2>7. Cookies e armazenamento no navegador</h2>
      <p>
        Não usamos cookies de publicidade nem de rastreamento. O navegador guarda apenas a sessão de login, necessária para você
        continuar conectado.
      </p>

      <h2>8. Seus direitos</h2>
      <p>
        Você pode pedir confirmação do tratamento, acesso, correção, anonimização, portabilidade, exclusão, informação sobre
        compartilhamentos e revisão de decisões automatizadas (art. 18 da LGPD). Peça pelo e-mail <b>{EMPRESA.email}</b>;
        respondemos em até 15 dias. Pedidos sobre dados que a sua loja colocou no sistema podem ser feitos pela loja.
      </p>
      <p>
        Encarregado pelo tratamento de dados: <b>{EMPRESA.encarregado}</b> — {EMPRESA.email}. Você também pode reclamar à
        Autoridade Nacional de Proteção de Dados (ANPD).
      </p>

      <h2>9. Mudanças nesta política</h2>
      <p>
        Se a política mudar de forma relevante, avisaremos no sistema ou por e-mail antes da mudança valer. A data da versão fica
        no topo desta página.
      </p>
    </PaginaLegal>
  )
}
