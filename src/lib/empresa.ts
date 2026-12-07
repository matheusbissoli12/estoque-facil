/**
 * Dados de quem oferece o Estoque Fácil, usados nos Termos de uso e na Política de
 * privacidade. PREENCHA antes do lançamento: enquanto houver "[...]", as páginas
 * mostram um aviso de rascunho. Revisar os textos com um advogado.
 */
export const EMPRESA = {
  /** Razão social (ou nome completo, se pessoa física/MEI). */
  nome: '[RAZÃO SOCIAL]',
  cnpj: '[CNPJ]',
  /** E-mail para suporte e para pedidos sobre dados pessoais (LGPD). */
  email: '[E-MAIL DE CONTATO]',
  /** Encarregado de dados (LGPD, art. 41) — pode ser o próprio responsável. */
  encarregado: '[NOME DO ENCARREGADO]',
  /** Cidade/UF do foro dos Termos. */
  foro: '[CIDADE/UF]',
  /** Data da versão dos textos. */
  atualizadoEm: '07/12/2026',
}

export const empresaPreenchida = !Object.values(EMPRESA).some((v) => v.includes('['))
