import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { supabase } from '@/lib/supabase'

export type Produto = {
  id: string
  loja_id: string
  sku: string
  ean: string | null
  nome: string
  unidade: string
  quantidade: number
  minimo: number
  custo: number
  preco: number
  ativo: boolean
  alertado: boolean
  created_at: string
  updated_at: string
}

/** Campos que o lojista edita no formulário. `quantidade` vira movimentação, nunca update direto. */
export type ProdutoForm = {
  nome: string
  sku: string
  ean: string
  quantidade: number
  minimo: number
  custo: number
  preco: number
}

const NUMERICOS = ['quantidade', 'minimo', 'custo', 'preco'] as const
/** PostgREST devolve numeric como string; normaliza para number. */
function normalizar(p: Record<string, unknown>): Produto {
  const r = { ...p } as Record<string, unknown>
  for (const k of NUMERICOS) r[k] = Number(r[k] ?? 0)
  return r as Produto
}

export const chaves = {
  produtos: (loja: string) => ['produtos', loja] as const,
  movimentacoes: (loja: string) => ['movimentacoes', loja] as const,
  vendas: (loja: string) => ['vendas', loja] as const,
}

/** Produtos ativos da loja (ou só os desativados, para reativar). */
export function useProdutos(lojaId: string) {
  return useQuery({
    queryKey: chaves.produtos(lojaId),
    queryFn: async () => {
      const { data, error } = await supabase.from('produtos').select('*').eq('loja_id', lojaId).order('nome')
      if (error) throw error
      return (data ?? []).map(normalizar)
    },
  })
}

/**
 * Realtime: qualquer mudança em produtos/vendas da loja (venda do webhook,
 * outro funcionário, NF-e) invalida as consultas e o painel se atualiza sozinho.
 * Chamar uma vez, no layout.
 */
export function useRealtimeLoja(lojaId: string) {
  const qc = useQueryClient()
  useEffect(() => {
    const invalidar = () => {
      qc.invalidateQueries({ queryKey: chaves.produtos(lojaId) })
      qc.invalidateQueries({ queryKey: chaves.movimentacoes(lojaId) })
    }
    const canal = supabase
      .channel(`loja:${lojaId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'produtos', filter: `loja_id=eq.${lojaId}` }, invalidar)
      .on('postgres_changes', { event: '*', schema: 'public', table: 'vendas', filter: `loja_id=eq.${lojaId}` }, () =>
        qc.invalidateQueries({ queryKey: chaves.vendas(lojaId) }),
      )
      .subscribe()
    return () => {
      supabase.removeChannel(canal)
    }
  }, [lojaId, qc])
}

function useInvalidarEstoque(lojaId: string) {
  const qc = useQueryClient()
  return () => {
    qc.invalidateQueries({ queryKey: chaves.produtos(lojaId) })
    qc.invalidateQueries({ queryKey: chaves.movimentacoes(lojaId) })
  }
}

/** Cadastro manual: produto + saldo inicial numa transação (função criar_produto). */
export function useCriarProduto(lojaId: string) {
  const invalidar = useInvalidarEstoque(lojaId)
  return useMutation({
    mutationFn: async (f: ProdutoForm) => {
      const { data, error } = await supabase.rpc('criar_produto', {
        p_loja: lojaId,
        p_sku: f.sku,
        p_nome: f.nome,
        p_ean: f.ean || undefined,
        p_minimo: f.minimo,
        p_custo: f.custo,
        p_preco: f.preco,
        p_quantidade: f.quantidade,
      })
      if (error) throw error
      return data as string
    },
    onSettled: invalidar,
  })
}

/**
 * Edição: dados cadastrais por update (colunas liberadas no 0002) e, se a
 * quantidade mudou, ajuste de contagem (função ajustar_contagem, que calcula
 * a diferença no banco com a linha travada).
 */
export function useEditarProduto(lojaId: string) {
  const invalidar = useInvalidarEstoque(lojaId)
  return useMutation({
    mutationFn: async ({ original, f }: { original: Produto; f: ProdutoForm }) => {
      const { error } = await supabase
        .from('produtos')
        .update({ nome: f.nome, sku: f.sku, ean: f.ean || null, minimo: f.minimo, custo: f.custo, preco: f.preco })
        .eq('id', original.id)
      if (error) throw error
      if (f.quantidade !== original.quantidade) {
        const { error: e2 } = await supabase.rpc('ajustar_contagem', { p_produto: original.id, p_quantidade: f.quantidade })
        if (e2) throw e2
      }
    },
    onSettled: invalidar,
  })
}

/** Mínimo editado direto na tabela. Atualização otimista para a barra mexer na hora. */
export function useAtualizarMinimo(lojaId: string) {
  const qc = useQueryClient()
  const invalidar = useInvalidarEstoque(lojaId)
  return useMutation({
    mutationFn: async ({ id, minimo }: { id: string; minimo: number }) => {
      const { error } = await supabase.from('produtos').update({ minimo }).eq('id', id)
      if (error) throw error
    },
    onMutate: async ({ id, minimo }) => {
      await qc.cancelQueries({ queryKey: chaves.produtos(lojaId) })
      const anterior = qc.getQueryData<Produto[]>(chaves.produtos(lojaId))
      qc.setQueryData<Produto[]>(chaves.produtos(lojaId), (lista) => lista?.map((p) => (p.id === id ? { ...p, minimo } : p)))
      return { anterior }
    },
    onError: (_e, _v, ctx) => qc.setQueryData(chaves.produtos(lojaId), ctx?.anterior),
    onSettled: invalidar,
  })
}

/** Desativar/reativar (não apaga: o produto tem histórico de vendas e movimentações). */
export function useAtivarProduto(lojaId: string) {
  const invalidar = useInvalidarEstoque(lojaId)
  return useMutation({
    mutationFn: async ({ id, ativo }: { id: string; ativo: boolean }) => {
      const { error } = await supabase.from('produtos').update({ ativo }).eq('id', id)
      if (error) throw error
    },
    onSettled: invalidar,
  })
}
