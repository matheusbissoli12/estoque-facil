import { Link } from 'react-router'
import { PaginaLegal } from '@/components/PaginaLegal'
import { EMPRESA } from '@/lib/empresa'

/** Termos de uso. Rascunho a revisar com advogado antes do lançamento. */
export default function Termos() {
  return (
    <PaginaLegal titulo="Termos de uso">
      <p>
        Estes termos regem o uso do Estoque Fácil, serviço de controle de estoque oferecido por <b>{EMPRESA.nome}</b>, CNPJ{' '}
        {EMPRESA.cnpj} (“nós”), à loja que cria uma conta (“você”). Ao criar a conta, você declara ter lido e aceitado estes termos
        e a <Link to="/privacidade" className="text-go-ink underline">Política de privacidade</Link>.
      </p>

      <h2>1. O serviço</h2>
      <p>
        O Estoque Fácil registra produtos e quantidades, dá entrada a partir do XML de NF-e do fornecedor, baixa o estoque nas
        vendas (lançadas à mão ou recebidas de plataformas integradas) e avisa no WhatsApp quando um produto chega ao mínimo
        definido por você. Uma assistente com inteligência artificial responde, pelo WhatsApp, perguntas sobre o estoque e as
        vendas da loja.
      </p>

      <h2>2. Conta e acesso</h2>
      <ul>
        <li>Você precisa ter 18 anos ou mais e informar dados verdadeiros.</li>
        <li>Você é responsável pela senha e por tudo o que for feito com a sua conta. Avise-nos se suspeitar de uso indevido.</li>
        <li>Quem você incluir como membro da loja passa a ver e alterar os dados dela.</li>
      </ul>

      <h2>3. Suas responsabilidades</h2>
      <ul>
        <li>
          Os dados que você coloca no sistema (produtos, notas, vendas, integrações) são seus, e você responde por eles e por ter
          o direito de usá-los.
        </li>
        <li>
          <b>O Estoque Fácil não emite nota fiscal nem substitui sistema fiscal ou contábil.</b> Suas obrigações fiscais,
          contábeis e de guarda de documentos continuam sendo suas.
        </li>
        <li>
          O número de WhatsApp cadastrado precisa ser seu ou de alguém que autorizou receber as mensagens. Quem responder “sim” a
          uma confirmação da assistente nesse número será tratado como autorizado pela loja.
        </li>
        <li>Não use o serviço para atividades ilegais, nem tente acessar dados de outras lojas ou sobrecarregar o sistema.</li>
      </ul>

      <h2>4. Assistente e avisos</h2>
      <ul>
        <li>
          As quantidades, preços e vendas que a assistente informa vêm do sistema, mas as respostas são redigidas por
          inteligência artificial e podem conter erros de interpretação. Confira no painel antes de decisões importantes.
        </li>
        <li>
          A assistente só muda o estoque mínimo de um produto depois que você confirma com “sim”. Ela não registra vendas nem
          entradas e não faz pedidos a fornecedores.
        </li>
        <li>
          Os avisos e o resumo dependem da WhatsApp Business Platform (Meta) e das suas regras; atrasos ou bloqueios do lado da
          Meta podem impedir uma mensagem.
        </li>
      </ul>

      <h2>5. Integrações</h2>
      <p>
        Ao conectar uma plataforma (ex.: Nuvemshop), você nos autoriza a receber os pedidos dela para baixar o estoque. Para os
        pedidos entrarem, o SKU do produto precisa ser igual nos dois sistemas. Você pode pausar ou desconectar a integração a
        qualquer momento.
      </p>

      <h2>6. Planos e pagamento</h2>
      <p>
        Os planos, preços e formas de pagamento são informados antes da contratação. A falta de pagamento pode levar à suspensão
        do acesso depois de aviso prévio. Você pode cancelar quando quiser; o acesso continua até o fim do período já pago.
      </p>

      <h2>7. Disponibilidade e suporte</h2>
      <p>
        Trabalhamos para manter o serviço disponível, mas pode haver interrupções para manutenção ou por falhas de fornecedores.
        Suporte pelo e-mail <b>{EMPRESA.email}</b>.
      </p>

      <h2>8. Limitação de responsabilidade</h2>
      <p>
        Na medida permitida pela lei, não respondemos por lucros cessantes, perda de vendas ou decisões de compra tomadas com base
        nas informações do sistema, nem por falhas causadas por terceiros (provedores de internet, Meta, plataformas de venda).
        Nada nestes termos afasta direitos garantidos por lei que não possam ser afastados.
      </p>

      <h2>9. Encerramento</h2>
      <p>
        Você pode encerrar a conta pedindo pelo e-mail acima. Podemos suspender ou encerrar contas que descumpram estes termos.
        Depois do encerramento, os dados seguem o que diz a Política de privacidade; antes, você pode pedir uma cópia dos seus
        dados.
      </p>

      <h2>10. Mudanças nos termos</h2>
      <p>
        Podemos atualizar estes termos. Mudanças relevantes serão avisadas no sistema ou por e-mail com antecedência; continuar
        usando o serviço depois disso significa aceitar a nova versão.
      </p>

      <h2>11. Lei e foro</h2>
      <p>
        Estes termos seguem a lei brasileira. Fica eleito o foro de <b>{EMPRESA.foro}</b>, sem prejuízo do foro do domicílio do
        consumidor quando a lei assim garantir.
      </p>
    </PaginaLegal>
  )
}
