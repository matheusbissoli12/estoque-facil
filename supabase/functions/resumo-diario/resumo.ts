// Monta o resumo diário (vendas de ontem + itens críticos). Sem dependências de Deno.
import type { ProdutoCritico, ResumoVendas } from '../whatsapp-webhook/ferramentas.ts'

const brl = (v: number) => new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' }).format(v).replace(/\s/g, ' ')
const qtd = (v: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(v)

/** Template resumo_diario_estoque (pt_BR), corpo sugerido:
 *  Bom dia! Resumo de {{1}}: {{2}} em {{3}} vendas. No mínimo ou perto dele: {{4}}. */
export const TEMPLATE_RESUMO = 'resumo_diario_estoque'
/** Quantos críticos listar (o resto vira "e mais N"). */
const MAX_CRITICOS = 8

export function montarResumo(dataRotulo: string, v: ResumoVendas, criticos: ProdutoCritico[]) {
  const total = Number(v.total)
  const vendas = Number(v.vendas)
  const linhas = [`☀️ *Bom dia!* Resumo de ${dataRotulo}`, '']
  linhas.push(vendas ? `💰 Vendas: *${brl(total)}* em ${vendas} venda${vendas > 1 ? 's' : ''}` : '💰 Nenhuma venda registrada.')
  if (v.mais_vendidos?.length) {
    linhas.push('Mais vendidos:')
    for (const m of v.mais_vendidos.slice(0, 3)) linhas.push(`• ${m.nome}: ${qtd(Number(m.quantidade))}`)
  }
  linhas.push('')
  const lista = criticos.slice(0, MAX_CRITICOS)
  const resto = criticos.length - lista.length
  if (criticos.length) {
    linhas.push(`⚠️ No mínimo ou perto dele (${criticos.length}):`)
    for (const p of lista) linhas.push(`• *${p.nome}*: ${qtd(Number(p.quantidade))} ${p.unidade.toLowerCase()} (mín ${qtd(Number(p.minimo))})`)
    if (resto > 0) linhas.push(`• e mais ${resto}`)
    linhas.push('', 'Responda "pedido de reposição" que eu monto a lista de compras.')
  } else {
    linhas.push('✅ Nenhum produto no mínimo.')
  }

  const criticosCurto = criticos.length
    ? lista.map((p) => `${p.nome} (${qtd(Number(p.quantidade))})`).join(', ') + (resto > 0 ? ` e mais ${resto}` : '')
    : 'nenhum'
  return {
    texto: linhas.join('\n'),
    parametros: [dataRotulo, brl(total), String(vendas), criticosCurto],
  }
}

/** Ontem e hoje em Brasília (UTC−3 fixo): [início de ontem, início de hoje) e o rótulo dd/mm. */
export function ontemBrasilia(agora = new Date()) {
  const hoje = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Sao_Paulo', year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
  const inicioHoje = Date.parse(`${hoje}T00:00:00-03:00`)
  const inicioOntem = inicioHoje - 86_400_000
  const rotulo = new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', weekday: 'long', day: '2-digit', month: '2-digit' }).format(new Date(inicioOntem + 12 * 3600_000))
  return { inicioIso: new Date(inicioOntem).toISOString(), fimIso: new Date(inicioHoje).toISOString(), rotulo }
}
