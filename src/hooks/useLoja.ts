import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from './useAuth'

export type Loja = {
  id: string
  nome: string
  cnpj: string | null
  whatsapp_dono: string | null
  alerta_ativo: boolean
  alerta_regra: 'eq' | 'near'
  resumo_diario: boolean
  created_at: string
}

/**
 * Loja do usuário logado. O RLS (is_membro) já devolve só as lojas em que ele
 * é membro; por enquanto o app usa a primeira (troca de loja fica para depois).
 */
export function useLoja() {
  const { session } = useAuth()
  const userId = session?.user.id
  return useQuery({
    queryKey: ['loja', userId],
    enabled: Boolean(userId),
    queryFn: async (): Promise<Loja | null> => {
      const { data, error } = await supabase.from('lojas').select('*').order('created_at').limit(1).maybeSingle()
      if (error) throw error
      return data as Loja | null
    },
  })
}

export function useCriarLoja() {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (v: { nome: string; whatsapp: string | null }) => {
      const { data, error } = await supabase.rpc('criar_loja', { p_nome: v.nome, p_whatsapp: v.whatsapp ?? undefined })
      if (error) throw error
      return data as string
    },
    onSuccess: () => qc.invalidateQueries({ queryKey: ['loja'] }),
  })
}
