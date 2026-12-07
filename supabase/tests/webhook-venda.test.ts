// @vitest-environment node
import { createHmac } from 'node:crypto'
import { describe, expect, it } from 'vitest'
import { normalizarGenerico, segredoConfere } from '../functions/webhook-venda/adapters/generico.ts'
import { assinaturaConfere, lerAviso, pedidoDaNuvemshop } from '../functions/webhook-venda/adapters/nuvemshop.ts'
import { processarPedido } from '../functions/webhook-venda/nucleo.ts'
import type { Banco, PedidoNormalizado } from '../functions/webhook-venda/tipos.ts'

const LOJA = '00000000-0000-4000-8000-000000000001'

/** Banco em memória: produtos, vendas por pedido, chamadas registradas. */
function bancoFalso(opts: { estoque?: Record<string, number> } = {}) {
  const estoque = { ...(opts.estoque ?? { 'CAF-500': 10, 'LEI-1L': 5 }) }
  const produtos = Object.keys(estoque).map((sku, i) => ({ id: `p${i}`, sku }))
  const vendas = new Map<string, { id: string; status: string; itens: { produto_id: string; quantidade: number; preco: number }[] }>()
  const banco: Banco = {
    produtosPorSku: async (_l, skus) => produtos.filter((p) => skus.some((s) => s.toLowerCase() === p.sku.toLowerCase())),
    vendaDoPedido: async (_l, origem, pedido) => vendas.get(`${origem}:${pedido}`) ?? null,
    registrarVenda: async (_l, origem, itens, pedido) => {
      for (const it of itens) {
        const sku = produtos.find((p) => p.id === it.produto_id)!.sku
        if (estoque[sku] < it.quantidade) throw new Error(`Só há ${estoque[sku]} un de ${sku} em estoque`)
      }
      for (const it of itens) estoque[produtos.find((p) => p.id === it.produto_id)!.sku] -= it.quantidade
      const id = `v${vendas.size + 1}`
      vendas.set(`${origem}:${pedido}`, { id, status: 'concluida', itens })
      return id
    },
    cancelarVenda: async (id) => {
      const v = [...vendas.values()].find((x) => x.id === id)!
      if (v.status === 'cancelada') return false
      for (const it of v.itens) estoque[produtos.find((p) => p.id === it.produto_id)!.sku] += it.quantidade
      v.status = 'cancelada'
      return true
    },
  }
  return { banco, estoque, vendas }
}

const pedido = (p: Partial<PedidoNormalizado> = {}): PedidoNormalizado => ({
  loja_id: LOJA, origem: 'pdv', pedido_id: '1001', status: 'pago',
  itens: [{ sku: 'CAF-500', quantidade: 2, preco: 18.9 }], ...p,
})

describe('processarPedido', () => {
  it('pedido pago baixa o estoque; reenvio não baixa de novo (regra 3)', async () => {
    const { banco, estoque } = bancoFalso()
    expect(await processarPedido(banco, pedido())).toMatchObject({ http: 200, resultado: 'registrada' })
    expect(await processarPedido(banco, pedido())).toMatchObject({ http: 200, resultado: 'duplicada' })
    expect(estoque['CAF-500']).toBe(8)
  })

  it('SKU desconhecido: 422, nada é baixado e a mensagem lista os SKUs', async () => {
    const { banco, estoque, vendas } = bancoFalso()
    const r = await processarPedido(banco, pedido({ itens: [
      { sku: 'CAF-500', quantidade: 1, preco: 18.9 }, { sku: 'NAO-EXISTE', quantidade: 1, preco: 5 }, { sku: '', quantidade: 1, preco: 1 },
    ] }))
    expect(r).toMatchObject({ http: 422, resultado: 'erro', detalhes: { skus_desconhecidos: ['NAO-EXISTE', ''] } })
    expect(r.mensagem).toContain('NAO-EXISTE, (sem SKU)')
    expect(estoque['CAF-500']).toBe(10)
    expect(vendas.size).toBe(0)
  })

  it('SKU sem diferenciar maiúscula e linhas repetidas somam com preço médio', async () => {
    const { banco, vendas, estoque } = bancoFalso()
    await processarPedido(banco, pedido({ itens: [
      { sku: 'caf-500', quantidade: 1, preco: 20 }, { sku: 'CAF-500', quantidade: 1, preco: 18 },
    ] }))
    expect(estoque['CAF-500']).toBe(8)
    expect([...vendas.values()][0].itens).toEqual([{ produto_id: 'p0', quantidade: 2, preco: 19 }])
  })

  it('estoque insuficiente vira 409 com a mensagem do banco', async () => {
    const { banco } = bancoFalso()
    const r = await processarPedido(banco, pedido({ itens: [{ sku: 'LEI-1L', quantidade: 6, preco: 5 }] }))
    expect(r).toMatchObject({ http: 409, resultado: 'erro' })
    expect(r.mensagem).toContain('Só há 5 un de LEI-1L em estoque')
  })

  it('cancelamento devolve uma vez; cancelamento de pedido não lançado é ignorado', async () => {
    const { banco, estoque } = bancoFalso()
    await processarPedido(banco, pedido())
    expect(await processarPedido(banco, pedido({ status: 'cancelado' }))).toMatchObject({ resultado: 'cancelada' })
    expect(await processarPedido(banco, pedido({ status: 'cancelado' }))).toMatchObject({ resultado: 'duplicada' })
    expect(estoque['CAF-500']).toBe(10)
    expect(await processarPedido(banco, pedido({ pedido_id: 'outro', status: 'cancelado' }))).toMatchObject({ http: 200, resultado: 'ignorada' })
  })

  it('pedido pendente não baixa', async () => {
    const { banco, estoque } = bancoFalso()
    expect(await processarPedido(banco, pedido({ status: 'pendente' }))).toMatchObject({ http: 200, resultado: 'ignorada' })
    expect(estoque['CAF-500']).toBe(10)
  })
})

describe('formato genérico', () => {
  const ok = { loja_id: LOJA, origem: 'pdv', pedido_id: 77, itens: [{ sku: 'CAF-500', quantidade: '2', preco: 18.9 }] }
  it('normaliza com padrões (status pago, pedido_id numérico, quantidade em texto)', () => {
    expect(normalizarGenerico(ok)).toEqual({ ok: true, pedido: {
      loja_id: LOJA, origem: 'pdv', pedido_id: '77', data: undefined, status: 'pago',
      itens: [{ sku: 'CAF-500', quantidade: 2, preco: 18.9 }],
    } })
    expect(normalizarGenerico({ ...ok, status: 'cancelled', itens: undefined })).toMatchObject({ ok: true, pedido: { status: 'cancelado', itens: [] } })
  })
  it.each([
    [{ ...ok, loja_id: 'x' }, 'loja_id'],
    [{ ...ok, origem: 'mercadolivre' }, 'origem'],
    [{ ...ok, pedido_id: '' }, 'pedido_id'],
    [{ ...ok, status: 'talvez' }, 'status'],
    [{ ...ok, data: 'ontem' }, 'data'],
    [{ ...ok, itens: [] }, 'itens'],
    [{ ...ok, itens: [{ sku: 'A', quantidade: 0 }] }, 'quantidade'],
    ['texto', 'objeto'],
  ])('recusa corpo inválido (%#)', (corpo, campo) => {
    const r = normalizarGenerico(corpo)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.erro).toContain(campo)
  })
  it('segredo em tempo constante', () => {
    expect(segredoConfere('abc', 'abc')).toBe(true)
    expect(segredoConfere('abd', 'abc')).toBe(false)
    expect(segredoConfere(null, 'abc')).toBe(false)
    expect(segredoConfere('ab', 'abc')).toBe(false)
  })
})

describe('Nuvemshop', () => {
  it('confere a assinatura HMAC-SHA256 (hex) do corpo cru', async () => {
    const corpo = '{"store_id":123,"event":"order/paid","id":871254203}'
    const assinatura = createHmac('sha256', 'segredo-do-app').update(corpo).digest('hex')
    expect(await assinaturaConfere(corpo, assinatura, 'segredo-do-app')).toBe(true)
    expect(await assinaturaConfere(corpo, assinatura.toUpperCase(), 'segredo-do-app')).toBe(true)
    expect(await assinaturaConfere(corpo + ' ', assinatura, 'segredo-do-app')).toBe(false)
    expect(await assinaturaConfere(corpo, assinatura, 'outro')).toBe(false)
    expect(await assinaturaConfere(corpo, null, 'segredo-do-app')).toBe(false)
  })

  it('lê o aviso com store_id numérico ou texto', () => {
    expect(lerAviso({ store_id: 123, event: 'order/paid', id: 871254203 })).toEqual({ store_id: '123', event: 'order/paid', id: '871254203' })
    expect(lerAviso({ event: 'order/paid' })).toBeNull()
  })

  const base = {
    id: 871254203, number: 1234, status: 'open', payment_status: 'paid',
    created_at: '2026-12-05T12:00:00+0000', paid_at: '2026-12-05T12:05:00+0000', cancelled_at: null,
    products: [{ sku: 'CAF-500', quantity: '2', price: '18.90' }, { sku: null, quantity: 1, price: '5.00' }],
  }
  it('pedido pago vira pedido normalizado (quantidade e preço em texto)', () => {
    expect(pedidoDaNuvemshop(LOJA, base)).toEqual({
      loja_id: LOJA, origem: 'nuvemshop', pedido_id: '871254203', numero: '1234',
      data: '2026-12-05T12:05:00+0000', status: 'pago',
      itens: [{ sku: 'CAF-500', quantidade: 2, preco: 18.9 }, { sku: '', quantidade: 1, preco: 5 }],
    })
  })
  it.each([
    [{ status: 'cancelled' }, 'cancelado'],
    [{ cancelled_at: '2026-12-05T13:00:00+0000' }, 'cancelado'],
    [{ payment_status: 'refunded' }, 'cancelado'],
    [{ payment_status: 'voided' }, 'cancelado'],
    [{ payment_status: 'pending', paid_at: null }, 'pendente'],
    [{ payment_status: 'authorized' }, 'pendente'],
  ])('estado atual decide (%o → %s), não o nome do evento', (mudanca, status) => {
    expect(pedidoDaNuvemshop(LOJA, { ...base, ...mudanca }).status).toBe(status)
  })
})

describe('tentar de novo (webhook-reprocessar)', async () => {
  const { detalhesDoLog } = await import('../functions/_shared/banco.ts')
  const { pedidoParaReprocessar } = await import('../functions/webhook-venda/reprocessar.ts')
  const p = pedido({ itens: [{ sku: 'NAO-EXISTE', quantidade: 1, preco: 5 }] })

  it('só o erro guarda o pedido completo no log', () => {
    expect(detalhesDoLog(p, { http: 422, resultado: 'erro', mensagem: 'x', detalhes: { skus_desconhecidos: ['NAO-EXISTE'] } }))
      .toEqual({ skus_desconhecidos: ['NAO-EXISTE'], pedido: p })
    expect(detalhesDoLog(p, { http: 200, resultado: 'registrada', mensagem: 'x', detalhes: { venda_id: 'v1' } })).toEqual({ venda_id: 'v1' })
    expect(detalhesDoLog({ pedido_id: '1' }, { http: 502, resultado: 'erro', mensagem: 'x' })).toBeNull()
  })

  it('reprocessa só erro com pedido guardado, da mesma loja, uma vez', () => {
    const log = { loja_id: LOJA, resultado: 'erro', detalhes: { pedido: p } }
    expect(pedidoParaReprocessar(log)).toEqual({ ok: true, pedido: p })
    expect(pedidoParaReprocessar({ ...log, resultado: 'registrada' })).toMatchObject({ ok: false })
    expect(pedidoParaReprocessar({ ...log, detalhes: null })).toMatchObject({ ok: false, erro: expect.stringContaining('reenviar') })
    expect(pedidoParaReprocessar({ ...log, loja_id: 'outra' })).toMatchObject({ ok: false, erro: 'Pedido de outra loja.' })
    expect(pedidoParaReprocessar({ ...log, detalhes: { pedido: p, reprocessado_em: '2026-12-07' } })).toMatchObject({ ok: false })
  })

  it('depois de cadastrar o SKU, o mesmo pedido entra', async () => {
    const { banco, estoque } = bancoFalso({ estoque: { 'CAF-500': 10 } })
    const pedidoErro = pedido({ itens: [{ sku: 'LEI-1L', quantidade: 2, preco: 5 }] })
    expect(await processarPedido(banco, pedidoErro)).toMatchObject({ http: 422 })
    const { banco: corrigido, estoque: e2 } = bancoFalso({ estoque: { 'CAF-500': 10, 'LEI-1L': 5 } })
    expect(await processarPedido(corrigido, pedidoErro)).toMatchObject({ resultado: 'registrada' })
    expect(e2['LEI-1L']).toBe(3)
    expect(estoque['CAF-500']).toBe(10)
  })
})
