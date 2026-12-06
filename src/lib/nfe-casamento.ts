import type { ItemNFe } from './nfe-parser'

export type ProdutoCasavel = { id: string; sku: string; ean: string | null; ativo: boolean }
export type DePara = { codigo: string; produto_id: string; fator: number }

export type Casamento = {
  produtoId: string | null
  /** Como o produto foi achado — mostrado ao lojista ("pelo EAN", "já lançado antes"...). */
  via: 'depara' | 'ean' | 'sku' | null
  /** Unidades de venda por unidade da nota: o de-para lembra; senão, a sugestão do XML. */
  fator: number
}

/**
 * Casamento item da nota → produto da loja, nesta ordem:
 * 1. de-para do fornecedor (CNPJ + cProd), que guarda a escolha da última nota;
 * 2. EAN (itens "SEM GTIN" já chegam com ean = null);
 * 3. SKU igual ao código do fornecedor;
 * 4. nenhum → "criar produto novo".
 * Produtos desativados só casam pelo de-para (escolha explícita anterior).
 */
export function casarItem(item: ItemNFe, produtos: ProdutoCasavel[], depara: DePara[]): Casamento {
  const porId = new Map(produtos.map((p) => [p.id, p]))
  const ativos = produtos.filter((p) => p.ativo)

  const dp = depara.find((d) => d.codigo === item.codigo)
  if (dp && porId.has(dp.produto_id)) {
    return { produtoId: dp.produto_id, via: 'depara', fator: dp.fator > 0 ? dp.fator : item.fatorSugerido }
  }
  if (item.ean) {
    const p = ativos.find((x) => x.ean === item.ean)
    if (p) return { produtoId: p.id, via: 'ean', fator: item.fatorSugerido }
  }
  const s = ativos.find((x) => x.sku.toLowerCase() === item.codigo.toLowerCase())
  if (s) return { produtoId: s.id, via: 'sku', fator: item.fatorSugerido }
  return { produtoId: null, via: null, fator: item.fatorSugerido }
}

export const ROTULO_VIA: Record<NonNullable<Casamento['via']>, string> = {
  depara: 'Já lançado antes',
  ean: 'Pelo código de barras',
  sku: 'Pelo código',
}

/** "CAFE TORRADO MOIDO 500G" → "Cafe torrado moido 500g" (nome inicial de produto novo, editável). */
export function nomeDeProduto(descricao: string) {
  const d = descricao.trim().replace(/\s+/g, ' ')
  if (d !== d.toUpperCase()) return d
  const minusculo = d.toLowerCase()
  return minusculo.charAt(0).toUpperCase() + minusculo.slice(1)
}

/** Margem padrão sugerida para o preço de venda de produto novo (como no protótipo). */
export const MARGEM_PADRAO = 0.45
export const precoSugerido = (custo: number) => Math.round(custo * (1 + MARGEM_PADRAO) * 100) / 100
