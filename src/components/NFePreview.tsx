import { useState } from 'react'
import { Aviso } from '@/components/ui/aviso'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { useDePara, useLancarNFe, useNotaLancada, type ItemLancamento } from '@/hooks/useNFe'
import type { Loja } from '@/hooks/useLoja'
import type { Produto } from '@/hooks/useProdutos'
import { brl, dataHora, qtd } from '@/lib/format'
import { casarItem, nomeDeProduto, precoSugerido, ROTULO_VIA, type Casamento } from '@/lib/nfe-casamento'
import { converterItem, type ItemNFe, type NotaNFe } from '@/lib/nfe-parser'
import { mensagemDeErro } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type Linha = {
  /** '' = criar produto novo */
  produtoId: string
  fator: number
  nome: string
  sku: string
  preco: number
  minimo: number
}

export type ResumoLancamento = { numero: string; unidades: number; itens: number; novos: number; xmlSalvo: boolean }

const UNIDADES_AVULSAS = new Set(['UN', 'UND', 'UNID', 'PC'])
const MINIMO_PADRAO = 5

function linhaInicial(item: ItemNFe, c: Casamento): Linha {
  const { custoUnitario } = converterItem(item, c.fator)
  return {
    produtoId: c.produtoId ?? '',
    fator: c.fator,
    nome: nomeDeProduto(item.descricao),
    sku: item.codigo,
    preco: precoSugerido(custoUnitario),
    minimo: MINIMO_PADRAO,
  }
}

/** Formata CNPJ 12345678000190 → 12.345.678/0001-90 (CPF fica como veio). */
const cnpj = (v: string) => (v.length === 14 ? v.replace(/^(\d{2})(\d{3})(\d{3})(\d{4})(\d{2})$/, '$1.$2.$3/$4-$5') : v)

/**
 * Conferência da nota antes de lançar: cada item da NF-e casado com um produto
 * da loja (ou "criar novo"), com o fator de conversão (CX com 12) editável.
 */
export function NFePreview({
  loja,
  nota,
  xml,
  produtos,
  onDescartar,
  onLancada,
}: {
  loja: Loja
  nota: NotaNFe
  xml: string
  produtos: Produto[]
  onDescartar: () => void
  onLancada: (r: ResumoLancamento) => void
}) {
  const depara = useDePara(loja.id, nota.fornecedor.cnpj || null)
  const jaLancada = useNotaLancada(loja.id, nota.chave)
  const lancar = useLancarNFe(loja.id)
  // Só o que o lojista mudou; o resto vem do casamento automático.
  const [ajustes, setAjustes] = useState<Record<number, Partial<Linha>>>({})

  const carregandoDePara = Boolean(nota.fornecedor.cnpj) && depara.isPending
  const linhas = nota.itens.map((item) => {
    const casamento = casarItem(item, produtos, depara.data ?? [])
    const ajuste = ajustes[item.numero] ?? {}
    // Preço sugerido acompanha o fator enquanto o lojista não digitar um preço.
    const base = linhaInicial(item, { ...casamento, fator: ajuste.fator ?? casamento.fator })
    return { item, casamento, linha: { ...base, ...ajuste } }
  })
  const ajustar = (n: number, parcial: Partial<Linha>) => setAjustes((a) => ({ ...a, [n]: { ...a[n], ...parcial } }))

  const opcoes = produtos.filter((p) => p.ativo).sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR'))
  const porId = new Map(produtos.map((p) => [p.id, p]))

  // Validação antes de lançar
  const problemas: string[] = []
  const skusNovos = new Map<string, number>()
  for (const { item, linha } of linhas) {
    if (!(linha.fator > 0)) problemas.push(`Item ${item.numero}: informe quantas unidades vêm em cada ${item.unidade}.`)
    if (!linha.produtoId) {
      if (!linha.nome.trim()) problemas.push(`Item ${item.numero}: informe o nome do produto novo.`)
      const sku = linha.sku.trim().toLowerCase()
      if (!sku) problemas.push(`Item ${item.numero}: informe o SKU do produto novo.`)
      else if (produtos.some((p) => p.sku.toLowerCase() === sku))
        problemas.push(`Item ${item.numero}: já existe um produto com o SKU ${linha.sku.trim()} — escolha-o na lista.`)
      else skusNovos.set(sku, (skusNovos.get(sku) ?? 0) + 1)
      if (!(linha.preco >= 0)) problemas.push(`Item ${item.numero}: preço inválido.`)
      if (!(linha.minimo >= 0)) problemas.push(`Item ${item.numero}: mínimo inválido.`)
    }
  }
  for (const [sku, n] of skusNovos) if (n > 1) problemas.push(`Dois produtos novos com o mesmo SKU (${sku.toUpperCase()}).`)

  const destinoDiferente =
    loja.cnpj && nota.destinatarioDoc && loja.cnpj.replace(/\D/g, '') !== nota.destinatarioDoc.replace(/\D/g, '')

  const confirmar = async () => {
    const itens: ItemLancamento[] = linhas.map(({ item, linha }) => {
      const { unidades, custoUnitario } = converterItem(item, linha.fator)
      return {
        codigo: item.codigo,
        ean: item.ean,
        descricao: item.descricao,
        quantidade: unidades,
        custo_unitario: Math.round(custoUnitario * 10000) / 10000,
        fator: linha.fator,
        produto_id: linha.produtoId || null,
        novo: linha.produtoId
          ? undefined
          : {
              nome: linha.nome.trim(),
              sku: linha.sku.trim(),
              // Sem conversão (KG, L, PCT avulso), o produto herda a unidade da nota; convertido, é vendido por UN.
              unidade: linha.fator === 1 ? item.unidade : 'UN',
              preco: linha.preco,
              minimo: linha.minimo,
            },
      }
    })
    try {
      const r = await lancar.mutateAsync({ nota, xml, itens })
      onLancada({
        numero: nota.numero,
        unidades: itens.reduce((a, i) => a + i.quantidade, 0),
        itens: itens.length,
        novos: itens.filter((i) => !i.produto_id).length,
        xmlSalvo: r.xmlSalvo,
      })
    } catch {
      /* mostrado abaixo */
    }
  }

  const totalUnidades = linhas.reduce((a, { item, linha }) => a + converterItem(item, linha.fator).unidades, 0)
  const bloqueada = Boolean(jaLancada.data)

  return (
    <section aria-label={`NF-e ${nota.numero}`} className="mt-5 rounded-xl border border-border bg-card shadow-card">
      <dl className="grid grid-cols-[repeat(auto-fit,minmax(170px,1fr))] gap-x-6 gap-y-3 border-b border-border p-5 text-sm">
        <div>
          <dt className="text-xs text-muted-foreground">NF-e</dt>
          <dd className="mt-0.5 font-semibold">nº {nota.numero}{nota.serie && <span className="font-normal text-muted-foreground"> · série {nota.serie}</span>}</dd>
        </div>
        <div className="min-[700px]:col-span-2">
          <dt className="text-xs text-muted-foreground">Fornecedor</dt>
          <dd className="mt-0.5 font-semibold">{nota.fornecedor.nome} <span className="font-normal text-muted-foreground">{cnpj(nota.fornecedor.cnpj)}</span></dd>
        </div>
        {nota.emitidaEm && (
          <div>
            <dt className="text-xs text-muted-foreground">Emitida em</dt>
            <dd className="mt-0.5 font-semibold">{dataHora(nota.emitidaEm)}</dd>
          </div>
        )}
        <div>
          <dt className="text-xs text-muted-foreground">Total</dt>
          <dd className="mt-0.5 font-semibold tabular-nums">{brl(nota.valorTotal)} <span className="font-normal text-muted-foreground">· {nota.itens.length} itens</span></dd>
        </div>
      </dl>
      <div className="grid gap-3 px-5 empty:hidden [&:not(:empty)]:pt-4">

      {bloqueada && (
        <Aviso role="alert" tom="erro">
          Esta NF-e já foi lançada em {dataHora(jaLancada.data!.created_at)}. Lançar de novo duplicaria o estoque.
        </Aviso>
      )}
      {destinoDiferente && (
        <Aviso role="status" tom="aviso">
          Atenção: esta nota foi emitida para outro CNPJ ({cnpj(nota.destinatarioDoc!)}), não o da sua loja.
        </Aviso>
      )}
      </div>

      {carregandoDePara ? (
        <p className="p-5 text-muted-foreground" role="status">Procurando os produtos no estoque…</p>
      ) : (
        <div className="mt-4 overflow-x-auto border-t border-border">
          <table className="tabela topo stack">
            <thead>
              <tr>
                <th>Item da nota</th>
                <th className="text-right!">Entra no estoque</th>
                <th className="text-right!">Custo/un</th>
                <th>Lançar em</th>
              </tr>
            </thead>
            <tbody>
              {linhas.map(({ item, casamento, linha }) => {
                const { unidades, custoUnitario } = converterItem(item, linha.fator)
                const mostraFator = linha.fator !== 1 || !UNIDADES_AVULSAS.has(item.unidade)
                const escolhido = linha.produtoId ? porId.get(linha.produtoId) : null
                const mudouEscolha = ajustes[item.numero]?.produtoId !== undefined
                return (
                  <tr key={item.numero}>
                    <td data-l="Item">
                      <span className="font-medium">{item.descricao}</span>
                      <div className="text-[13px] text-muted-foreground">
                        Cód. {item.codigo} · EAN {item.ean ?? 'sem código de barras'} · {qtd(item.quantidade)} {item.unidade} × {brl(item.valorUnitario)}
                      </div>
                    </td>
                    <td data-l="Entra" className="text-right whitespace-nowrap">
                      {mostraFator ? (
                        <label className="inline-flex items-center gap-1.5 text-sm">
                          <span>{qtd(item.quantidade)} {item.unidade} ×</span>
                          <Input
                            type="number"
                            min={1}
                            step="any"
                            className="min-h-9 w-16 text-right"
                            aria-label={`Unidades por ${item.unidade} — ${item.descricao}`}
                            value={Number.isFinite(linha.fator) ? linha.fator : ''}
                            onChange={(e) => ajustar(item.numero, { fator: e.target.valueAsNumber })}
                          />
                        </label>
                      ) : null}
                      <div className="font-semibold tabular-nums">= {qtd(unidades)} {linha.fator === 1 ? item.unidade.toLowerCase() : 'un'}</div>
                    </td>
                    <td data-l="Custo/un" className="text-right whitespace-nowrap tabular-nums">
                      {brl(custoUnitario)}
                      {escolhido && Math.abs(escolhido.custo - custoUnitario) >= 0.01 && (
                        <div className="text-[13px] text-muted-foreground">antes {brl(escolhido.custo)}</div>
                      )}
                    </td>
                    <td data-l="Lançar em" data-cheia className="min-[601px]:min-w-56">
                      <select
                        aria-label={`Produto do estoque para ${item.descricao}`}
                        value={linha.produtoId}
                        onChange={(e) => ajustar(item.numero, { produtoId: e.target.value })}
                        className="campo-select"
                      >
                        <option value="">➕ Criar produto novo</option>
                        {escolhido && !escolhido.ativo && <option value={escolhido.id}>{escolhido.nome} (desativado)</option>}
                        {opcoes.map((p) => (
                          <option key={p.id} value={p.id}>{p.nome} — {p.sku}</option>
                        ))}
                      </select>
                      <span className={cn('mt-1 block text-[13px]', linha.produtoId ? 'text-go-ink' : 'text-warn')}>
                        {linha.produtoId
                          ? mudouEscolha || !casamento.via ? 'Escolhido por você' : ROTULO_VIA[casamento.via]
                          : 'Produto novo'}
                      </span>
                      {!linha.produtoId && (
                        <div className="mt-2 grid grid-cols-2 gap-2 rounded-lg border border-border bg-surface p-2.5">
                          <label className="col-span-full grid gap-1 text-[13px] text-muted-foreground">
                            Nome
                            <Input value={linha.nome} onChange={(e) => ajustar(item.numero, { nome: e.target.value })} />
                          </label>
                          <label className="grid gap-1 text-[13px] text-muted-foreground">
                            SKU
                            <Input value={linha.sku} onChange={(e) => ajustar(item.numero, { sku: e.target.value })} />
                          </label>
                          <label className="grid gap-1 text-[13px] text-muted-foreground">
                            Mínimo
                            <Input
                              type="number"
                              min={0}
                              step="any"
                              value={Number.isFinite(linha.minimo) ? linha.minimo : ''}
                              onChange={(e) => ajustar(item.numero, { minimo: e.target.valueAsNumber })}
                            />
                          </label>
                          <label className="col-span-full grid gap-1 text-[13px] text-muted-foreground">
                            Preço de venda (R$) — sugerido com margem de 45%
                            <Input
                              type="number"
                              min={0}
                              step="0.01"
                              value={Number.isFinite(linha.preco) ? linha.preco : ''}
                              onChange={(e) => ajustar(item.numero, { preco: e.target.valueAsNumber })}
                            />
                          </label>
                        </div>
                      )}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
      )}

      {problemas.length > 0 && !bloqueada && (
        <ul role="alert" className="mx-5 mt-4 list-disc space-y-1 rounded-lg border border-bad/30 bg-bad-bg py-3 pr-3 pl-8 text-sm text-bad">
          {problemas.map((p) => <li key={p}>{p}</li>)}
        </ul>
      )}
      {lancar.error && <p role="alert" className="mx-5 mt-3 text-sm text-bad">{mensagemDeErro(lancar.error)}</p>}
      {depara.isError && <p role="alert" className="mx-5 mt-3 text-sm text-bad">{mensagemDeErro(depara.error)}</p>}

      <div className="mt-4 flex flex-wrap items-center justify-end gap-2.5 rounded-b-xl border-t border-border bg-surface px-5 py-4">
        <span className="mr-auto text-sm text-muted-foreground">
          {qtd(totalUnidades)} unidades em {linhas.length} produtos
        </span>
        <Button variant="outline" onClick={onDescartar} disabled={lancar.isPending}>Descartar</Button>
        <Button
          onClick={confirmar}
          disabled={lancar.isPending || carregandoDePara || bloqueada || jaLancada.isPending || problemas.length > 0}
        >
          {lancar.isPending ? 'Lançando…' : 'Confirmar entrada no estoque'}
        </Button>
      </div>
    </section>
  )
}
