import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import type { DePara } from '@/lib/nfe-casamento'
import type { NotaNFe } from '@/lib/nfe-parser'
import { supabase } from '@/lib/supabase'
import { chaves } from './useProdutos'

/** De-para salvo para este fornecedor (cProd → produto da loja + fator). */
export function useDePara(lojaId: string, cnpj: string | null) {
  return useQuery({
    queryKey: ['depara', lojaId, cnpj],
    enabled: Boolean(cnpj),
    queryFn: async (): Promise<DePara[]> => {
      const { data, error } = await supabase
        .from('produto_codigos_fornecedor')
        .select('codigo, produto_id, fator')
        .eq('loja_id', lojaId)
        .eq('cnpj_fornecedor', cnpj!)
      if (error) throw error
      return (data ?? []).map((d) => ({ ...d, fator: Number(d.fator) }) as DePara)
    },
  })
}

/** Se a nota já foi lançada, devolve quando — para avisar antes do lojista conferir tudo. */
export function useNotaLancada(lojaId: string, chave: string | null) {
  return useQuery({
    queryKey: ['nota-lancada', lojaId, chave],
    enabled: Boolean(chave),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('notas_fiscais')
        .select('id, created_at')
        .eq('loja_id', lojaId)
        .eq('chave_acesso', chave!)
        .maybeSingle()
      if (error) throw error
      return data as { id: string; created_at: string } | null
    },
  })
}

export type ItemLancamento = {
  codigo: string
  ean: string | null
  descricao: string
  /** já em unidades de venda (qCom × fator) */
  quantidade: number
  custo_unitario: number
  fator: number
  produto_id: string | null
  novo?: { nome: string; sku: string; unidade: string; preco: number; minimo: number }
}

/**
 * Guarda o XML no bucket `nfe` ({loja}/{chave}.xml) e chama lancar_nfe, que grava
 * nota, itens, produtos novos, de-para e entradas numa transação só.
 * Se o upload falhar, a nota é lançada mesmo assim (o XML é só cópia de segurança).
 */
export function useLancarNFe(lojaId: string) {
  const qc = useQueryClient()
  return useMutation({
    mutationFn: async ({ nota, xml, itens }: { nota: NotaNFe; xml: string; itens: ItemLancamento[] }) => {
      const caminho = `${lojaId}/${nota.chave}.xml`
      const { error: erroUpload } = await supabase.storage
        .from('nfe')
        .upload(caminho, new Blob([xml], { type: 'text/xml' }), { contentType: 'text/xml' })
      // "já existe" = tentativa anterior subiu o arquivo e o lançamento falhou depois
      const xmlSalvo = !erroUpload || /exist|duplicate/i.test(erroUpload.message)

      const { data, error } = await supabase.rpc('lancar_nfe', {
        p_loja: lojaId,
        p_nota: {
          chave: nota.chave,
          numero: nota.numero,
          serie: nota.serie,
          emitida_em: nota.emitidaEm,
          fornecedor_cnpj: nota.fornecedor.cnpj,
          fornecedor_nome: nota.fornecedor.nome,
          valor_total: nota.valorTotal,
        },
        p_itens: itens,
        p_xml_path: xmlSalvo ? caminho : undefined,
      })
      if (error) throw error
      return { notaId: data as string, xmlSalvo }
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: chaves.produtos(lojaId) })
      qc.invalidateQueries({ queryKey: chaves.movimentacoes(lojaId) })
      qc.invalidateQueries({ queryKey: ['depara', lojaId] })
      qc.invalidateQueries({ queryKey: ['nota-lancada', lojaId] })
    },
  })
}
