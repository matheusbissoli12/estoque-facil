// @vitest-environment node
import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import {
  assinaturaMetaConfere,
  CloudApiProvider,
  dentroDaJanela,
  ErroWhatsApp,
  paraTemplate,
  textosRecebidos,
  variantesNumeroBR,
  type WhatsAppProvider,
} from '../functions/_shared/whatsapp.ts'
import { enviarFila, type MensagemFila } from '../functions/whatsapp-enviar/fila.ts'

function fetchFalso(respostas: { status: number; corpo: unknown }[]) {
  const chamadas: { url: string; corpo: Record<string, unknown> }[] = []
  const f = (async (url: string, init: RequestInit) => {
    chamadas.push({ url, corpo: JSON.parse(String(init.body)) })
    const r = respostas.shift() ?? { status: 200, corpo: { messages: [{ id: 'wamid.X' }] } }
    return new Response(JSON.stringify(r.corpo), { status: r.status })
  }) as unknown as typeof fetch
  return { f, chamadas }
}

describe('CloudApiProvider', () => {
  it('manda texto e template no formato da Cloud API', async () => {
    const { f, chamadas } = fetchFalso([])
    const p = new CloudApiProvider('tok', '123', 'v23.0', f)
    expect(await p.enviarTexto('+55 27 99999-0000', 'oi')).toEqual({ id: 'wamid.X' })
    await p.enviarTemplate('+5527999990000', 'alerta_estoque_baixo', ['Café\n500g', '9 un', '10', '11'])
    expect(chamadas[0].url).toBe('https://graph.facebook.com/v23.0/123/messages')
    expect(chamadas[0].corpo).toEqual({ messaging_product: 'whatsapp', recipient_type: 'individual', to: '+5527999990000', type: 'text', text: { preview_url: false, body: 'oi' } })
    expect(chamadas[1].corpo.to).toBe('+5527999990000')
    expect(chamadas[1].corpo.template).toEqual({
      name: 'alerta_estoque_baixo',
      language: { code: 'pt_BR' },
      components: [{ type: 'body', parameters: ['Café 500g', '9 un', '10', '11'].map((text) => ({ type: 'text', text })) }],
    })
  })

  it('classifica erros: fora da janela, transitório e definitivo', async () => {
    const { f } = fetchFalso([
      { status: 400, corpo: { error: { code: 131047, message: 'More than 24 hours have passed since the recipient last replied to the sender number.' } } },
      { status: 429, corpo: { error: { code: 130429, message: 'Rate limit' } } },
      { status: 400, corpo: { error: { code: 132001, message: 'Template does not exist' } } },
      { status: 400, corpo: { error: { code: 131048, message: 'Spam rate limit hit' } } },
      { status: 500, corpo: { error: { code: 131000, message: 'Something went wrong' } } },
    ])
    const p = new CloudApiProvider('tok', '123', 'v23.0', f)
    const erro = (pr: Promise<unknown>) => pr.then(() => null, (e: ErroWhatsApp) => e)
    expect(await erro(p.enviarTexto('+5527999990000', 'x'))).toMatchObject({ codigo: 131047, foraDaJanela: true, transitorio: false })
    expect(await erro(p.enviarTexto('+5527999990000', 'x'))).toMatchObject({ codigo: 130429, transitorio: true })
    expect(await erro(p.enviarTemplate('+5527999990000', 'x', []))).toMatchObject({ codigo: 132001, transitorio: false, message: 'Template does not exist' })
    // restrição por spam: repetir não resolve
    expect(await erro(p.enviarTexto('+5527999990000', 'x'))).toMatchObject({ codigo: 131048, transitorio: false })
    expect(await erro(p.enviarTexto('+5527999990000', 'x'))).toMatchObject({ codigo: 131000, transitorio: true })
  })
})

it('variáveis de template sem quebra de linha nem espaços longos', () => {
  expect(paraTemplate('a\n\nb\t c      d')).toBe('a b c d')
  expect(paraTemplate('')).toBe('-')
})

it('número brasileiro com e sem o 9 extra', () => {
  expect(variantesNumeroBR('+5527999990000')).toEqual(['+5527999990000', '+552799990000'])
  expect(variantesNumeroBR('552799990000')).toEqual(['+552799990000', '+5527999990000'])
  expect(variantesNumeroBR('+552733334444')).toEqual(['+552733334444'])
})

it('janela de 24h', () => {
  const agora = Date.parse('2026-12-06T12:00:00Z')
  expect(dentroDaJanela('2026-12-05T12:30:00Z', agora)).toBe(true)
  expect(dentroDaJanela('2026-12-05T11:30:00Z', agora)).toBe(false)
  expect(dentroDaJanela(null, agora)).toBe(false)
})

it('assinatura X-Hub-Signature-256 da Meta', async () => {
  const corpo = '{"object":"whatsapp_business_account"}'
  const sig = 'sha256=' + createHmac('sha256', 'app-secret').update(corpo).digest('hex')
  expect(await assinaturaMetaConfere(corpo, sig, 'app-secret')).toBe(true)
  expect(await assinaturaMetaConfere(corpo, sig, 'outro')).toBe(false)
  expect(await assinaturaMetaConfere(corpo, sig.slice(7), 'app-secret')).toBe(false)
})

it('extrai só as mensagens de texto (e respostas de botão) do webhook', () => {
  const corpo = { object: 'whatsapp_business_account', entry: [{ changes: [{ field: 'messages', value: {
    messages: [
      { from: '5527999990000', id: 'wamid.1', timestamp: '1765022400', type: 'text', text: { body: ' Quanto tem de café? ' } },
      { from: '5527999990000', id: 'wamid.2', timestamp: '1765022401', type: 'image', image: {} },
      { from: '5527999990000', id: 'wamid.3', timestamp: '1765022402', type: 'button', button: { text: 'Sim' } },
    ],
    statuses: [{ id: 'wamid.0', status: 'delivered' }],
  } }] }] }
  expect(textosRecebidos(corpo)).toEqual([
    { de: '+5527999990000', usuario: null, id: 'wamid.1', texto: 'Quanto tem de café?', quando: '2025-12-06T12:00:00.000Z' },
    { de: '+5527999990000', usuario: null, id: 'wamid.3', texto: 'Sim', quando: '2025-12-06T12:00:02.000Z' },
  ])
  expect(textosRecebidos({ entry: [{ changes: [{ value: { statuses: [{}] } }] }] })).toEqual([])
})

it('usuário com nome de usuário: sem número, identificado pelo ID (from_user_id)', () => {
  const comId = { entry: [{ changes: [{ value: {
    contacts: [{ wa_id: '5527999990000', user_id: 'BR.13491208655302741918' }],
    messages: [{ from: '5527999990000', from_user_id: 'BR.13491208655302741918', id: 'wamid.4', timestamp: '1765022400', type: 'text', text: { body: 'oi' } }],
  } }] }] }
  expect(textosRecebidos(comId)[0]).toMatchObject({ de: '+5527999990000', usuario: 'BR.13491208655302741918' })

  const semNumero = { entry: [{ changes: [{ value: {
    contacts: [{ user_id: 'BR.13491208655302741918', profile: { username: '@dono' } }],
    messages: [{ id: 'wamid.5', timestamp: '1765022400', type: 'text', text: { body: 'oi' } }],
  } }] }] }
  expect(textosRecebidos(semNumero)).toEqual([
    { de: null, usuario: 'BR.13491208655302741918', id: 'wamid.5', texto: 'oi', quando: '2025-12-06T12:00:00.000Z' },
  ])

  const semNada = { entry: [{ changes: [{ value: { messages: [{ id: 'wamid.6', type: 'text', text: { body: 'oi' } }] } }] }] }
  expect(textosRecebidos(semNada)).toEqual([])
})

it('ID de usuário vai no campo recipient; número vai no to', async () => {
  const { destinatario, ehUsuarioWhatsApp } = await import('../functions/_shared/whatsapp.ts')
  expect(destinatario('BR.13491208655302741918')).toEqual({ recipient: 'BR.13491208655302741918' })
  expect(destinatario('US.ENT.11815799212886844830')).toEqual({ recipient: 'US.ENT.11815799212886844830' })
  expect(destinatario('+55 27 99999-0000')).toEqual({ to: '+5527999990000' })
  expect(ehUsuarioWhatsApp('5527999990000')).toBe(false)

  const { f, chamadas } = fetchFalso([])
  await new CloudApiProvider('tok', '123', 'v26.0', f).enviarTexto('BR.13491208655302741918', 'oi')
  expect(chamadas[0].corpo).toMatchObject({ recipient: 'BR.13491208655302741918', type: 'text' })
  expect(chamadas[0].corpo).not.toHaveProperty('to')
})

describe('enviarFila', () => {
  const msg = (p: Partial<MensagemFila> = {}): MensagemFila => ({
    id: 'm1', loja_id: 'L', texto: 'texto completo', template: 'alerta_estoque_baixo', parametros: ['Café', '9 un', '10', '11'], tentativas: 1, ...p,
  })
  function deps(opts: { mensagens: MensagemFila[]; ultima?: string | null; dono?: string | null; provider?: Partial<WhatsAppProvider> }) {
    const marcados: Record<string, unknown>[] = []
    const enviados: string[] = []
    const provider: WhatsAppProvider = {
      enviarTexto: async (_p, t) => (enviados.push(`texto:${t}`), { id: 'w1' }),
      enviarTemplate: async (_p, n) => (enviados.push(`template:${n}`), { id: 'w2' }),
      ...opts.provider,
    }
    return {
      marcados, enviados,
      d: {
        provider,
        pegarPendentes: async () => opts.mensagens,
        numeroDoDono: async () => (opts.dono === undefined ? '+5527999990000' : opts.dono),
        ultimaRecebida: async () => opts.ultima ?? null,
        marcar: async (id: string, c: Record<string, unknown>) => void marcados.push({ id, ...c }),
      },
    }
  }

  it('dentro da janela manda o texto completo', async () => {
    const t = deps({ mensagens: [msg()], ultima: new Date().toISOString() })
    expect(await enviarFila(t.d)).toEqual({ enviadas: 1, erros: 0, reagendadas: 0 })
    expect(t.enviados).toEqual(['texto:texto completo'])
    expect(t.marcados[0]).toMatchObject({ id: 'm1', status: 'enviada', wa_id: 'w1' })
  })
  it('fora da janela manda o template', async () => {
    const t = deps({ mensagens: [msg()], ultima: null })
    await enviarFila(t.d)
    expect(t.enviados).toEqual(['template:alerta_estoque_baixo'])
  })
  it('texto recusado por janela cai no template na hora', async () => {
    const t = deps({ mensagens: [msg()], ultima: new Date().toISOString(), provider: {
      enviarTexto: async () => { throw new ErroWhatsApp('Re-engagement', 131047, true, false) },
    } })
    await enviarFila(t.d)
    expect(t.enviados).toEqual(['template:alerta_estoque_baixo'])
    expect(t.marcados[0]).toMatchObject({ status: 'enviada' })
  })
  it('fora da janela sem template vira erro explicado', async () => {
    const t = deps({ mensagens: [msg({ template: null })], ultima: null })
    expect(await enviarFila(t.d)).toMatchObject({ erros: 1 })
    expect(t.marcados[0]).toMatchObject({ status: 'erro', erro: expect.stringContaining('template') })
  })
  it('erro transitório volta para a fila até 3 tentativas', async () => {
    const falha = { enviarTemplate: async () => { throw new ErroWhatsApp('Rate limit', 130429, false, true) } }
    const t1 = deps({ mensagens: [msg({ tentativas: 1 })], provider: falha })
    expect(await enviarFila(t1.d)).toMatchObject({ reagendadas: 1 })
    expect(t1.marcados[0]).toMatchObject({ status: 'pendente' })
    const t3 = deps({ mensagens: [msg({ tentativas: 3 })], provider: falha })
    expect(await enviarFila(t3.d)).toMatchObject({ erros: 1 })
  })
  it('loja sem número do dono', async () => {
    const t = deps({ mensagens: [msg()], dono: null })
    await enviarFila(t.d)
    expect(t.marcados[0]).toMatchObject({ status: 'erro', erro: 'Loja sem WhatsApp do dono cadastrado.' })
  })
})

describe('resumo diário', async () => {
  const { montarResumo, ontemBrasilia } = await import('../functions/resumo-diario/resumo.ts')
  it('texto e variáveis do template', () => {
    const r = montarResumo('sexta-feira, 05/12', { total: 103.47, vendas: 4, mais_vendidos: [{ nome: 'Café 500g', quantidade: 3, valor: 56.7 }] }, [
      { id: 'p', nome: 'Feijão carioca 1kg', sku: 'FEI', unidade: 'UN', quantidade: 6, minimo: 8, situacao: 'abaixo_do_minimo', sugestao: 10 },
    ])
    expect(r.texto).toContain('Vendas: *R$ 103,47* em 4 vendas')
    expect(r.texto).toContain('• *Feijão carioca 1kg*: 6 un (mín 8)')
    expect(r.parametros).toEqual(['sexta-feira, 05/12', 'R$ 103,47', '4', 'Feijão carioca 1kg (6)'])
  })
  it('dia sem venda e sem críticos', () => {
    const r = montarResumo('domingo, 07/12', { total: 0, vendas: 0, mais_vendidos: [] }, [])
    expect(r.texto).toContain('Nenhuma venda registrada.')
    expect(r.texto).toContain('Nenhum produto no mínimo.')
    expect(r.parametros[3]).toBe('nenhum')
  })
  it('ontem no horário de Brasília (às 8h de Brasília = 11h UTC)', () => {
    expect(ontemBrasilia(new Date('2026-12-06T11:00:00Z'))).toMatchObject({
      inicioIso: '2026-12-05T03:00:00.000Z', fimIso: '2026-12-06T03:00:00.000Z', rotulo: 'sábado, 05/12',
    })
  })
})
