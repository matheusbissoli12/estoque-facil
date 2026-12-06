// Tipos compartilhados do webhook de vendas. Sem dependências de Deno:
// o núcleo e os adaptadores rodam também nos testes (Vitest).

export const ORIGENS = ['nuvemshop', 'shopify', 'tray', 'woocommerce', 'pdv', 'outra'] as const
export type Origem = (typeof ORIGENS)[number]

/** Formato normalizado que todo adaptador produz (corpo do formato genérico, do CLAUDE.md). */
export type PedidoNormalizado = {
  loja_id: string
  origem: Origem
  pedido_id: string
  /** Número que o lojista vê na plataforma (#1234); só para o log. */
  numero?: string
  /** ISO 8601; vazio = agora */
  data?: string
  status: 'pago' | 'cancelado' | 'pendente'
  itens: { sku: string; quantidade: number; preco: number }[]
}

export type Resultado = 'registrada' | 'cancelada' | 'ignorada' | 'duplicada' | 'erro'

export type Resposta = {
  http: number
  resultado: Resultado
  mensagem: string
  detalhes?: Record<string, unknown>
}

/** O que o núcleo precisa do banco — implementado com service role em _shared/banco.ts e com fakes nos testes. */
export interface Banco {
  produtosPorSku(lojaId: string, skus: string[]): Promise<{ id: string; sku: string }[]>
  vendaDoPedido(lojaId: string, origem: Origem, pedidoId: string): Promise<{ id: string; status: string } | null>
  registrarVenda(
    lojaId: string,
    origem: Origem,
    itens: { produto_id: string; quantidade: number; preco: number }[],
    pedidoId: string,
    data: string | null,
  ): Promise<string>
  cancelarVenda(vendaId: string): Promise<boolean>
}
