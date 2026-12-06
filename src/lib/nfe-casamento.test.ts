import { describe, expect, it } from 'vitest'
import { casarItem, nomeDeProduto, precoSugerido } from './nfe-casamento'
import type { ItemNFe } from './nfe-parser'

const item = (p: Partial<ItemNFe>): ItemNFe => ({
  numero: 1, codigo: '88120', ean: '7891000100103', descricao: 'CAFE', unidade: 'UN',
  quantidade: 1, valorUnitario: 1, valorTotal: 1, fatorSugerido: 1, ...p,
})
const produtos = [
  { id: 'cafe', sku: 'CAF-500', ean: '7891000100103', ativo: true },
  { id: 'pao', sku: 'PAO-QJ-01', ean: null, ativo: true },
  { id: 'velho', sku: 'OLD', ean: '7890000000001', ativo: false },
  { id: 'refri', sku: 'REF', ean: null, ativo: true },
]

describe('casarItem', () => {
  it('de-para do fornecedor vem primeiro e lembra o fator', () => {
    expect(casarItem(item({ codigo: 'REF-350', fatorSugerido: 1 }), produtos, [{ codigo: 'REF-350', produto_id: 'refri', fator: 12 }]))
      .toEqual({ produtoId: 'refri', via: 'depara', fator: 12 })
  })
  it('depois o EAN', () => {
    expect(casarItem(item({}), produtos, [])).toEqual({ produtoId: 'cafe', via: 'ean', fator: 1 })
  })
  it('item SEM GTIN casa pelo SKU = código do fornecedor (sem diferenciar maiúscula)', () => {
    expect(casarItem(item({ codigo: 'pao-qj-01', ean: null }), produtos, [])).toMatchObject({ produtoId: 'pao', via: 'sku' })
  })
  it('sem nada, vira produto novo com o fator sugerido do XML', () => {
    expect(casarItem(item({ codigo: 'X', ean: '7899999999999', fatorSugerido: 12 }), produtos, []))
      .toEqual({ produtoId: null, via: null, fator: 12 })
  })
  it('produto desativado não casa por EAN', () => {
    expect(casarItem(item({ codigo: 'Z', ean: '7890000000001' }), produtos, []).produtoId).toBeNull()
  })
  it('de-para apontando para produto que não existe mais é ignorado', () => {
    expect(casarItem(item({}), produtos, [{ codigo: '88120', produto_id: 'sumiu', fator: 1 }]).via).toBe('ean')
  })
})

it('nome de produto novo a partir da descrição em caixa alta', () => {
  expect(nomeDeProduto('  CAFE TORRADO   MOIDO 500G ')).toBe('Cafe torrado moido 500g')
  expect(nomeDeProduto('Café Pilão 500g')).toBe('Café Pilão 500g')
})

it('preço sugerido com margem de 45%', () => {
  expect(precoSugerido(3.5)).toBe(5.08)
})
