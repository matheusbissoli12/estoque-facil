import { Package, Pencil, Plus, Search } from 'lucide-react'
import { useMemo, useState } from 'react'
import { Cabecalho, Carregando } from '@/components/AppLayout'
import { ProdutoDialog } from '@/components/ProdutoDialog'
import { SituacaoTag } from '@/components/SituacaoTag'
import { Badge } from '@/components/ui/badge'
import { Button, LinkBotao } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input, Select } from '@/components/ui/input'
import { useLojaAtual } from '@/hooks/useLojaAtual'
import { useAtualizarMinimo, useProdutos, type Produto } from '@/hooks/useProdutos'
import { combinaBusca, situacao } from '@/lib/estoque'
import { brl, qtd } from '@/lib/format'
import { mensagemDeErro } from '@/lib/supabase'

type Filtro = '' | 'low' | 'near' | 'inativos'

export default function Estoque() {
  const loja = useLojaAtual()
  const produtos = useProdutos(loja.id)
  const [busca, setBusca] = useState('')
  const [filtro, setFiltro] = useState<Filtro>('')
  const [dialogo, setDialogo] = useState<{ aberto: boolean; produto: Produto | null }>({ aberto: false, produto: null })

  const lista = useMemo(() => {
    const todos = produtos.data ?? []
    return todos.filter((p) => {
      if (filtro === 'inativos') return !p.ativo && combinaBusca(p, busca)
      if (!p.ativo) return false
      if (filtro && situacao(p) !== filtro) return false
      return combinaBusca(p, busca)
    })
  }, [produtos.data, busca, filtro])

  const abrir = (produto: Produto | null) => setDialogo({ aberto: true, produto })
  const temProdutos = (produtos.data ?? []).some((p) => p.ativo)

  return (
    <>
      <Cabecalho titulo="Estoque" apoio="Edite o mínimo direto na tabela; o alerta do WhatsApp usa esse número.">
        <Button onClick={() => abrir(null)}>
          <Plus className="size-4" aria-hidden /> Produto manual
        </Button>
      </Cabecalho>

      {produtos.isPending ? (
        <Carregando texto="Carregando produtos…" />
      ) : produtos.isError && !produtos.data ? (
        <p className="text-bad" role="alert">{mensagemDeErro(produtos.error)}</p>
      ) : !temProdutos && filtro !== 'inativos' ? (
        <Card className="grid justify-items-center gap-3 border-dashed px-6 py-12 text-center shadow-none">
          <span className="grid size-12 place-items-center rounded-xl bg-mist text-go-ink" aria-hidden>
            <Package className="size-6" />
          </span>
          <h2 className="text-lg font-semibold">Nenhum produto ainda</h2>
          <p className="max-w-md text-sm text-muted-foreground">
            O jeito mais rápido é dar entrada pela nota fiscal do fornecedor: os itens viram produtos com quantidade e custo.
          </p>
          <div className="mt-1 flex flex-wrap justify-center gap-2.5">
            <LinkBotao to="/entrada">Entrada por NF-e</LinkBotao>
            <Button variant="outline" onClick={() => abrir(null)}>Cadastrar à mão</Button>
          </div>
        </Card>
      ) : (
        <Card className="overflow-hidden p-0">
          <div className="flex flex-wrap items-center gap-2.5 border-b border-border p-3">
            <span className="relative w-full max-w-80">
              <Search className="pointer-events-none absolute top-1/2 left-3 size-4 -translate-y-1/2 text-muted-foreground" aria-hidden />
              <Input
                className="pl-9"
              placeholder="Buscar por nome, SKU ou EAN"
              aria-label="Buscar"
              value={busca}
              onChange={(e) => setBusca(e.target.value)}
              />
            </span>
            <Select
              aria-label="Filtro"
              value={filtro}
              onChange={(e) => setFiltro(e.target.value as Filtro)}
              className="w-auto"
            >
              <option value="">Todos</option>
              <option value="low">Abaixo do mínimo</option>
              <option value="near">Perto do mínimo</option>
              <option value="inativos">Desativados</option>
            </Select>
            <span className="ml-auto text-[13px] text-muted-foreground tabular-nums">
              {lista.length} produto{lista.length === 1 ? '' : 's'}
            </span>
          </div>

          <div className="overflow-x-auto">
            <table className="tabela stack">
              <thead>
                <tr>
                  <th>SKU</th>
                  <th>Produto</th>
                  <th className="text-right!">Qtd</th>
                  <th className="text-right!">Mínimo</th>
                  <th className="text-right!">Custo</th>
                  <th className="text-right!">Preço</th>
                  <th>Situação</th>
                  <th><span className="sr-only">Ações</span></th>
                </tr>
              </thead>
              <tbody>
                {lista.map((p) => (
                  <tr key={p.id} className={p.ativo ? '' : 'opacity-60'}>
                    <td data-l="SKU" className="font-mono text-[13px] whitespace-nowrap text-muted-foreground">{p.sku}</td>
                    <td data-l="Produto" className="font-medium">{p.nome}</td>
                    <td data-l="Qtd" className="text-right whitespace-nowrap tabular-nums">
                      {qtd(p.quantidade)} <span className="text-[13px] text-muted-foreground">{p.unidade}</span>
                    </td>
                    <td data-l="Mínimo" className="text-right">
                      <MinimoInput lojaId={loja.id} produto={p} />
                    </td>
                    <td data-l="Custo" className="text-right whitespace-nowrap tabular-nums">{brl(p.custo)}</td>
                    <td data-l="Preço" className="text-right whitespace-nowrap tabular-nums">{brl(p.preco)}</td>
                    <td data-l="Situação">{p.ativo ? <SituacaoTag quantidade={p.quantidade} minimo={p.minimo} /> : <Badge>Desativado</Badge>}</td>
                    <td data-l="" className="text-right">
                      <Button variant="ghost" size="sm" className="text-muted-foreground hover:text-foreground" onClick={() => abrir(p)} aria-label={`Editar ${p.nome}`}>
                        <Pencil className="size-3.5" aria-hidden /> Editar
                      </Button>
                    </td>
                  </tr>
                ))}
                {lista.length === 0 && (
                  <tr>
                    <td colSpan={8} className="py-10 text-center! text-muted-foreground">Nenhum produto encontrado.</td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Card>
      )}

      <ProdutoDialog
        lojaId={loja.id}
        produto={dialogo.produto}
        aberto={dialogo.aberto}
        onFechar={() => setDialogo((d) => ({ ...d, aberto: false }))}
      />
    </>
  )
}

/** Mínimo editável na linha: salva ao sair do campo ou com Enter; Esc desfaz. */
function MinimoInput({ lojaId, produto }: { lojaId: string; produto: Produto }) {
  const atualizar = useAtualizarMinimo(lojaId)
  const [valor, setValor] = useState<string | null>(null) // null = mostrando o valor do banco
  const exibido = valor ?? String(produto.minimo)

  const salvar = () => {
    if (valor === null) return
    const n = Number(valor.replace(',', '.'))
    setValor(null)
    if (valor.trim() === '' || !Number.isFinite(n) || n < 0 || n === produto.minimo) return
    atualizar.mutate({ id: produto.id, minimo: n })
  }

  return (
    <span className="inline-grid justify-items-end gap-0.5">
      <Input
        type="number"
        min={0}
        step="any"
        inputMode="decimal"
        className="min-h-9 w-20 text-right tabular-nums"
        aria-label={`Mínimo de ${produto.nome}`}
        value={exibido}
        onChange={(e) => setValor(e.target.value)}
        onBlur={salvar}
        onKeyDown={(e) => {
          if (e.key === 'Enter') e.currentTarget.blur()
          if (e.key === 'Escape') setValor(null)
        }}
        disabled={!produto.ativo}
      />
      {atualizar.isError && <span className="text-xs text-bad" role="alert">Não salvou. Tente de novo.</span>}
    </span>
  )
}
