import { ORIGENS, type Origem, type PedidoNormalizado } from '../tipos.ts'

/**
 * Formato genérico (PDV, sistema próprio, automações):
 * { loja_id, origem, pedido_id, data?, status?, itens: [{ sku, quantidade, preco }] }
 * status aceita pago/concluido/paid (padrão), cancelado/cancelled, pendente/pending.
 */
export function normalizarGenerico(corpo: unknown): { ok: true; pedido: PedidoNormalizado } | { ok: false; erro: string } {
  if (!corpo || typeof corpo !== 'object') return { ok: false, erro: 'Corpo deve ser um objeto JSON.' }
  const c = corpo as Record<string, unknown>

  const loja_id = typeof c.loja_id === 'string' ? c.loja_id.trim() : ''
  if (!/^[0-9a-f-]{36}$/i.test(loja_id)) return { ok: false, erro: 'loja_id ausente ou inválido.' }

  const origem = (typeof c.origem === 'string' ? c.origem : 'pdv').toLowerCase() as Origem
  if (!ORIGENS.includes(origem)) return { ok: false, erro: `origem deve ser uma de: ${ORIGENS.join(', ')}.` }

  const pedido_id = typeof c.pedido_id === 'number' ? String(c.pedido_id) : typeof c.pedido_id === 'string' ? c.pedido_id.trim() : ''
  if (!pedido_id) return { ok: false, erro: 'pedido_id é obrigatório (é ele que evita baixar o mesmo pedido duas vezes).' }

  const s = (typeof c.status === 'string' ? c.status : 'pago').toLowerCase()
  const status = ['cancelado', 'cancelada', 'cancelled', 'canceled'].includes(s)
    ? 'cancelado'
    : ['pendente', 'pending'].includes(s)
      ? 'pendente'
      : ['pago', 'paga', 'concluido', 'concluida', 'paid', 'completed'].includes(s)
        ? 'pago'
        : null
  if (!status) return { ok: false, erro: 'status deve ser pago, cancelado ou pendente.' }

  let data: string | undefined
  if (c.data !== undefined && c.data !== null && c.data !== '') {
    if (typeof c.data !== 'string' || Number.isNaN(Date.parse(c.data))) return { ok: false, erro: 'data deve estar em ISO 8601.' }
    data = c.data
  }

  const brutos = Array.isArray(c.itens) ? c.itens : null
  if (status === 'pago' && (!brutos || brutos.length === 0)) return { ok: false, erro: 'itens é obrigatório para pedido pago.' }
  const itens: PedidoNormalizado['itens'] = []
  for (const [i, bruto] of (brutos ?? []).entries()) {
    const it = (bruto ?? {}) as Record<string, unknown>
    const sku = typeof it.sku === 'string' || typeof it.sku === 'number' ? String(it.sku).trim() : ''
    const quantidade = Number(it.quantidade ?? it.qtd)
    const preco = Number(it.preco ?? 0)
    if (!sku) return { ok: false, erro: `itens[${i}].sku é obrigatório.` }
    if (!(quantidade > 0)) return { ok: false, erro: `itens[${i}].quantidade deve ser maior que zero.` }
    if (!(preco >= 0)) return { ok: false, erro: `itens[${i}].preco inválido.` }
    itens.push({ sku, quantidade, preco })
  }

  return { ok: true, pedido: { loja_id, origem, pedido_id, data, status, itens } }
}

/** Comparação em tempo constante (não vaza, pelo tempo de resposta, quantos caracteres batem). */
export function segredoConfere(recebido: string | null, esperado: string): boolean {
  if (!recebido || recebido.length !== esperado.length) return false
  let dif = 0
  for (let i = 0; i < esperado.length; i++) dif |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i)
  return dif === 0
}
