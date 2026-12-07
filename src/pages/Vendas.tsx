import { Plus, X } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Cabecalho } from '@/components/AppLayout'
import { Button } from '@/components/ui/button'
import { Badge } from '@/components/ui/badge'
import { Card, CardTitulo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useLojaAtual } from '@/hooks/useLojaAtual'
import { useProdutos, type Produto } from '@/hooks/useProdutos'
import { LIMITE_HISTORICO, useCancelarVenda, useRegistrarVenda, useVendasPeriodo, type Venda } from '@/hooks/useVendas'
import { brl, dataHora, qtd } from '@/lib/format'
import { mensagemDeErro } from '@/lib/supabase'
import { cn } from '@/lib/utils'
import {
  adicionarAoCarrinho,
  ROTULO_ORIGEM,
  ROTULO_PERIODO,
  totalCarrinho,
  validarCarrinho,
  type ItemCarrinho,
  type Periodo,
} from '@/lib/vendas'

export default function Vendas() {
  const loja = useLojaAtual()
  const produtos = useProdutos(loja.id)
  const [periodo, setPeriodo] = useState<Periodo>('hoje')

  return (
    <>
      <Cabecalho titulo="Vendas" apoio="Toda venda — manual ou vinda da loja — desconta o estoque na hora." />
      <div className="grid items-start gap-5 min-[901px]:grid-cols-[minmax(0,360px)_minmax(0,1fr)]">
        <NovaVenda lojaId={loja.id} produtos={(produtos.data ?? []).filter((p) => p.ativo)} carregando={produtos.isPending} />
        <Historico lojaId={loja.id} periodo={periodo} onPeriodo={setPeriodo} />
      </div>
    </>
  )
}

function NovaVenda({ lojaId, produtos, carregando }: { lojaId: string; produtos: Produto[]; carregando: boolean }) {
  const registrar = useRegistrarVenda(lojaId)
  const [carrinho, setCarrinho] = useState<ItemCarrinho[]>([])
  const [produtoId, setProdutoId] = useState('')
  const [quantidade, setQuantidade] = useState('1')
  const [preco, setPreco] = useState<string | null>(null) // null = usar o preço do cadastro
  const [aviso, setAviso] = useState<{ tipo: 'ok' | 'erro'; texto: string } | null>(null)

  const ordenados = useMemo(() => [...produtos].sort((a, b) => a.nome.localeCompare(b.nome, 'pt-BR')), [produtos])
  const porId = useMemo(() => new Map(produtos.map((p) => [p.id, p])), [produtos])
  const selecionado = porId.get(produtoId) ?? ordenados.find((p) => p.quantidade > 0) ?? ordenados[0]
  const noCarrinho = carrinho.find((i) => i.produtoId === selecionado?.id)?.quantidade ?? 0
  const precoAtual = preco ?? (selecionado ? selecionado.preco.toFixed(2) : '')

  const adicionar = () => {
    if (!selecionado) return
    const item = { produtoId: selecionado.id, quantidade: Number(quantidade.replace(',', '.')), preco: Number(precoAtual.replace(',', '.')) }
    const novo = adicionarAoCarrinho(carrinho, item)
    const erros = validarCarrinho(novo, produtos)
    if (erros.length) return setAviso({ tipo: 'erro', texto: erros[0] })
    setCarrinho(novo)
    setQuantidade('1')
    setPreco(null)
    setAviso(null)
  }

  const finalizar = async () => {
    const erros = validarCarrinho(carrinho, produtos)
    if (erros.length) return setAviso({ tipo: 'erro', texto: erros[0] })
    try {
      await registrar.mutateAsync(carrinho)
      setAviso({ tipo: 'ok', texto: `Venda de ${brl(totalCarrinho(carrinho))} registrada e estoque atualizado ✓` })
      setCarrinho([])
    } catch (e) {
      setAviso({ tipo: 'erro', texto: mensagemDeErro(e) })
    }
  }

  if (carregando) return <Card><p className="text-muted-foreground" role="status">Carregando produtos…</p></Card>
  if (!produtos.length) {
    return (
      <Card className="bg-mist">
        <h2 className="text-base font-semibold">Registrar venda manual</h2>
        <p className="mt-2 text-sm">Cadastre produtos no Estoque (ou dê entrada por NF-e) para lançar vendas.</p>
      </Card>
    )
  }

  return (
    <Card className="grid gap-3">
      <CardTitulo titulo="Registrar venda manual" apoio="Desconta o estoque assim que for registrada." />
      <form
        className="grid grid-cols-2 gap-3"
        onSubmit={(e) => {
          e.preventDefault()
          adicionar()
        }}
      >
        <Label className="col-span-full">
          Produto
          <select
            className="campo-select"
            value={selecionado?.id ?? ''}
            onChange={(e) => {
              setProdutoId(e.target.value)
              setPreco(null)
              setAviso(null)
            }}
          >
            {ordenados.map((p) => (
              <option key={p.id} value={p.id}>
                {p.nome} — {p.quantidade > 0 ? `${qtd(p.quantidade)} em estoque` : 'sem estoque'}
              </option>
            ))}
          </select>
        </Label>
        <Label>
          Quantidade
          <Input type="number" min={0} step="any" inputMode="decimal" value={quantidade} onChange={(e) => setQuantidade(e.target.value)} />
        </Label>
        <Label>
          Preço unit. (R$)
          <Input type="number" min={0} step="0.01" inputMode="decimal" value={precoAtual} onChange={(e) => setPreco(e.target.value)} />
        </Label>
        {selecionado && (
          <p className="col-span-full text-sm text-muted-foreground">
            Em estoque: {qtd(selecionado.quantidade)} {selecionado.unidade.toLowerCase()} · mínimo {qtd(selecionado.minimo)}
            {noCarrinho > 0 && <> · {qtd(noCarrinho)} já nesta venda</>}
          </p>
        )}
        <Button type="submit" variant="outline" className="col-span-full">
          <Plus className="size-4" aria-hidden /> Adicionar à venda
        </Button>
      </form>

      {carrinho.length > 0 && (
        <div className="rounded-lg border border-border bg-surface p-3">
          <ul className="grid gap-1.5" aria-label="Itens desta venda">
            {carrinho.map((i) => {
              const p = porId.get(i.produtoId)
              return (
                <li key={i.produtoId} className="flex items-center gap-2 text-sm">
                  <span className="flex-1">
                    {qtd(i.quantidade)}× {p?.nome ?? '—'} <span className="text-muted-foreground">a {brl(i.preco)}</span>
                  </span>
                  <span className="tabular-nums">{brl(i.quantidade * i.preco)}</span>
                  <button
                    type="button"
                    onClick={() => setCarrinho((c) => c.filter((x) => x.produtoId !== i.produtoId))}
                    className="grid size-8 cursor-pointer place-items-center rounded-lg text-muted-foreground hover:bg-muted focus-visible:outline-3 focus-visible:outline-ring"
                    aria-label={`Tirar ${p?.nome ?? 'item'} da venda`}
                  >
                    <X className="size-4" />
                  </button>
                </li>
              )
            })}
          </ul>
          <p className="mt-2 flex justify-between border-t border-border pt-2 font-semibold">
            <span>Total</span>
            <span className="tabular-nums">{brl(totalCarrinho(carrinho))}</span>
          </p>
        </div>
      )}

      {aviso && (
        <p role={aviso.tipo === 'erro' ? 'alert' : 'status'} className={cn('text-sm', aviso.tipo === 'erro' ? 'text-bad' : 'text-go-ink')}>
          {aviso.texto}
        </p>
      )}

      <Button onClick={finalizar} disabled={!carrinho.length || registrar.isPending}>
        {registrar.isPending ? 'Registrando…' : carrinho.length ? `Registrar venda · ${brl(totalCarrinho(carrinho))}` : 'Registrar venda'}
      </Button>
    </Card>
  )
}

function Historico({ lojaId, periodo, onPeriodo }: { lojaId: string; periodo: Periodo; onPeriodo: (p: Periodo) => void }) {
  const vendas = useVendasPeriodo(lojaId, periodo)
  const concluidas = (vendas.data ?? []).filter((v) => v.status === 'concluida')
  const total = concluidas.reduce((a, v) => a + v.total, 0)

  return (
    <Card>
      <CardTitulo titulo="Histórico">
        <div role="radiogroup" aria-label="Período" className="inline-flex rounded-lg bg-surface p-1 ring-1 ring-border ring-inset">
          {(Object.keys(ROTULO_PERIODO) as Periodo[]).map((p) => (
            <button
              key={p}
              type="button"
              role="radio"
              aria-checked={periodo === p}
              onClick={() => onPeriodo(p)}
              className={cn(
                'min-h-9 cursor-pointer rounded-md px-3 text-sm font-medium whitespace-nowrap text-muted-foreground transition-colors outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-go',
                periodo === p && 'bg-card text-foreground shadow-card',
              )}
            >
              {ROTULO_PERIODO[p]}
            </button>
          ))}
        </div>
      </CardTitulo>
      <dl className="my-4 grid grid-cols-3 divide-x divide-border rounded-lg border border-border" aria-live="polite">
        {[
          ['Total vendido', vendas.data ? brl(total) : '—'],
          ['Vendas', vendas.data ? String(concluidas.length) : '—'],
          ['Ticket médio', concluidas.length ? brl(total / concluidas.length) : '—'],
        ].map(([rotulo, valor]) => (
          <div key={rotulo} className="px-3.5 py-3">
            <dt className="text-xs text-muted-foreground">{rotulo}</dt>
            <dd className="mt-0.5 font-display text-lg font-bold whitespace-nowrap tabular-nums">{valor}</dd>
          </div>
        ))}
      </dl>

      {vendas.isPending ? (
        <p className="text-muted-foreground" role="status">Carregando vendas…</p>
      ) : vendas.isError && !vendas.data ? (
        <p className="text-bad" role="alert">{mensagemDeErro(vendas.error)}</p>
      ) : vendas.data.length === 0 ? (
        <p className="py-4 text-sm text-muted-foreground">Nenhuma venda {periodo === 'hoje' ? 'hoje' : 'neste período'}.</p>
      ) : (
        <div className="-mx-5 -mb-5 overflow-x-auto border-t border-border">
          <table className="tabela topo stack">
            <thead>
              <tr>
                <th>Data</th>
                <th>Origem</th>
                <th>Itens</th>
                <th className="text-right!">Total</th>
                <th><span className="sr-only">Ações</span></th>
              </tr>
            </thead>
            <tbody>
              {vendas.data.map((v) => (
                <LinhaVenda key={v.id} lojaId={lojaId} venda={v} />
              ))}
            </tbody>
          </table>
          {vendas.data.length >= LIMITE_HISTORICO && (
            <p className="px-5 py-3 text-[13px] text-muted-foreground">Mostrando as {LIMITE_HISTORICO} vendas mais recentes do período.</p>
          )}
        </div>
      )}
    </Card>
  )
}

function LinhaVenda({ lojaId, venda }: { lojaId: string; venda: Venda }) {
  const cancelar = useCancelarVenda(lojaId)
  const [confirmando, setConfirmando] = useState(false)
  const cancelada = venda.status === 'cancelada'
  const manual = venda.origem === 'manual'

  return (
    <>
      <tr className={cn(cancelada && 'text-muted-foreground', confirmando && '[&>td]:border-b-0')}>
        <td data-l="Data" className="whitespace-nowrap">{dataHora(venda.vendida_em)}</td>
        <td data-l="Origem">
          <Badge tom={manual ? 'neutro' : 'escuro'} title={venda.pedido_externo ? `Pedido ${venda.pedido_externo}` : undefined}>
            {ROTULO_ORIGEM[venda.origem] ?? venda.origem}
            {venda.pedido_externo && <span className="opacity-70">#{venda.pedido_externo}</span>}
          </Badge>
        </td>
        <td data-l="Itens" className={cn(cancelada && 'line-through')}>
          {venda.itens.map((i) => `${qtd(i.quantidade)}× ${i.produto}`).join(', ')}
        </td>
        <td data-l="Total" className="text-right whitespace-nowrap tabular-nums">
          <span className={cn(cancelada && 'line-through')}>{brl(venda.total)}</span>
          {cancelada && <div className="mt-1"><Badge tom="erro">Cancelada</Badge></div>}
        </td>
        <td data-l="" className="text-right">
          {manual && !cancelada && !confirmando && (
            <Button size="sm" variant="ghost" className="text-muted-foreground" onClick={() => setConfirmando(true)}>
              Cancelar
            </Button>
          )}
        </td>
      </tr>
      {confirmando && (
        <tr>
          <td colSpan={5} data-l="" data-cheia>
            <div role="group" aria-label="Confirmar cancelamento" className="flex flex-wrap items-center justify-end gap-2 rounded-lg bg-mist p-2.5">
              <span className="mr-auto text-sm">Cancelar esta venda e devolver os itens ao estoque?</span>
              <span className="flex gap-2">
                <Button size="sm" variant="outline" onClick={() => setConfirmando(false)} disabled={cancelar.isPending}>
                  Não
                </Button>
                <Button
                  size="sm"
                  variant="destructive"
                  disabled={cancelar.isPending}
                  onClick={() => cancelar.mutate(venda.id, { onSuccess: () => setConfirmando(false) })}
                >
                  {cancelar.isPending ? 'Cancelando…' : 'Sim, cancelar'}
                </Button>
              </span>
              {cancelar.isError && <p role="alert" className="basis-full text-right text-xs text-bad">{mensagemDeErro(cancelar.error)}</p>}
            </div>
          </td>
        </tr>
      )}
    </>
  )
}
