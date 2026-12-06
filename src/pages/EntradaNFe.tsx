import { useRef, useState, type DragEvent } from 'react'
import { Link } from 'react-router'
import { Cabecalho } from '@/components/AppLayout'
import { NFePreview, type ResumoLancamento } from '@/components/NFePreview'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { useLojaAtual } from '@/hooks/useLojaAtual'
import { useProdutos } from '@/hooks/useProdutos'
import { qtd } from '@/lib/format'
import { ErroNFe, parseNFe, type NotaNFe } from '@/lib/nfe-parser'
import { mensagemDeErro } from '@/lib/supabase'
import { cn } from '@/lib/utils'

/** XML de NF-e com muitos itens fica bem abaixo disso; acima, provavelmente é outro arquivo. */
const TAMANHO_MAXIMO = 5 * 1024 * 1024

type Estado =
  | { etapa: 'vazio'; erro?: string }
  | { etapa: 'conferir'; nota: NotaNFe; xml: string }
  | { etapa: 'lancada'; resumo: ResumoLancamento }

export default function EntradaNFe() {
  const loja = useLojaAtual()
  const produtos = useProdutos(loja.id)
  const [estado, setEstado] = useState<Estado>({ etapa: 'vazio' })
  const [arrastando, setArrastando] = useState(false)
  const entrada = useRef<HTMLInputElement>(null)

  async function ler(arquivo: File | undefined) {
    if (!arquivo) return
    if (arquivo.size > TAMANHO_MAXIMO) return setEstado({ etapa: 'vazio', erro: 'Arquivo grande demais para ser um XML de NF-e.' })
    if (!/\.xml$/i.test(arquivo.name) && !arquivo.type.includes('xml')) {
      return setEstado({ etapa: 'vazio', erro: 'Escolha o arquivo .xml da nota (não o PDF/DANFE).' })
    }
    try {
      const xml = await arquivo.text()
      setEstado({ etapa: 'conferir', nota: parseNFe(xml), xml })
    } catch (e) {
      setEstado({ etapa: 'vazio', erro: e instanceof ErroNFe ? e.message : 'Não foi possível ler o arquivo.' })
    }
  }

  const soltar = (e: DragEvent) => {
    e.preventDefault()
    setArrastando(false)
    ler(e.dataTransfer.files[0])
  }

  return (
    <>
      <Cabecalho
        titulo="Entrada por nota fiscal"
        apoio="Solte o XML da NF-e do fornecedor. Os itens são casados com o estoque por código e somados ao confirmar."
      />

      {estado.etapa === 'lancada' ? (
        <Card className="grid justify-items-start gap-3">
          <h2 className="text-xl font-bold">Entrada da NF-e {estado.resumo.numero} lançada</h2>
          <p>
            {qtd(estado.resumo.unidades)} unidades somadas ao estoque em {estado.resumo.itens} produto{estado.resumo.itens > 1 ? 's' : ''}
            {estado.resumo.novos > 0 && <> ({estado.resumo.novos} cadastrado{estado.resumo.novos > 1 ? 's' : ''} agora)</>}.
          </p>
          {!estado.resumo.xmlSalvo && (
            <p className="text-sm text-warn">O estoque foi lançado, mas a cópia do XML não foi guardada. Guarde o arquivo por garantia.</p>
          )}
          <div className="flex flex-wrap gap-2.5">
            <Button onClick={() => setEstado({ etapa: 'vazio' })}>Lançar outra nota</Button>
            <Link to="/estoque" className="inline-flex min-h-11 items-center rounded-[10px] border border-border bg-card px-4 font-semibold">
              Ver estoque
            </Link>
          </div>
        </Card>
      ) : (
        <>
          <div
            onDragOver={(e) => {
              e.preventDefault()
              setArrastando(true)
            }}
            onDragLeave={() => setArrastando(false)}
            onDrop={soltar}
            className={cn(
              'grid justify-items-center gap-3 rounded-2xl border-2 border-dashed border-go bg-mist px-5 text-center transition-colors',
              estado.etapa === 'conferir' ? 'py-4' : 'py-8',
              arrastando && 'bg-go text-white',
            )}
          >
            {estado.etapa === 'vazio' && (
              <>
                <b className="font-display text-xl">Arraste o XML da NF-e aqui</b>
                <span className={cn('text-sm', arrastando ? 'text-white' : 'text-muted-foreground')}>
                  É o arquivo .xml que o fornecedor manda por e-mail junto com o DANFE.
                </span>
              </>
            )}
            <Button variant={estado.etapa === 'conferir' ? 'outline' : 'default'} onClick={() => entrada.current?.click()}>
              {estado.etapa === 'conferir' ? 'Trocar arquivo' : 'Escolher arquivo .xml'}
            </Button>
            <input
              ref={entrada}
              type="file"
              accept=".xml,text/xml,application/xml"
              className="hidden"
              onChange={(e) => {
                ler(e.target.files?.[0])
                e.target.value = ''
              }}
            />
          </div>

          {estado.etapa === 'vazio' && estado.erro && (
            <p role="alert" className="mt-4 text-bad">{estado.erro}</p>
          )}
          {produtos.isError && <p role="alert" className="mt-4 text-bad">{mensagemDeErro(produtos.error)}</p>}

          {estado.etapa === 'conferir' &&
            (produtos.data ? (
              <NFePreview
                key={estado.nota.chave}
                loja={loja}
                nota={estado.nota}
                xml={estado.xml}
                produtos={produtos.data}
                onDescartar={() => setEstado({ etapa: 'vazio' })}
                onLancada={(resumo) => setEstado({ etapa: 'lancada', resumo })}
              />
            ) : (
              <p className="mt-4 text-muted-foreground" role="status">Carregando produtos…</p>
            ))}
        </>
      )}
    </>
  )
}
