/** Venda manual: carrinho com um ou mais produtos, validado contra o estoque antes de ir ao banco. */

export type ItemCarrinho = { produtoId: string; quantidade: number; preco: number }
type ProdutoEstoque = { id: string; nome: string; quantidade: number; unidade: string; ativo: boolean }

export const ROTULO_ORIGEM: Record<string, string> = {
  manual: 'Manual',
  nuvemshop: 'Nuvemshop',
  shopify: 'Shopify',
  tray: 'Tray',
  woocommerce: 'WooCommerce',
  pdv: 'PDV',
  outra: 'Integração',
}

/** Mesmo produto entra uma vez só: soma a quantidade e fica com o último preço digitado. */
export function adicionarAoCarrinho(carrinho: ItemCarrinho[], item: ItemCarrinho): ItemCarrinho[] {
  const i = carrinho.findIndex((x) => x.produtoId === item.produtoId)
  if (i < 0) return [...carrinho, item]
  return carrinho.map((x, j) => (j === i ? { ...x, quantidade: x.quantidade + item.quantidade, preco: item.preco } : x))
}

export const totalCarrinho = (carrinho: ItemCarrinho[]) =>
  Math.round(carrinho.reduce((a, i) => a + i.quantidade * i.preco, 0) * 100) / 100

const fmt = (n: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(n)

/** Erros para mostrar antes de enviar. O banco confere de novo (estoque pode ter mudado). */
export function validarCarrinho(carrinho: ItemCarrinho[], produtos: ProdutoEstoque[]): string[] {
  if (!carrinho.length) return ['Adicione pelo menos um produto.']
  const porId = new Map(produtos.map((p) => [p.id, p]))
  const erros: string[] = []
  for (const it of carrinho) {
    const p = porId.get(it.produtoId)
    if (!p || !p.ativo) {
      erros.push('Um dos produtos não está mais disponível.')
      continue
    }
    if (!(it.quantidade > 0)) erros.push(`Informe a quantidade de ${p.nome}.`)
    else if (it.quantidade > p.quantidade)
      erros.push(`Só há ${fmt(p.quantidade)} ${p.unidade.toLowerCase()} de ${p.nome} em estoque`)
    if (!(it.preco >= 0)) erros.push(`Preço inválido para ${p.nome}.`)
  }
  return erros
}

/** Formato esperado por registrar_venda(p_itens). */
export const itensParaRegistro = (carrinho: ItemCarrinho[]) =>
  carrinho.map((i) => ({ produto_id: i.produtoId, quantidade: i.quantidade, preco: i.preco }))

export type Periodo = 'hoje' | '7d' | '30d'
export const DIAS_PERIODO: Record<Periodo, number> = { hoje: 1, '7d': 7, '30d': 30 }
export const ROTULO_PERIODO: Record<Periodo, string> = { hoje: 'Hoje', '7d': 'Últimos 7 dias', '30d': 'Últimos 30 dias' }
