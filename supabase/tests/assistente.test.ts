// @vitest-environment node
import { describe, expect, it } from 'vitest'
import { montarMensagens, responder, RESPOSTA_RECUSA, type ChamarModelo } from '../functions/whatsapp-webhook/assistente.ts'
import { processarRecebida, type DepsConversa, type Pendencia } from '../functions/whatsapp-webhook/conversa.ts'
import { executarFerramenta, intervaloBrasilia, type ConsultasLoja, type ProdutoBusca } from '../functions/whatsapp-webhook/ferramentas.ts'

const cafe: ProdutoBusca = { id: 'p1', nome: 'Café 500g', sku: 'CAF-500', ean: '7891000100103', unidade: 'UN', quantidade: 14, minimo: 10, preco: 18.9, situacao: 'ok' }
const cafeMoido: ProdutoBusca = { ...cafe, id: 'p2', nome: 'Café moído 250g', sku: 'CAF-250' }

function consultas(produtos: ProdutoBusca[] = [cafe]) {
  const pendencias: Record<string, unknown>[] = []
  const periodos: string[][] = []
  const c: ConsultasLoja = {
    buscarProdutos: async (b) => produtos.filter((p) => p.nome.toLowerCase().includes(b.toLowerCase()) || p.sku.toLowerCase() === b.toLowerCase()),
    produtosCriticos: async () => [{ id: 'p3', nome: 'Feijão', sku: 'FEI', unidade: 'UN', quantidade: 6, minimo: 8, situacao: 'abaixo_do_minimo', sugestao: 10 }],
    resumoVendas: async (a, b) => (periodos.push([a, b]), { total: 103.47, vendas: 4, mais_vendidos: [{ nome: 'Café 500g', quantidade: 3, valor: 56.7 }] }),
    guardarPendencia: async (_t, d) => void pendencias.push(d),
  }
  return { c, pendencias, periodos }
}

describe('ferramentas', () => {
  it('consultar_produto devolve números do banco', async () => {
    const r = JSON.parse(await executarFerramenta('consultar_produto', { busca: 'café' }, consultas().c))
    expect(r.produtos[0]).toEqual({ nome: 'Café 500g', sku: 'CAF-500', quantidade: 14, unidade: 'un', minimo: 10, preco: 18.9, situacao: 'ok' })
  })
  it('pedido_reposicao usa a sugestão mínimo × 2 − quantidade', async () => {
    const r = JSON.parse(await executarFerramenta('pedido_reposicao', {}, consultas().c))
    expect(r.itens).toEqual([{ nome: 'Feijão', sku: 'FEI', comprar: 10, unidade: 'un', tem: 6, minimo: 8 }])
  })
  it('vendas_periodo converte datas para o dia inteiro em Brasília', async () => {
    const t = consultas()
    await executarFerramenta('vendas_periodo', { inicio: '2026-12-06', fim: '2026-12-06' }, t.c)
    expect(t.periodos[0]).toEqual(['2026-12-06T03:00:00.000Z', '2026-12-07T03:00:00.000Z'])
    expect(() => intervaloBrasilia('06/12/2026', '2026-12-06')).toThrow('AAAA-MM-DD')
    expect(() => intervaloBrasilia('2026-12-06', '2026-12-01')).toThrow('anterior')
  })
  it('ajustar_minimo não grava: só guarda a pendência', async () => {
    const t = consultas()
    const r = JSON.parse(await executarFerramenta('ajustar_minimo', { produto: 'café', novo_minimo: 15 }, t.c))
    expect(r).toMatchObject({ confirmacao_pendente: true, produto: 'Café 500g', minimo_atual: 10, novo_minimo: 15 })
    expect(t.pendencias).toEqual([{ produto_id: 'p1', nome: 'Café 500g', minimo_atual: 10, novo_minimo: 15 }])
  })
  it('ajustar_minimo com produto ambíguo pede para escolher e não guarda nada', async () => {
    const t = consultas([cafe, cafeMoido])
    const r = JSON.parse(await executarFerramenta('ajustar_minimo', { produto: 'café', novo_minimo: 15 }, t.c))
    expect(r).toMatchObject({ confirmacao_pendente: false, opcoes: ['Café 500g (CAF-500)', 'Café moído 250g (CAF-250)'] })
    expect(t.pendencias).toEqual([])
    await expect(executarFerramenta('ajustar_minimo', { produto: 'café', novo_minimo: -1 }, t.c)).rejects.toThrow('zero ou mais')
  })
})

describe('montarMensagens', () => {
  it('começa pelo dono, junta turnos seguidos e põe a data junto da pergunta nova', () => {
    const m = montarMensagens(
      [{ papel: 'assistente', texto: 'alerta antigo' }, { papel: 'dono', texto: 'oi' }, { papel: 'dono', texto: 'tudo bem?' }, { papel: 'assistente', texto: 'Olá!' }],
      'quanto tem de café?',
      '[Agora: ...]',
    )
    expect(m).toEqual([
      { role: 'user', content: 'oi\n\ntudo bem?' },
      { role: 'assistant', content: 'Olá!' },
      { role: 'user', content: [{ type: 'text', text: '[Agora: ...]' }, { type: 'text', text: 'quanto tem de café?' }] },
    ])
  })
})

describe('responder (laço de ferramentas)', () => {
  type Resp = Awaited<ReturnType<ChamarModelo>>
  const resp = (p: Partial<Resp>) => ({ id: 'm', type: 'message', role: 'assistant', model: 'x', stop_reason: 'end_turn', content: [], ...p }) as unknown as Resp

  it('executa a ferramenta, devolve o resultado e entrega o texto final', async () => {
    const chamadas: unknown[][] = []
    const roteiro = [
      resp({ stop_reason: 'tool_use', content: [{ type: 'text', text: 'Vou ver.' }, { type: 'tool_use', id: 'tu1', name: 'consultar_produto', input: { busca: 'café' } }] as never }),
      resp({ content: [{ type: 'text', text: '*Café 500g*: 14 un.' }] as never }),
    ]
    const chamar: ChamarModelo = async (p) => (chamadas.push(structuredClone(p.messages)), roteiro.shift()!)
    const r = await responder(chamar, consultas().c, 'Mercadinho', [], 'quanto tem de café?', '[Agora]')
    expect(r).toEqual({ texto: '*Café 500g*: 14 un.', rodadas: 2 })
    const segunda = chamadas[1] as { role: string; content: { type: string; tool_use_id?: string; content?: string }[] }[]
    expect(segunda[1].role).toBe('assistant')
    expect(segunda[2].content[0]).toMatchObject({ type: 'tool_result', tool_use_id: 'tu1' })
    expect(JSON.parse(segunda[2].content[0].content!).produtos[0].quantidade).toBe(14)
  })

  it('erro de ferramenta volta como is_error para o modelo se corrigir', async () => {
    const vistos: unknown[] = []
    const roteiro = [
      resp({ stop_reason: 'tool_use', content: [{ type: 'tool_use', id: 'tu1', name: 'vendas_periodo', input: { inicio: 'ontem', fim: 'hoje' } }] as never }),
      resp({ content: [{ type: 'text', text: 'ok' }] as never }),
    ]
    await responder(async (p) => (vistos.push(structuredClone(p.messages.at(-1))), roteiro.shift()!), consultas().c, 'L', [], 'vendas?', '[Agora]')
    expect(vistos[1]).toMatchObject({ role: 'user', content: [{ type: 'tool_result', is_error: true, content: 'Datas devem estar no formato AAAA-MM-DD.' }] })
  })

  it('recusa do modelo vira resposta educada', async () => {
    const r = await responder(async () => resp({ stop_reason: 'refusal' as never }), consultas().c, 'L', [], 'x', '[Agora]')
    expect(r.texto).toBe(RESPOSTA_RECUSA)
  })
})

describe('processarRecebida', () => {
  function deps(opts: { pendencia?: Pendencia | null; repetida?: boolean; ia?: string; usuarioAprendido?: string | null } = {}) {
    const enviadas: string[] = []
    const destinos: string[] = []
    const ajustes: unknown[] = []
    const aprendidos: string[] = []
    let pend = opts.pendencia ?? null
    let perguntas = 0
    const loja = { id: 'L', nome: 'Mercadinho', whatsapp_dono: '+5527999990000', whatsapp_dono_usuario: opts.usuarioAprendido ?? null }
    const d: DepsConversa = {
      provider: { enviarTexto: async (p, t) => (destinos.push(p), enviadas.push(t), { id: 'w' }), enviarTemplate: async () => ({ id: 'w' }) },
      lojaDoDono: async ({ usuario, numeros }) =>
        (usuario && usuario === loja.whatsapp_dono_usuario) || numeros.includes(loja.whatsapp_dono) ? loja : null,
      aprenderUsuario: async (_l, u) => void aprendidos.push(u),
      gravarRecebida: async () => !opts.repetida,
      gravarEnviada: async () => {},
      historico: async () => [],
      pendencia: async () => pend,
      apagarPendencia: async () => void (pend = null),
      ajustarMinimo: async (...a) => (ajustes.push(a), true),
      perguntarIA: async () => (perguntas++, opts.ia ?? 'resposta da IA'),
    }
    return { d, enviadas, destinos, ajustes, aprendidos, perguntas: () => perguntas }
  }
  const msg = (texto: string, de: string | null = '+552799990000', usuario: string | null = null) =>
    ({ de, usuario, id: 'wamid.1', texto, quando: new Date().toISOString() })
  const ID = 'BR.13491208655302741918'

  it('aprende o ID de usuário quando chega junto com o número', async () => {
    const t = deps()
    await processarRecebida(t.d, msg('oi', '+552799990000', ID))
    expect(t.aprendidos).toEqual([ID])
    const t2 = deps({ usuarioAprendido: ID })
    await processarRecebida(t2.d, msg('oi', '+552799990000', ID))
    expect(t2.aprendidos).toEqual([]) // já sabia
  })
  it('dono com nome de usuário (sem número) é reconhecido pelo ID e recebe a resposta pelo ID', async () => {
    const t = deps({ usuarioAprendido: ID })
    expect(await processarRecebida(t.d, msg('quanto tem de café?', null, ID))).toBe('respondida')
    expect(t.destinos).toEqual([ID])
  })
  it('ID nunca visto e sem número: ignorado (não dá para saber se é o dono)', async () => {
    const t = deps()
    expect(await processarRecebida(t.d, msg('oi', null, ID))).toBe('ignorada')
    expect(t.enviadas).toEqual([])
  })
  const pendencia = (minutos = 1): Pendencia => ({
    tipo: 'ajustar_minimo', criada_em: new Date(Date.now() - minutos * 60_000).toISOString(),
    dados: { produto_id: 'p1', nome: 'Café 500g', minimo_atual: 10, novo_minimo: 15 },
  })

  it('número desconhecido é ignorado sem resposta', async () => {
    const t = deps()
    expect(await processarRecebida(t.d, msg('oi', '+5511988887777'))).toBe('ignorada')
    expect(t.enviadas).toEqual([])
  })
  it('acha a loja mesmo com o número sem o 9 extra e responde com a IA', async () => {
    const t = deps()
    expect(await processarRecebida(t.d, msg('quanto tem de café?'))).toBe('respondida')
    expect(t.enviadas).toEqual(['resposta da IA'])
    expect(t.destinos).toEqual(['+552799990000']) // responde ao número que escreveu
  })
  it('reenvio da Meta (mesmo wa_id) não responde de novo', async () => {
    const t = deps({ repetida: true })
    expect(await processarRecebida(t.d, msg('oi'))).toBe('repetida')
    expect(t.enviadas).toEqual([])
  })
  it('"Sim!" confirma a pendência: o código grava, sem passar pela IA', async () => {
    const t = deps({ pendencia: pendencia() })
    expect(await processarRecebida(t.d, msg('Sim!'))).toBe('confirmada')
    expect(t.ajustes).toEqual([['L', 'p1', 15]])
    expect(t.perguntas()).toBe(0)
    expect(t.enviadas[0]).toContain('agora é *15*')
  })
  it('"não" cancela sem gravar', async () => {
    const t = deps({ pendencia: pendencia() })
    expect(await processarRecebida(t.d, msg('não'))).toBe('cancelada')
    expect(t.ajustes).toEqual([])
  })
  it('"sim" depois de 15 minutos não executa: a pergunta caducou', async () => {
    const t = deps({ pendencia: pendencia(20) })
    expect(await processarRecebida(t.d, msg('sim'))).toBe('respondida')
    expect(t.ajustes).toEqual([])
  })
  it('outra pergunta no lugar do "sim" descarta a pendência e segue a conversa', async () => {
    const t = deps({ pendencia: pendencia() })
    expect(await processarRecebida(t.d, msg('e o feijão?'))).toBe('respondida')
    expect(t.ajustes).toEqual([])
    expect(t.perguntas()).toBe(1)
  })
})
