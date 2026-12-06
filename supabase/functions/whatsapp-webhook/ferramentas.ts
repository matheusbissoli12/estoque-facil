// Ferramentas da IA do WhatsApp. Todas recebem a loja pelo contexto (definido pelo
// código a partir do número do remetente) — nunca pelo input do modelo.
// Sem dependências de Deno: testadas no Vitest.

export type ProdutoBusca = {
  id: string
  nome: string
  sku: string
  ean: string | null
  unidade: string
  quantidade: number
  minimo: number
  preco: number
  situacao: string
}
export type ProdutoCritico = {
  id: string
  nome: string
  sku: string
  unidade: string
  quantidade: number
  minimo: number
  situacao: string
  sugestao: number
}
export type ResumoVendas = { total: number; vendas: number; mais_vendidos: { nome: string; quantidade: number; valor: number }[] }

/** Consultas já filtradas pela loja (implementadas com service role + loja fixa). */
export interface ConsultasLoja {
  buscarProdutos(busca: string): Promise<ProdutoBusca[]>
  produtosCriticos(): Promise<ProdutoCritico[]>
  resumoVendas(inicioIso: string, fimIso: string): Promise<ResumoVendas>
  /** Guarda a ação para ser executada pelo código quando o dono responder "sim". */
  guardarPendencia(tipo: 'ajustar_minimo', dados: Record<string, unknown>): Promise<void>
}

export const FERRAMENTAS = [
  {
    name: 'consultar_produto',
    description:
      'Busca produtos do estoque da loja por nome (pode ser parte do nome, sem acento), SKU ou código de barras (EAN). ' +
      'Retorna até 5 produtos com quantidade em estoque, unidade, mínimo definido pelo dono, preço de venda e situação ' +
      '(ok, perto_do_minimo, abaixo_do_minimo). Use sempre que o dono perguntar quanto tem de algum produto ou o preço.',
    input_schema: {
      type: 'object' as const,
      properties: { busca: { type: 'string', description: 'Nome, parte do nome, SKU ou EAN. Ex.: "café", "CAF-500".' } },
      required: ['busca'],
      additionalProperties: false,
    },
  },
  {
    name: 'produtos_criticos',
    description:
      'Lista os produtos abaixo do mínimo ou perto dele (até 20% acima), do mais crítico para o menos, com a sugestão de reposição. ' +
      'Use quando o dono perguntar o que está acabando, o que precisa comprar ou como está o estoque.',
    input_schema: { type: 'object' as const, properties: {}, additionalProperties: false },
  },
  {
    name: 'vendas_periodo',
    description:
      'Total vendido, número de vendas e os 5 produtos mais vendidos entre duas datas (inclusive), no horário de Brasília. ' +
      'Vendas canceladas não entram. Para "hoje", use a data de hoje nas duas pontas; para "ontem", a data de ontem.',
    input_schema: {
      type: 'object' as const,
      properties: {
        inicio: { type: 'string', description: 'Data inicial, AAAA-MM-DD.' },
        fim: { type: 'string', description: 'Data final, AAAA-MM-DD (inclusive).' },
      },
      required: ['inicio', 'fim'],
      additionalProperties: false,
    },
  },
  {
    name: 'pedido_reposicao',
    description:
      'Monta o rascunho do pedido de reposição: para cada produto abaixo ou perto do mínimo, a quantidade sugerida ' +
      '(mínimo × 2 − quantidade atual, no mínimo 1). Use quando o dono pedir o pedido para o fornecedor ou o que comprar.',
    input_schema: { type: 'object' as const, properties: {}, additionalProperties: false },
  },
  {
    name: 'ajustar_minimo',
    description:
      'Prepara a mudança do estoque mínimo de UM produto (o número que dispara o aviso). NÃO grava nada: a mudança só ' +
      'acontece se o dono responder "sim" na próxima mensagem. Depois de chamar, pergunte ao dono se confirma, citando o ' +
      'produto, o mínimo atual e o novo.',
    input_schema: {
      type: 'object' as const,
      properties: {
        produto: { type: 'string', description: 'Nome, SKU ou EAN do produto.' },
        novo_minimo: { type: 'number', description: 'Novo estoque mínimo (zero ou mais).' },
      },
      required: ['produto', 'novo_minimo'],
      additionalProperties: false,
    },
  },
]

export class ErroFerramenta extends Error {}

const DATA = /^\d{4}-\d{2}-\d{2}$/
const umDia = 86_400_000

/** Intervalo [início 00:00, dia seguinte ao fim 00:00) em Brasília (UTC−3, sem horário de verão). */
export function intervaloBrasilia(inicio: string, fim: string): { inicioIso: string; fimIso: string } {
  if (!DATA.test(inicio) || !DATA.test(fim)) throw new ErroFerramenta('Datas devem estar no formato AAAA-MM-DD.')
  const a = Date.parse(`${inicio}T00:00:00-03:00`)
  const b = Date.parse(`${fim}T00:00:00-03:00`)
  if (Number.isNaN(a) || Number.isNaN(b)) throw new ErroFerramenta('Data inválida.')
  if (b < a) throw new ErroFerramenta('A data final é anterior à inicial.')
  if (b - a > 366 * umDia) throw new ErroFerramenta('Use um período de até um ano.')
  return { inicioIso: new Date(a).toISOString(), fimIso: new Date(b + umDia).toISOString() }
}

const n = (v: unknown) => Number(v ?? 0)

/** Executa uma ferramenta e devolve o JSON (texto) para o tool_result. Erros de uso viram ErroFerramenta. */
export async function executarFerramenta(nome: string, input: Record<string, unknown>, c: ConsultasLoja): Promise<string> {
  switch (nome) {
    case 'consultar_produto': {
      const busca = String(input.busca ?? '').trim()
      if (!busca) throw new ErroFerramenta('Informe o que buscar.')
      const r = await c.buscarProdutos(busca)
      if (!r.length) return JSON.stringify({ encontrados: 0, observacao: `Nenhum produto ativo com "${busca}".` })
      return JSON.stringify({
        encontrados: r.length,
        produtos: r.map((p) => ({
          nome: p.nome, sku: p.sku, quantidade: n(p.quantidade), unidade: p.unidade.toLowerCase(),
          minimo: n(p.minimo), preco: n(p.preco), situacao: p.situacao,
        })),
      })
    }
    case 'produtos_criticos': {
      const r = await c.produtosCriticos()
      return JSON.stringify({
        total: r.length,
        produtos: r.map((p) => ({ nome: p.nome, quantidade: n(p.quantidade), unidade: p.unidade.toLowerCase(), minimo: n(p.minimo), situacao: p.situacao })),
      })
    }
    case 'pedido_reposicao': {
      const r = await c.produtosCriticos()
      return JSON.stringify({
        itens: r.map((p) => ({ nome: p.nome, sku: p.sku, comprar: n(p.sugestao), unidade: p.unidade.toLowerCase(), tem: n(p.quantidade), minimo: n(p.minimo) })),
      })
    }
    case 'vendas_periodo': {
      const { inicioIso, fimIso } = intervaloBrasilia(String(input.inicio ?? ''), String(input.fim ?? ''))
      const r = await c.resumoVendas(inicioIso, fimIso)
      return JSON.stringify({
        de: input.inicio, ate: input.fim, total: n(r.total), vendas: n(r.vendas),
        mais_vendidos: (r.mais_vendidos ?? []).map((m) => ({ nome: m.nome, quantidade: n(m.quantidade), valor: n(m.valor) })),
      })
    }
    case 'ajustar_minimo': {
      const novo = Number(input.novo_minimo)
      if (!Number.isFinite(novo) || novo < 0) throw new ErroFerramenta('O novo mínimo deve ser um número, zero ou mais.')
      const busca = String(input.produto ?? '').trim()
      const r = await c.buscarProdutos(busca)
      const exato = r.filter((p) => p.sku.toLowerCase() === busca.toLowerCase() || p.ean === busca || p.nome.toLowerCase() === busca.toLowerCase())
      const alvo = exato.length === 1 ? exato[0] : r.length === 1 ? r[0] : null
      if (!alvo) {
        return JSON.stringify(
          r.length
            ? { confirmacao_pendente: false, observacao: 'Mais de um produto parecido. Pergunte qual deles.', opcoes: r.map((p) => `${p.nome} (${p.sku})`) }
            : { confirmacao_pendente: false, observacao: `Nenhum produto com "${busca}".` },
        )
      }
      await c.guardarPendencia('ajustar_minimo', { produto_id: alvo.id, nome: alvo.nome, minimo_atual: n(alvo.minimo), novo_minimo: novo })
      return JSON.stringify({
        confirmacao_pendente: true,
        produto: alvo.nome,
        minimo_atual: n(alvo.minimo),
        novo_minimo: novo,
        instrucao: 'Nada foi gravado ainda. Pergunte ao dono se confirma; a mudança só acontece se ele responder "sim".',
      })
    }
    default:
      throw new ErroFerramenta(`Ferramenta desconhecida: ${nome}`)
  }
}
