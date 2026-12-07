/**
 * Tema escolhido pela pessoa: segue o sistema, sempre claro ou sempre escuro.
 * As cores usam light-dark() (index.css), que obedece à propriedade color-scheme
 * do <html> — então trocar o tema é só trocar essa propriedade. O index.html
 * aplica o tema salvo antes de o React carregar, para não piscar.
 */
export type Tema = 'sistema' | 'claro' | 'escuro'

export const CHAVE_TEMA = 'estoque-facil:tema'

export const ROTULO_TEMA: Record<Tema, string> = { sistema: 'Automático (do sistema)', claro: 'Claro', escuro: 'Escuro' }

const ESQUEMA: Record<Tema, string> = { sistema: 'light dark', claro: 'light', escuro: 'dark' }

export function lerTema(): Tema {
  try {
    const t = localStorage.getItem(CHAVE_TEMA)
    return t === 'claro' || t === 'escuro' ? t : 'sistema'
  } catch {
    return 'sistema'
  }
}

export function aplicarTema(t: Tema) {
  document.documentElement.style.colorScheme = ESQUEMA[t]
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
