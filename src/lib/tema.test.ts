import { describe, expect, it } from 'vitest'
import { proximoTema } from './tema'

describe('proximoTema', () => {
  it('gira automático → claro → escuro → automático', () => {
    expect(proximoTema('sistema')).toBe('claro')
    expect(proximoTema('claro')).toBe('escuro')
    expect(proximoTema('escuro')).toBe('sistema')
  })
})
