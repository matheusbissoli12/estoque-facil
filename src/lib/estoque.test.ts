import { describe, expect, it } from 'vitest'
import { combinaBusca, porCriticidade, situacao, sugestaoReposicao } from './estoque'

describe('situacao', () => {
  it.each([
    [9, 10, 'low'],
    [10, 10, 'low'],
    [12, 10, 'near'],
    [13, 10, 'ok'],
    ['14.000', '10.000', 'ok'],
  ] as const)('%s un com mínimo %s → %s', (quantidade, minimo, esperado) => {
    expect(situacao({ quantidade, minimo })).toBe(esperado)
  })
})

it('sugestão de reposição nunca é menor que 1', () => {
  expect(sugestaoReposicao({ quantidade: 6, minimo: 8 })).toBe(10)
  expect(sugestaoReposicao({ quantidade: 30, minimo: 8 })).toBe(1)
})

it('ordena do mais crítico; sem mínimo vai para o fim', () => {
  const lista = [
    { id: 'a', quantidade: 20, minimo: 10 },
    { id: 'b', quantidade: 5, minimo: 0 },
    { id: 'c', quantidade: 6, minimo: 8 },
  ]
  expect(porCriticidade(lista).map((p) => p.id)).toEqual(['c', 'a', 'b'])
})

it('busca por nome sem acento, SKU ou EAN', () => {
  const p = { nome: 'Feijão carioca 1kg', sku: 'FEI-1K', ean: '7896006744115' }
  expect(combinaBusca(p, 'feijao')).toBe(true)
  expect(combinaBusca(p, 'fei-1k')).toBe(true)
  expect(combinaBusca(p, '7896006744')).toBe(true)
  expect(combinaBusca(p, 'arroz')).toBe(false)
})

it('descreve movimentações para o feed', async () => {
  const { descreverMovimentacao } = await import('./estoque')
  expect(descreverMovimentacao({ tipo: 'saida', origem: 'venda_manual', quantidade: -2, produto: 'Café' })).toBe('Venda manual: 2× Café')
  expect(descreverMovimentacao({ tipo: 'entrada', origem: 'nfe', quantidade: 24, produto: 'Leite' })).toBe('Entrada por NF-e: +24 Leite')
  expect(descreverMovimentacao({ tipo: 'ajuste', origem: 'ajuste', quantidade: -3, produto: 'Arroz' })).toBe('Ajuste de contagem: −3 Arroz')
})
