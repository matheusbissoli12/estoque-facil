/** Regras de exibição do estoque — espelham o gatilho trg_alerta_minimo. */

export type Situacao = 'low' | 'near' | 'ok'

export const ROTULO_SITUACAO: Record<Situacao, string> = {
  low: 'Abaixo do mínimo',
  near: 'Perto do mínimo',
  ok: 'OK',
}

/** Fator da regra "near": avisa quando faltam 20% para o mínimo. */
export const FATOR_PERTO = 1.2

type ComNivel = { quantidade: number | string; minimo: number | string }

/** low = quantidade ≤ mínimo (o gatilho alerta aqui); near = até 20% acima do mínimo. */
export function situacao(p: ComNivel): Situacao {
  const q = Number(p.quantidade)
  const m = Number(p.minimo)
  if (q <= m) return 'low'
  if (q <= m * FATOR_PERTO) return 'near'
  return 'ok'
}

/** Sugestão de reposição: max(mínimo × 2 − quantidade, 1). */
export const sugestaoReposicao = (p: ComNivel) => Math.max(Number(p.minimo) * 2 - Number(p.quantidade), 1)

/** Escala das barras de nível: maior entre quantidade e 2× mínimo (como no protótipo). */
export const escalaNivel = (lista: { quantidade: number; minimo: number }[]) =>
  Math.max(1, ...lista.map((p) => Math.max(p.quantidade, p.minimo * 2)))

/** Ordena do mais crítico (menor quantidade/mínimo) para o mais folgado. */
export function porCriticidade<T extends ComNivel>(lista: T[]): T[] {
  const razao = (p: ComNivel) => {
    const m = Number(p.minimo)
    return m > 0 ? Number(p.quantidade) / m : Number.POSITIVE_INFINITY
  }
  return [...lista].sort((a, b) => razao(a) - razao(b))
}

/** Busca do lojista: nome, SKU ou EAN, sem diferenciar acento nem maiúscula. */
export function semAcento(texto: string) {
  return texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}
export function combinaBusca(p: { nome: string; sku: string; ean: string | null }, busca: string) {
  const b = semAcento(busca.trim())
  if (!b) return true
  return semAcento(`${p.nome} ${p.sku} ${p.ean ?? ''}`).includes(b)
}

type MovResumo = { tipo: string; origem: string; quantidade: number; produto: string }

const ORIGEM: Record<string, string> = {
  nfe: 'Entrada por NF-e',
  manual: 'Entrada manual',
  venda_manual: 'Venda manual',
  venda_integracao: 'Venda da loja online',
  ajuste: 'Ajuste de contagem',
}

/** "Venda manual: 2× Café 500g" · "Entrada por NF-e: +24 Leite 1L" · "Ajuste de contagem: −3 Arroz" */
export function descreverMovimentacao(m: MovResumo, fmt: (n: number) => string = String) {
  const rotulo = ORIGEM[m.origem] ?? m.origem
  const q = Math.abs(m.quantidade)
  if (m.origem.startsWith('venda')) return `${rotulo}: ${fmt(q)}× ${m.produto}`
  const sinal = m.quantidade < 0 ? '−' : '+'
  return `${rotulo}: ${sinal}${fmt(q)} ${m.produto}`
}
