import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Loja } from './useLoja'

export type MensagemWhatsApp = {
  id: string
  direcao: 'enviada' | 'recebida'
  tipo: 'alerta' | 'resumo' | 'chat'
  texto: string
  status: 'pendente' | 'enviando' | 'enviada' | 'erro' | 'recebida'
  erro: string | null
  created_at: string
}

/** Conversa recente com o dono (alertas, resumos e chat), da mais antiga para a mais nova. */
export function useMensagensWhatsApp(lojaId: string, limite = 60) {
  return useQuery({
    queryKey: ['whatsapp', lojaId, limite],
    refetchInterval: 15_000,
    queryFn: async (): Promise<MensagemWhatsApp[]> => {
      const { data, error } = await supabase
        .from('whatsapp_mensagens')
        .select('id, direcao, tipo, texto, status, erro, created_at')
        .eq('loja_id', lojaId)
        .order('created_at', { ascending: false })
        .limit(limite)
      if (error) throw error
      return ((data ?? []) as MensagemWhatsApp[]).reverse()
    },
  })
}

type ConfigAviso = Partial<Pick<Loja, 'whatsapp_dono' | 'alerta_ativo' | 'alerta_regra' | 'resumo_diario'>>

/** Configuração do aviso fica na própria loja (lojas.*). */
export function useAtualizarAviso(lojaId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (campos: ConfigAviso) => {
      const { error } = await supabase.from('lojas').update(campos).eq('id', lojaId)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: ['loja'] }),
  })
}
