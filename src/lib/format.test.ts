import { describe, expect, it } from 'vitest'
import { brl, dataHora, normalizarWhatsApp, qtd } from './format'

describe('format', () => {
  it('moeda em BRL', () => {
    expect(brl(18.9).replace(/\s/g, ' ')).toBe('R$ 18,90')
    expect(brl('1234.5').replace(/\s/g, ' ')).toBe('R$ 1.234,50')
  })
  it('quantidade sem zeros sobrando', () => {
    expect(qtd('12.000')).toBe('12')
    expect(qtd(2.5)).toBe('2,5')
  })
  it('data no fuso de Brasília', () => {
    expect(dataHora('2026-12-05T12:12:00Z')).toBe('05/12, 09:12')
  })
  it.each([
    ['+55 27 99999-0000', '+5527999990000'],
    ['(27) 99999-0000', '+5527999990000'],
    ['27 3333-4444', '+552733334444'],
    ['5527999990000', '+5527999990000'],
  ])('normaliza WhatsApp %s', (entrada, esperado) => {
    expect(normalizarWhatsApp(entrada)).toBe(esperado)
  })
  it.each(['', '99999', '+1 415 555 0000'])('recusa número inválido %s', (entrada) => {
    expect(normalizarWhatsApp(entrada)).toBeNull()
  })
})

describe('inicioDoDia', () => {
  it('usa a data de Brasília, não a UTC', async () => {
    const { inicioDoDia } = await import('./format')
    // 01:30 UTC do dia 6 ainda é dia 5 em Brasília
    expect(inicioDoDia(new Date('2026-12-06T01:30:00Z'))).toBe('2026-12-05T00:00:00-03:00')
    expect(inicioDoDia(new Date('2026-12-06T15:00:00Z'))).toBe('2026-12-06T00:00:00-03:00')
  })
})
