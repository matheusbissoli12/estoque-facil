import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'

export type Integracao = {
  id: string
  plataforma: 'nuvemshop' | 'shopify' | 'tray' | 'woocommerce' | 'pdv' | 'outra'
  webhook_secret: string
  ativo: boolean
  ultimo_evento_em: string | null
  created_at: string
  config: { estado?: 'conectando' | 'conectada' | 'erro'; loja_externa_id?: string; conectada_em?: string; erro?: string }
}

export type LogWebhook = {
  id: string
  plataforma: string
  pedido_externo: string | null
  resultado: 'registrada' | 'cancelada' | 'ignorada' | 'duplicada' | 'erro'
  mensagem: string | null
  created_at: string
  /** Em erro, guarda o pedido (para tentar de novo); depois de reprocessado, reprocessado_em. */
  detalhes: { pedido?: unknown; reprocessado_em?: string } | null
}

const chave = (lojaId: string) => ['integracoes', lojaId] as const

export function useIntegracoes(lojaId: string) {
  return useQuery({
    queryKey: chave(lojaId),
    queryFn: async (): Promise<Integracao[]> => {
      const { data, error } = await supabase
        .from('integracoes')
        .select('id, plataforma, webhook_secret, ativo, ultimo_evento_em, created_at, config')
        .eq('loja_id', lojaId)
      if (error) throw error
      return (data ?? []) as Integracao[]
    },
  })
}

export function useLogsWebhook(lojaId: string, limite = 30) {
  return useQuery({
    queryKey: ['webhook-logs', lojaId, limite],
    refetchInterval: 30_000,
    queryFn: async (): Promise<LogWebhook[]> => {
      const { data, error } = await supabase
        .from('webhook_logs')
        .select('id, plataforma, pedido_externo, resultado, mensagem, created_at, detalhes')
        .eq('loja_id', lojaId)
        .order('created_at', { ascending: false })
        .limit(limite)
      if (error) throw error
      return (data ?? []) as LogWebhook[]
    },
  })
}

/** Pode tentar de novo: deu erro, guardou o pedido e ainda não foi reprocessado. */
export const podeReprocessar = (l: LogWebhook) => l.resultado === 'erro' && Boolean(l.detalhes?.pedido) && !l.detalhes?.reprocessado_em

/** Reaplica um pedido que não foi lançado (função webhook-reprocessar, com o usuário logado). */
export function useReprocessar(lojaId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (logId: string) => {
      const { data, error } = await supabase.functions.invoke('webhook-reprocessar', { body: { log_id: logId } })
      if (error) {
        const ctx = (error as { context?: unknown }).context
        const corpo = ctx instanceof Response ? await ctx.json().catch(() => null) : null
        throw corpo?.erro ? new Error(corpo.erro) : error
      }
      return data as { resultado: LogWebhook['resultado']; mensagem: string }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['webhook-logs', lojaId] })
      qc.invalidateQueries({ queryKey: ['produtos', lojaId] })
      qc.invalidateQueries({ queryKey: ['vendas', lojaId] })
      qc.invalidateQueries({ queryKey: ['movimentacoes', lojaId] })
    },
  })
}

/** Segredo novo gerado no navegador (48 hex, igual ao padrão do banco). */
export function gerarSegredo() {
  const b = crypto.getRandomValues(new Uint8Array(24))
  return Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('')
}

export function useCriarIntegracao(lojaId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async (plataforma: Integracao['plataforma']) => {
      const { error } = await supabase.from('integracoes').insert({ loja_id: lojaId, plataforma })
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chave(lojaId) }),
  })
}

export function useAtualizarIntegracao(lojaId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ id, ...campos }: { id: string; ativo?: boolean; webhook_secret?: string }) => {
      const { error } = await supabase.from('integracoes').update(campos).eq('id', id)
      if (error) throw error
    },
    onSettled: () => qc.invalidateQueries({ queryKey: chave(lojaId) }),
  })
}

/** Pede à Edge Function a URL de autorização e leva o lojista para a Nuvemshop. */
export function useConectarNuvemshop(lojaId: string) {
  return useMutation({
    mutationFn: async () => {
      const { data, error } = await supabase.functions.invoke('nuvemshop-conectar', { body: { loja_id: lojaId } })
      if (error) {
        // Corpo de erro da função (ex.: "ainda não foi configurada neste servidor")
        // Em erro HTTP, context é a Response da função; em falha de rede, não.
        const ctx = (error as { context?: unknown }).context
        const corpo = ctx instanceof Response ? await ctx.json().catch(() => null) : null
        throw corpo?.erro ? new Error(corpo.erro) : error
      }
      window.location.assign((data as { url: string }).url)
    },
  })
}

/** URL pública do webhook genérico (o PDV faz POST aqui). */
export const urlWebhook = (sufixo = '') =>
  `${(import.meta.env.VITE_SUPABASE_URL as string).replace(/\/+$/, '')}/functions/v1/webhook-venda${sufixo}`
