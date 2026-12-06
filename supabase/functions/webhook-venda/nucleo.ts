import type { Banco, PedidoNormalizado, Resposta } from './tipos.ts'

/**
 * Aplica um pedido normalizado ao estoque da loja. Mesma regra para todas as plataformas:
 * - pendente  → ignora (só baixa quando pago);
 * - cancelado → cancelar_venda, se a venda existir (idempotente);
 * - pago      → resolve SKU → produto; SKU desconhecido = 422 sem baixar nada;
 *               pedido já lançado = duplicada (200); senão registrar_venda.
 * Erros de negócio do banco (ex.: "Só há 2 un de Café em estoque") voltam como 409.
 */
export async function processarPedido(banco: Banco, p: PedidoNormalizado): Promise<Resposta> {
  const ref = p.numero ? `Pedido ${p.numero}` : `Pedido ${p.pedido_id}`

  if (p.status === 'pendente') {
    return { http: 200, resultado: 'ignorada', mensagem: `${ref} ainda não foi pago; o estoque baixa quando o pagamento for confirmado.` }
  }

  const existente = await banco.vendaDoPedido(p.loja_id, p.origem, p.pedido_id)

  if (p.status === 'cancelado') {
    if (!existente) return { http: 200, resultado: 'ignorada', mensagem: `${ref} cancelado antes de ser lançado; nada a devolver.` }
    const cancelou = await banco.cancelarVenda(existente.id)
    return cancelou
      ? { http: 200, resultado: 'cancelada', mensagem: `${ref} cancelado: itens devolvidos ao estoque.` }
      : { http: 200, resultado: 'duplicada', mensagem: `${ref} já estava cancelado.` }
  }

  if (existente) {
    return { http: 200, resultado: 'duplicada', mensagem: `${ref} já tinha sido lançado; estoque não foi baixado de novo.` }
  }

  // Mesmo SKU em várias linhas (variações com campos personalizados) soma.
  // A chave ignora maiúsculas, como a busca do produto.
  const porSku = new Map<string, { sku: string; quantidade: number; valor: number }>()
  for (const it of p.itens) {
    const sku = it.sku.trim()
    const chave = sku.toLowerCase()
    const atual = porSku.get(chave) ?? { sku, quantidade: 0, valor: 0 }
    porSku.set(chave, { sku: atual.sku, quantidade: atual.quantidade + it.quantidade, valor: atual.valor + it.quantidade * it.preco })
  }

  const linhas = [...porSku.values()]
  const produtos = await banco.produtosPorSku(p.loja_id, linhas.map((l) => l.sku).filter(Boolean))
  const idPorSku = new Map(produtos.map((x) => [x.sku.toLowerCase(), x.id]))
  const desconhecidos = linhas.map((l) => l.sku).filter((s) => !s || !idPorSku.has(s.toLowerCase()))
  if (desconhecidos.length) {
    const lista = desconhecidos.map((s) => s || '(sem SKU)').join(', ')
    return {
      http: 422,
      resultado: 'erro',
      mensagem: `${ref} não foi lançado: SKU sem produto no estoque — ${lista}. Cadastre o SKU no Estoque (ou corrija na plataforma).`,
      detalhes: { skus_desconhecidos: desconhecidos },
    }
  }

  const itens = linhas.map((v) => ({
    produto_id: idPorSku.get(v.sku.toLowerCase())!,
    quantidade: v.quantidade,
    preco: v.quantidade > 0 ? Math.round((v.valor / v.quantidade) * 100) / 100 : 0,
  }))

  try {
    const vendaId = await banco.registrarVenda(p.loja_id, p.origem, itens, p.pedido_id, p.data || null)
    return { http: 200, resultado: 'registrada', mensagem: `${ref} lançado: estoque baixado.`, detalhes: { venda_id: vendaId } }
  } catch (e) {
    const msg = e instanceof Error ? e.message : String(e)
    return { http: 409, resultado: 'erro', mensagem: `${ref} não foi lançado: ${msg}` }
  }
}
