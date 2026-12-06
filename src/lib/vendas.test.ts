import { describe, expect, it } from 'vitest'
import { adicionarAoCarrinho, itensParaRegistro, totalCarrinho, validarCarrinho } from './vendas'

const produtos = [
  { id: 'cafe', nome: 'Café 500g', quantidade: 14, unidade: 'UN', ativo: true },
  { id: 'queijo', nome: 'Queijo', quantidade: 2.5, unidade: 'KG', ativo: true },
  { id: 'velho', nome: 'Velho', quantidade: 10, unidade: 'UN', ativo: false },
]

describe('carrinho', () => {
  it('soma o mesmo produto e mantém o último preço', () => {
    let c = adicionarAoCarrinho([], { produtoId: 'cafe', quantidade: 2, preco: 18.9 })
    c = adicionarAoCarrinho(c, { produtoId: 'queijo', quantidade: 1, preco: 40 })
    c = adicionarAoCarrinho(c, { produtoId: 'cafe', quantidade: 1, preco: 17.5 })
    expect(c).toEqual([
      { produtoId: 'cafe', quantidade: 3, preco: 17.5 },
      { produtoId: 'queijo', quantidade: 1, preco: 40 },
    ])
    expect(totalCarrinho(c)).toBe(92.5)
  })

  it('total arredonda centavos', () => {
    expect(totalCarrinho([{ produtoId: 'x', quantidade: 3, preco: 0.1 }])).toBe(0.3)
  })

  it('formato do registrar_venda', () => {
    expect(itensParaRegistro([{ produtoId: 'cafe', quantidade: 2, preco: 18.9 }])).toEqual([{ produto_id: 'cafe', quantidade: 2, preco: 18.9 }])
  })
})

describe('validarCarrinho', () => {
  it('carrinho vazio', () => {
    expect(validarCarrinho([], produtos)).toEqual(['Adicione pelo menos um produto.'])
  })
  it('estoque insuficiente com a mensagem do guia', () => {
    expect(validarCarrinho([{ produtoId: 'cafe', quantidade: 15, preco: 1 }], produtos)).toEqual(['Só há 14 un de Café 500g em estoque'])
    expect(validarCarrinho([{ produtoId: 'queijo', quantidade: 3, preco: 1 }], produtos)).toEqual(['Só há 2,5 kg de Queijo em estoque'])
  })
  it('quantidade zero, preço negativo e produto desativado', () => {
    expect(validarCarrinho([
      { produtoId: 'cafe', quantidade: 0, preco: -1 },
      { produtoId: 'velho', quantidade: 1, preco: 1 },
    ], produtos)).toEqual(['Informe a quantidade de Café 500g.', 'Preço inválido para Café 500g.', 'Um dos produtos não está mais disponível.'])
  })
  it('carrinho válido', () => {
    expect(validarCarrinho([{ produtoId: 'queijo', quantidade: 2.5, preco: 40 }], produtos)).toEqual([])
  })
})
