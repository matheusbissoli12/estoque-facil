/**
 * Tema escolhido pela pessoa: segue o sistema, sempre claro ou sempre escuro.
 * O index.css troca as cores pelo atributo data-tema do <html> ("claro" ou
 * "escuro"; sem atributo = segue o sistema). O index.html aplica o tema salvo
 * antes de o React carregar, para não piscar.
 */
export type Tema = 'sistema' | 'claro' | 'escuro'

export const CHAVE_TEMA = 'estoque-facil:tema'

export const ROTULO_TEMA: Record<Tema, string> = { sistema: 'Automático (do sistema)', claro: 'Claro', escuro: 'Escuro' }

export function lerTema(): Tema {
  try {
    const t = localStorage.getItem(CHAVE_TEMA)
    return t === 'claro' || t === 'escuro' ? t : 'sistema'
  } catch {
    return 'sistema'
  }
}

export function aplicarTema(t: Tema) {
  if (t === 'sistema') delete document.documentElement.dataset.tema
  else document.documentElement.dataset.tema = t
  try {
    if (t === 'sistema') localStorage.removeItem(CHAVE_TEMA)
    else localStorage.setItem(CHAVE_TEMA, t)
  } catch {
    /* navegação privada sem localStorage: vale só nesta aba */
  }
}

/** Ordem do botão: automático → claro → escuro → automático. */
export function proximoTema(t: Tema): Tema {
  return t === 'sistema' ? 'claro' : t === 'claro' ? 'escuro' : 'sistema'
}
