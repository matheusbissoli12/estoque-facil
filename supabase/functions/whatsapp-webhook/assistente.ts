// Laço de tool use com a Claude API para responder o dono no WhatsApp.
// O cliente é injetado (Anthropic SDK em produção, falso nos testes).
import type Anthropic from 'npm:@anthropic-ai/sdk'
import { ErroFerramenta, executarFerramenta, FERRAMENTAS, type ConsultasLoja } from './ferramentas.ts'

type Mensagem = Anthropic.Beta.BetaMessage
type ParamMensagem = Anthropic.Beta.BetaMessageParam
type ResultadoFerramenta = Anthropic.Beta.BetaToolResultBlockParam

/** Chamada à API: em produção, client.beta.messages.create com os parâmetros do modelo. */
export type ChamarModelo = (p: { system: string; messages: ParamMensagem[]; tools: typeof FERRAMENTAS }) => Promise<Mensagem>

export const MAX_RODADAS = 6
/** Limite do WhatsApp é 4096 caracteres; deixa folga. */
export const MAX_CARACTERES = 3900

export function promptSistema(nomeLoja: string) {
  return `Você é a assistente de estoque da loja "${nomeLoja}", conversando pelo WhatsApp com o dono da loja.

Como responder:
- Em português do Brasil, curto e direto, no estilo de mensagem de WhatsApp: frases simples, listas com "•" quando houver vários itens.
- Use *negrito* (um asterisco de cada lado) para nomes de produtos e números importantes. Não use Markdown de títulos, tabelas nem links.
- Valores em reais no formato R$ 1.234,56. Quantidades com a unidade (un, kg, cx...).

Números e dados:
- Nunca invente quantidades, preços, vendas ou produtos. Todo número vem das ferramentas; se a ferramenta não trouxer, diga que não encontrou.
- Para quantidade ou preço de um produto, use consultar_produto. Para o que está acabando, produtos_criticos. Para vendas, vendas_periodo. Para o pedido ao fornecedor, pedido_reposicao.
- Se a busca trouxer mais de um produto parecido, mostre as opções e pergunte qual.

Mudanças:
- Você só pode mudar o estoque mínimo de um produto, com ajustar_minimo. Ela não grava nada: depois de chamá-la, pergunte se o dono confirma, citando o produto e os dois valores, e peça para responder SIM.
- Você não registra vendas, entradas nem ajustes de quantidade, e não envia nada a fornecedores. Se pedirem, explique que isso é feito no painel do Estoque Fácil.

Fora do assunto da loja, responda em uma frase que você ajuda com o estoque e as vendas.`
}

export type Turno = { papel: 'dono' | 'assistente'; texto: string }

/** Histórico em turnos alternados, começando pelo dono (a API exige user primeiro). */
export function montarMensagens(historico: Turno[], textoNovo: string, contextoData: string): ParamMensagem[] {
  const msgs: ParamMensagem[] = []
  for (const t of historico) {
    const role = t.papel === 'dono' ? 'user' : 'assistant'
    if (!msgs.length && role === 'assistant') continue
    const ultimo = msgs[msgs.length - 1]
    if (ultimo && ultimo.role === role && typeof ultimo.content === 'string') ultimo.content += `\n\n${t.texto}`
    else msgs.push({ role, content: t.texto })
  }
  const novo: ParamMensagem = { role: 'user', content: [{ type: 'text', text: contextoData }, { type: 'text', text: textoNovo }] }
  if (msgs.length && msgs[msgs.length - 1].role === 'user') {
    const ultimo = msgs.pop()!
    novo.content = [{ type: 'text', text: String(ultimo.content) }, ...(novo.content as Anthropic.Beta.BetaTextBlockParam[])]
  }
  msgs.push(novo)
  return msgs
}

export const RESPOSTA_RECUSA = 'Não consigo ajudar com isso por aqui. Posso te dizer o que está acabando, quanto tem de um produto ou as vendas do dia.'
export const RESPOSTA_FALHA = 'Tive um problema para consultar o estoque agora. Tente de novo em alguns minutos.'

/**
 * Responde uma mensagem do dono: chama o modelo, executa as ferramentas pedidas
 * (com a loja fixa no contexto), devolve os resultados e repete até a resposta final.
 */
export async function responder(
  chamar: ChamarModelo,
  consultas: ConsultasLoja,
  nomeLoja: string,
  historico: Turno[],
  textoNovo: string,
  contextoData: string,
): Promise<{ texto: string; rodadas: number }> {
  const system = promptSistema(nomeLoja)
  const messages = montarMensagens(historico, textoNovo, contextoData)

  for (let rodada = 1; rodada <= MAX_RODADAS; rodada++) {
    const r = await chamar({ system, messages, tools: FERRAMENTAS })

    if (r.stop_reason === 'refusal') return { texto: RESPOSTA_RECUSA, rodadas: rodada }

    const usos = r.content.filter((b): b is Anthropic.Beta.BetaToolUseBlock => b.type === 'tool_use')
    if (r.stop_reason !== 'tool_use' || !usos.length) {
      const texto = r.content
        .filter((b): b is Anthropic.Beta.BetaTextBlock => b.type === 'text')
        .map((b) => b.text)
        .join('\n')
        .trim()
      return { texto: (texto || RESPOSTA_FALHA).slice(0, MAX_CARACTERES), rodadas: rodada }
    }

    // Devolve o turno inteiro (inclusive blocos de thinking) sem alterar.
    messages.push({ role: 'assistant', content: r.content })
    const resultados: ResultadoFerramenta[] = []
    for (const uso of usos) {
      try {
        const saida = await executarFerramenta(uso.name, (uso.input ?? {}) as Record<string, unknown>, consultas)
        resultados.push({ type: 'tool_result', tool_use_id: uso.id, content: saida })
      } catch (e) {
        const msg = e instanceof ErroFerramenta ? e.message : 'Falha ao consultar o banco.'
        if (!(e instanceof ErroFerramenta)) console.error('ferramenta', uso.name, e)
        resultados.push({ type: 'tool_result', tool_use_id: uso.id, content: msg, is_error: true })
      }
    }
    // Todos os resultados numa única mensagem de usuário.
    messages.push({ role: 'user', content: resultados })
  }
  return { texto: RESPOSTA_FALHA, rodadas: MAX_RODADAS }
}
