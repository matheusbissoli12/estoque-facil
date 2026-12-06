import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { inicioDoDia } from '@/lib/format'
import { supabase } from '@/lib/supabase'
import { DIAS_PERIODO, itensParaRegistro, type ItemCarrinho, type Periodo } from '@/lib/vendas'
import { chaves } from './useProdutos'

/** Total e número de vendas concluídas hoje (horário de Brasília). */
export function useVendasHoje(lojaId: string) {
  return useQuery({
    queryKey: [...chaves.vendas(lojaId), 'hoje'],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('vendas')
        .select('total')
        .eq('loja_id', lojaId)
        .eq('status', 'concluida')
        .gte('vendida_em', inicioDoDia())
      if (error) throw error
      const totais = (data ?? []).map((v) => Number(v.total))
      return { total: totais.reduce((a, b) => a + b, 0), quantidade: totais.length }
    },
  })
}

export type Venda = {
  id: string
  origem: string
  pedido_externo: string | null
  total: number
  status: 'concluida' | 'cancelada'
  vendida_em: string
  itens: { quantidade: number; preco: number; produto: string; unidade: string }[]
}

/** Limite de vendas carregadas por período — suficiente para loja pequena; acima disso, paginar. */
export const LIMITE_HISTORICO = 300

/** Histórico do período (hoje, 7 ou 30 dias, contados no horário de Brasília). */
export function useVendasPeriodo(lojaId: string, periodo: Periodo) {
  return useQuery({
    queryKey: [...chaves.vendas(lojaId), 'periodo', periodo],
    queryFn: async (): Promise<Venda[]> => {
      const desde = inicioDoDia(new Date(Date.now() - (DIAS_PERIODO[periodo] - 1) * 86_400_000))
      const { data, error } = await supabase
        .from('vendas')
        .select('id, origem, pedido_externo, total, status, vendida_em, venda_itens(quantidade, preco_unitario, produtos(nome, unidade))')
        .eq('loja_id', lojaId)
        .gte('vendida_em', desde)
        .order('vendida_em', { ascending: false })
        .limit(LIMITE_HISTORICO)
      if (error) throw error
      type Linha = Omit<Venda, 'itens'> & {
        venda_itens: { quantidade: number; preco_unitario: number; produtos: { nome: string; unidade: string } | null }[]
      }
      return ((data ?? []) as unknown as Linha[]).map(({ venda_itens, ...v }) => ({
        ...v,
        total: Number(v.total),
        itens: venda_itens.map((i) => ({
          quantidade: Number(i.quantidade),
          preco: Number(i.preco_unitario),
          produto: i.produtos?.nome ?? 'Produto removido',
          unidade: i.produtos?.unidade ?? 'UN',
        })),
      }))
    },
  })
}

function useInvalidarVendas(lojaId: string) {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: chaves.vendas(lojaId) })
    qc.invalidateQueries({ queryKey: chaves.produtos(lojaId) })
    qc.invalidateQueries({ queryKey: chaves.movimentacoes(lojaId) })
  }
}

/** Venda manual: registrar_venda baixa o estoque de todos os itens numa transação. */
export function useRegistrarVenda(lojaId: string) {
  const invalidar = useInvalidarVendas(lojaId)
  return useMutation({
    mutationFn: async (carrinho: ItemCarrinho[]) => {
      const { data, error } = await supabase.rpc('registrar_venda', {
        p_loja: lojaId,
        p_origem: 'manual',
        p_itens: itensParaRegistro(carrinho),
      })
      if (error) throw error
      return data as string
    },
    onSettled: invalidar,
  })
}

/** Cancela a venda e devolve os itens ao estoque (cancelar_venda). */
export function useCancelarVenda(lojaId: string) {
  const invalidar = useInvalidarVendas(lojaId)
  return useMutation({
    mutationFn: async (vendaId: string) => {
      const { error } = await supabase.rpc('cancelar_venda', { p_venda: vendaId })
      if (error) throw error
    },
    onSettled: invalidar,
  })
}
