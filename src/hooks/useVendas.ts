import { useQuery } from '@tanstack/react-query'
import { inicioDoDia } from '@/lib/format'
import { supabase } from '@/lib/supabase'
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
