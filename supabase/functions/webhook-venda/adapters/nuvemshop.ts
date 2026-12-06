import type { PedidoNormalizado } from '../tipos.ts'

/**
 * Nuvemshop: o webhook traz só { store_id, event, id }, assinado com HMAC-SHA256
 * do corpo cru usando o client secret do app (cabeçalho x-linkedstore-hmac-sha256,
 * hex). O pedido em si vem da API (GET /orders/{id}).
 * Os avisos podem chegar repetidos e fora de ordem, então a decisão usa o estado
 * ATUAL do pedido, não o nome do evento.
 */

export type AvisoNuvemshop = { store_id: string; event: string; id: string }

export function lerAviso(corpo: unknown): AvisoNuvemshop | null {
  if (!corpo || typeof corpo !== 'object') return null
  const c = corpo as Record<string, unknown>
  const store_id = c.store_id != null ? String(c.store_id) : ''
  const id = c.id != null ? String(c.id) : ''
  const event = typeof c.event === 'string' ? c.event : ''
  if (!store_id || !id || !event) return null
  return { store_id, event, id }
}

/** Eventos assinados ao conectar a loja. */
export const EVENTOS_NUVEMSHOP = ['order/paid', 'order/cancelled'] as const

export async function assinaturaConfere(corpoCru: string, assinatura: string | null, segredo: string): Promise<boolean> {
  if (!assinatura || !segredo) return false
  const chave = await crypto.subtle.importKey('raw', new TextEncoder().encode(segredo), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
  const mac = new Uint8Array(await crypto.subtle.sign('HMAC', chave, new TextEncoder().encode(corpoCru)))
  const esperado = Array.from(mac, (b) => b.toString(16).padStart(2, '0')).join('')
  const recebido = assinatura.trim().toLowerCase()
  if (recebido.length !== esperado.length) return false
  let dif = 0
  for (let i = 0; i < esperado.length; i++) dif |= recebido.charCodeAt(i) ^ esperado.charCodeAt(i)
  return dif === 0
}

type PedidoApi = {
  id: number | string
  number?: number | string
  status?: string
  payment_status?: string
  created_at?: string
  paid_at?: string | null
  cancelled_at?: string | null
  products?: { sku?: string | null; quantity?: number | string; price?: number | string; name?: string }[]
}

/** Converte o pedido da API da Nuvemshop no formato normalizado. */
export function pedidoDaNuvemshop(lojaId: string, o: PedidoApi): PedidoNormalizado {
  const pagamento = (o.payment_status ?? '').toLowerCase()
  const status =
    o.status === 'cancelled' || o.cancelled_at || pagamento === 'voided' || pagamento === 'refunded'
      ? 'cancelado'
      : pagamento === 'paid'
        ? 'pago'
        : 'pendente'
  return {
    loja_id: lojaId,
    origem: 'nuvemshop',
    pedido_id: String(o.id),
    numero: o.number != null ? String(o.number) : undefined,
    data: o.paid_at || o.created_at || undefined,
    status,
    itens: (o.products ?? []).map((p) => ({
      sku: (p.sku ?? '').trim(),
      quantidade: Number(p.quantity ?? 0),
      preco: Number(p.price ?? 0),
    })),
  }
}
