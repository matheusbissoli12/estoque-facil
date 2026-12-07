// Regras para "tentar de novo" um pedido que não foi lançado. Sem dependências de Deno.
import type { PedidoNormalizado } from './tipos.ts'

export type LogParaReprocessar = {
  loja_id: string
  resultado: string
  detalhes: { pedido?: PedidoNormalizado; reprocessado_em?: string } | null
}

/**
 * Só pedidos com erro, que guardaram o pedido no log e ainda não foram reprocessados com
 * sucesso. O pedido precisa ser da mesma loja do log — a loja vem do log (lido com o RLS
 * do usuário), nunca do corpo da requisição.
 */
export function pedidoParaReprocessar(log: LogParaReprocessar): { ok: true; pedido: PedidoNormalizado } | { ok: false; erro: string } {
  if (log.resultado !== 'erro') return { ok: false, erro: 'Só pedidos que não foram lançados podem ser reprocessados.' }
  if (log.detalhes?.reprocessado_em) return { ok: false, erro: 'Este pedido já foi reprocessado.' }
  const pedido = log.detalhes?.pedido
  if (!pedido || !Array.isArray(pedido.itens)) return { ok: false, erro: 'Este registro não guardou o pedido; peça para a plataforma reenviar.' }
  if (pedido.loja_id !== log.loja_id) return { ok: false, erro: 'Pedido de outra loja.' }
  return { ok: true, pedido }
}
