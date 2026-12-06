import { describe, expect, it } from 'vitest'
import eventoCancelamento from './__fixtures__/evento-cancelamento.xml?raw'
import nfeProcSemGtin from './__fixtures__/nfe-proc-sem-gtin.xml?raw'
import nfeSoltaCaixa from './__fixtures__/nfe-solta-caixa.xml?raw'
import { converterItem, eanValido, ErroNFe, parseNFe } from './nfe-parser'

const FIXTURES: Record<string, string> = {
  'nfe-proc-sem-gtin.xml': nfeProcSemGtin,
  'nfe-solta-caixa.xml': nfeSoltaCaixa,
  'evento-cancelamento.xml': eventoCancelamento,
}
const fixture = (nome: string) => FIXTURES[nome]

describe('parseNFe — nota autorizada (nfeProc) com item SEM GTIN', () => {
  const nota = parseNFe(fixture('nfe-proc-sem-gtin.xml'))

  it('lê o cabeçalho', () => {
    expect(nota).toMatchObject({
      chave: '32261212345678000190550010000048211000048217',
      numero: '4821',
      serie: '1',
      emitidaEm: '2026-12-05T09:12:00-03:00',
      fornecedor: { cnpj: '12345678000190', nome: 'Distribuidora Exemplo Ltda' },
      destinatarioDoc: '98765432000110',
      valorTotal: 616.2,
    })
  })

  it('lê os itens', () => {
    expect(nota.itens).toHaveLength(3)
    expect(nota.itens[0]).toEqual({
      numero: 1,
      codigo: '88120',
      ean: '7891000100103',
      descricao: 'CAFE TORRADO MOIDO 500G',
      unidade: 'UN',
      quantidade: 24,
      valorUnitario: 12.4,
      valorTotal: 297.6,
      fatorSugerido: 1,
    })
  })

  it('"SEM GTIN" vira EAN nulo', () => {
    expect(nota.itens[2]).toMatchObject({ codigo: 'PAO-QJ-01', ean: null, unidade: 'PCT', fatorSugerido: 1 })
  })
})

describe('parseNFe — NF-e solta com caixa de 12 e item a granel', () => {
  const nota = parseNFe(fixture('nfe-solta-caixa.xml'))

  it('aceita <NFe> sem <nfeProc> e sem destinatário', () => {
    expect(nota.chave).toBe('35261198765432000155550020000001231000001234')
    expect(nota.destinatarioDoc).toBeNull()
    expect(nota.valorTotal).toBe(570.25)
  })

  it('sugere fator 12 para CX vendida em UN', () => {
    const cx = nota.itens[0]
    expect(cx).toMatchObject({ unidade: 'CX', quantidade: 2, fatorSugerido: 12 })
    expect(converterItem(cx, cx.fatorSugerido)).toEqual({ unidades: 24, custoUnitario: 3.5 })
  })

  it('mantém quantidade fracionada em KG e EAN vazio como nulo', () => {
    expect(nota.itens[1]).toMatchObject({ unidade: 'KG', quantidade: 12.5, ean: null, fatorSugerido: 1 })
    expect(converterItem(nota.itens[1], 1).custoUnitario).toBeCloseTo(38.9)
  })
})

describe('parseNFe — arquivos que não são a nota', () => {
  it.each([
    ['evento de cancelamento', fixture('evento-cancelamento.xml'), 'evento da nota'],
    ['texto qualquer', 'isto não é xml', 'não é um XML válido'],
    ['XML de outra coisa', '<?xml version="1.0"?><pedido><item/></pedido>', 'Não encontramos a NF-e'],
    [
      'NFC-e',
      fixture('nfe-solta-caixa.xml').replace('<mod>55</mod>', '<mod>65</mod>'),
      'NFC-e',
    ],
    [
      'chave incompleta',
      fixture('nfe-solta-caixa.xml').replace('Id="NFe35261198765432000155550020000001231000001234"', 'Id="NFe123"'),
      'chave de acesso',
    ],
  ])('recusa %s', (_nome, xml, mensagem) => {
    expect(() => parseNFe(xml)).toThrow(ErroNFe)
    expect(() => parseNFe(xml)).toThrow(mensagem)
  })
})

it('eanValido aceita só 8 a 14 dígitos', () => {
  expect(eanValido('7891000100103')).toBe('7891000100103')
  expect(eanValido('SEM GTIN')).toBeNull()
  expect(eanValido('')).toBeNull()
  expect(eanValido('123')).toBeNull()
})

it('converterItem trata fator inválido como 1', () => {
  expect(converterItem({ quantidade: 3, valorTotal: 30 }, 0)).toEqual({ unidades: 3, custoUnitario: 10 })
})
