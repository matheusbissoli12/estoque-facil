import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { chaves } from './useProdutos'

export type Movimentacao = {
  id: string
  tipo: 'entrada' | 'saida' | 'ajuste'
  quantidade: number
  origem: 'nfe' | 'manual' | 'venda_manual' | 'venda_integracao' | 'ajuste'
  created_at: string
  produto: string
}

/** Últimas movimentações da loja, para o feed do Painel. */
export function useMovimentacoes(lojaId: string, limite = 8) {
  return useQuery({
    queryKey: [...chaves.movimentacoes(lojaId), limite],
    queryFn: async (): Promise<Movimentacao[]> => {
      const { data, error } = await supabase
        .from('movimentacoes')
        .select('id, tipo, quantidade, origem, created_at, produtos(nome)')
        .eq('loja_id', lojaId)
        .order('created_at', { ascending: false })
        .limit(limite)
      if (error) throw error
      return (data ?? []).map((m) => {
        const r = m as unknown as Omit<Movimentacao, 'produto'> & { produtos: { nome: string } | null }
        return { ...r, quantidade: Number(r.quantidade), produto: r.produtos?.nome ?? 'Produto removido' }
      })
    },
  })
}
