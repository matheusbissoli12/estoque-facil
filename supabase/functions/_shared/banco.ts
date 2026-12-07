import type { SupabaseClient } from 'jsr:@supabase/supabase-js@2'
import type { Banco, Origem, PedidoNormalizado, Resposta } from '../webhook-venda/tipos.ts'

/** Implementação do Banco do núcleo com o cliente service role. */
export function bancoSupabase(db: SupabaseClient): Banco {
  return {
    async produtosPorSku(lojaId, skus) {
      if (!skus.length) return []
      // SKU sem diferenciar maiúscula. Loja pequena tem poucos produtos: busca os SKUs
      // ativos e compara aqui (evita escapar SKU com vírgula/parêntese no filtro do PostgREST).
      const { data, error } = await db.from('produtos').select('id, sku').eq('loja_id', lojaId).eq('ativo', true)
      if (error) throw error
      const pedidos = new Set(skus.map((s) => s.toLowerCase()))
      return (data ?? []).filter((p) => pedidos.has(String(p.sku).toLowerCase()))
    },
    async vendaDoPedido(lojaId, origem, pedidoId) {
      const { data, error } = await db
        .from('vendas')
        .select('id, status')
        .eq('loja_id', lojaId)
        .eq('origem', origem)
        .eq('pedido_externo', pedidoId)
        .maybeSingle()
      if (error) throw error
      return data
    },
    async registrarVenda(lojaId, origem, itens, pedidoId, data) {
      const { data: id, error } = await db.rpc('registrar_venda', {
        p_loja: lojaId,
        p_origem: origem,
        p_itens: itens,
        p_pedido_externo: pedidoId,
        ...(data ? { p_data: data } : {}),
      })
      if (error) throw new Error(error.message)
      return id as string
    },
    async cancelarVenda(vendaId) {
      const { data, error } = await db.rpc('cancelar_venda', { p_venda: vendaId })
      if (error) throw new Error(error.message)
      return Boolean(data)
    },
  }
}

/**
 * Pedido que não foi lançado (erro) guarda o pedido normalizado no log, para o lojista
 * poder "tentar de novo" depois de corrigir o SKU ou o estoque (webhook-reprocessar).
 */
export function detalhesDoLog(pedido: Pick<PedidoNormalizado, 'pedido_id' | 'numero'> | null, r: Resposta) {
  const completo = pedido && 'itens' in pedido ? (pedido as PedidoNormalizado) : null
  if (r.resultado === 'erro' && completo) return { ...(r.detalhes ?? {}), pedido: completo }
  return r.detalhes ?? null
}

/** Grava o resultado no webhook_logs (aparece na tela Integrações) e marca o último evento. */
export async function registrarLog(
  db: SupabaseClient,
  integracaoId: string | null,
  lojaId: string,
  plataforma: Origem,
  pedido: Pick<PedidoNormalizado, 'pedido_id' | 'numero'> | null,
  r: Resposta,
) {
  const { error } = await db.from('webhook_logs').insert({
    loja_id: lojaId,
    integracao_id: integracaoId,
    plataforma,
    pedido_externo: pedido ? (pedido.numero ? `${pedido.numero} (${pedido.pedido_id})` : pedido.pedido_id) : null,
    resultado: r.resultado,
    mensagem: r.mensagem,
    detalhes: detalhesDoLog(pedido, r),
  })
  if (error) console.error('webhook_logs', error.message)
  if (integracaoId) await db.from('integracoes').update({ ultimo_evento_em: new Date().toISOString() }).eq('id', integracaoId)
}
