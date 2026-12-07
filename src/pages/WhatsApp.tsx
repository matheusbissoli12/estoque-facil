import { useState } from 'react'
import { Cabecalho } from '@/components/AppLayout'
import { NivelEstoque } from '@/components/NivelEstoque'
import { Button } from '@/components/ui/button'
import { Aviso } from '@/components/ui/aviso'
import { Card, CardTitulo } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { FieldError, Label } from '@/components/ui/label'
import type { Loja } from '@/hooks/useLoja'
import { useLojaAtual } from '@/hooks/useLojaAtual'
import { useProdutos } from '@/hooks/useProdutos'
import { useAtualizarAviso, useMensagensWhatsApp, type MensagemWhatsApp } from '@/hooks/useWhatsApp'
import { escalaNivel, FATOR_PERTO, porCriticidade } from '@/lib/estoque'
import { normalizarWhatsApp } from '@/lib/format'
import { mensagemDeErro } from '@/lib/supabase'
import { cn } from '@/lib/utils'

/** Número do WhatsApp da loja (Cloud API), para o dono saber para onde mandar mensagem. Opcional. */
const NUMERO_ASSISTENTE = import.meta.env.VITE_WHATSAPP_NUMERO as string | undefined

/** "+5527999990000" → "+55 27 99999-0000" */
function formatarFone(e164: string) {
  const d = e164.replace(/\D/g, '')
  const m = /^55(\d{2})(\d{4,5})(\d{4})$/.exec(d)
  return m ? `+55 ${m[1]} ${m[2]}-${m[3]}` : e164
}

export default function WhatsApp() {
  const loja = useLojaAtual()
  return (
    <>
      <Cabecalho
        titulo="IA no WhatsApp"
        apoio="O dono recebe o aviso quando um produto chega ao mínimo que ele mesmo definiu — e pode perguntar sobre o estoque."
      />
      <div className="grid items-start gap-5 min-[901px]:grid-cols-[minmax(0,1fr)_minmax(0,380px)]">
        <div className="grid gap-5">
          <Configuracao key={loja.whatsapp_dono ?? ''} loja={loja} />
          <Disparos loja={loja} />
        </div>
        <Conversa loja={loja} />
      </div>
    </>
  )
}

function Configuracao({ loja }: { loja: Loja }) {
  const atualizar = useAtualizarAviso(loja.id)
  const [fone, setFone] = useState(loja.whatsapp_dono ? formatarFone(loja.whatsapp_dono) : '')
  const [erroFone, setErroFone] = useState<string>()
  const [salvo, setSalvo] = useState(false)

  const salvarFone = () => {
    const limpo = fone.trim()
    const e164 = limpo ? normalizarWhatsApp(limpo) : null
    if (limpo && !e164) return setErroFone('Use DDD + número, ex.: (27) 99999-0000.')
    setErroFone(undefined)
    if (e164 === loja.whatsapp_dono) return
    atualizar.mutate({ whatsapp_dono: e164 }, { onSuccess: () => setSalvo(true) })
  }

  return (
    <Card className="grid gap-3.5">
      <CardTitulo titulo="Configuração do aviso" apoio="Para onde vão os avisos e quando eles saem" />
      <form
        className="grid gap-1"
        onSubmit={(e) => {
          e.preventDefault()
          salvarFone()
        }}
      >
        <Label>
          WhatsApp do dono
          <span className="flex gap-2">
            <Input
              type="tel"
              inputMode="tel"
              placeholder="(27) 99999-0000"
              value={fone}
              aria-invalid={!!erroFone}
              onChange={(e) => {
                setFone(e.target.value)
                setSalvo(false)
              }}
            />
            <Button type="submit" variant="outline" disabled={atualizar.isPending}>Salvar</Button>
          </span>
        </Label>
        <FieldError>{erroFone}</FieldError>
        {salvo && !atualizar.isPending && <span role="status" className="text-[13px] font-normal text-go-ink">Número salvo ✓</span>}
      </form>

      <Interruptor
        rotulo="Avisar automaticamente ao atingir o mínimo"
        apoio="Uma mensagem por produto, quando ele cruza o mínimo."
        ligado={loja.alerta_ativo}
        onMudar={(v) => atualizar.mutate({ alerta_ativo: v })}
      />
      <Interruptor
        rotulo="Mandar resumo diário às 8h"
        apoio="Vendas de ontem e produtos no mínimo."
        ligado={loja.resumo_diario}
        onMudar={(v) => atualizar.mutate({ resumo_diario: v })}
      />
      <Label>
        Regra de aviso
        <select
          className="campo-select font-normal"
          value={loja.alerta_regra}
          onChange={(e) => atualizar.mutate({ alerta_regra: e.target.value as Loja['alerta_regra'] })}
        >
          <option value="eq">Quando a quantidade ficar igual ou abaixo do mínimo</option>
          <option value="near">Já avisar quando faltar 20% para o mínimo</option>
        </select>
      </Label>

      {atualizar.isError && <p role="alert" className="text-sm text-bad">{mensagemDeErro(atualizar.error)}</p>}
      {!loja.whatsapp_dono && (
        <Aviso tom="aviso">Cadastre o WhatsApp do dono para receber os avisos.</Aviso>
      )}
      <p className="text-[13px] text-muted-foreground">
        Os mínimos de cada produto ficam na aba Estoque. Cada produto avisa uma vez ao cruzar o mínimo e volta a avisar depois de
        reposto.
        {NUMERO_ASSISTENTE && (
          <>
            {' '}Para conversar com a assistente, mande uma mensagem do WhatsApp do dono para <b>{NUMERO_ASSISTENTE}</b>.
          </>
        )}
      </p>
    </Card>
  )
}

/** Produtos que já estão (ou vão estar, pela regra escolhida) na faixa de aviso. */
function Disparos({ loja }: { loja: Loja }) {
  const produtos = useProdutos(loja.id)
  const fator = loja.alerta_regra === 'near' ? FATOR_PERTO : 1
  const lista = porCriticidade((produtos.data ?? []).filter((p) => p.ativo && p.minimo > 0 && p.quantidade <= p.minimo * fator))
  const escala = escalaNivel(lista)
  return (
    <Card>
      <CardTitulo titulo="Produtos na faixa de aviso" apoio={loja.alerta_regra === 'near' ? 'No mínimo ou a até 20% dele' : 'No mínimo ou abaixo'} />
      <div className="mt-2">
        {lista.map((p) => (
          <NivelEstoque key={p.id} nome={p.nome} quantidade={p.quantidade} minimo={p.minimo} escala={escala} />
        ))}
        {produtos.data && !lista.length && <p className="text-sm text-muted-foreground">Nenhum produto no mínimo agora.</p>}
      </div>
    </Card>
  )
}

const ROTULO_STATUS: Partial<Record<MensagemWhatsApp['status'], string>> = {
  pendente: 'na fila',
  enviando: 'enviando…',
  erro: 'não enviada',
}

function hora(iso: string) {
  return new Intl.DateTimeFormat('pt-BR', { timeZone: 'America/Sao_Paulo', day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit' }).format(new Date(iso))
}

/** *negrito* do WhatsApp vira <b>; o resto é texto puro (sem HTML). */
function TextoWhatsApp({ texto }: { texto: string }) {
  const partes = texto.split(/(\*[^*\n]+\*)/g)
  return <>{partes.map((p, i) => (/^\*[^*\n]+\*$/.test(p) ? <b key={i}>{p.slice(1, -1)}</b> : p))}</>
}

function Conversa({ loja }: { loja: Loja }) {
  const msgs = useMensagensWhatsApp(loja.id)
  return (
    <section aria-label="Conversa no WhatsApp" className="rounded-[28px] bg-[#0b141a] p-2.5 shadow-pop ring-1 ring-black/5 min-[901px]:sticky min-[901px]:top-6">
      <div className="flex items-center gap-2.5 px-3 py-2.5 text-[#e9edef]">
        <i className="block size-8.5 rounded-full bg-go" aria-hidden />
        <div>
          <b>Estoque Fácil · IA</b>
          <div className="text-xs opacity-70">{loja.whatsapp_dono ? formatarFone(loja.whatsapp_dono) : 'sem número do dono'}</div>
        </div>
      </div>
      <div className="flex h-[480px] flex-col-reverse overflow-y-auto rounded-[18px] bg-[light-dark(#efeae2,#111b21)] p-3.5">
        {/* column-reverse: abre já rolado para a mensagem mais recente */}
        <div className="flex flex-col gap-2">
          {msgs.isPending && <p className="text-center text-sm text-[#667781]">Carregando…</p>}
          {msgs.isError && !msgs.data && <p role="alert" className="text-center text-sm text-bad">{mensagemDeErro(msgs.error)}</p>}
          {msgs.data?.length === 0 && (
            <p className="m-auto max-w-64 py-10 text-center text-sm text-[#667781]">
              Nenhuma mensagem ainda. Os avisos de estoque baixo e as conversas com a assistente aparecem aqui.
            </p>
          )}
          {msgs.data?.map((m) => {
            const doDono = m.direcao === 'recebida'
            const status = ROTULO_STATUS[m.status]
            return (
              <div
                key={m.id}
                className={cn(
                  'relative max-w-[85%] rounded-lg px-2.5 pt-2 pb-5 text-sm whitespace-pre-line text-[#111b21]',
                  // largura mínima para o horário (e o status) não passar por cima do texto curto
                  status ? 'min-w-40' : 'min-w-24',
                  doDono ? 'self-end bg-[#d9fdd3]' : 'bg-white',
                )}
              >
                <TextoWhatsApp texto={m.texto} />
                {m.status === 'erro' && m.erro && <span className="mt-1 block text-xs text-bad">Motivo: {m.erro}</span>}
                <small className="absolute right-2 bottom-0.5 text-[11px] text-[#667781]">
                  {status && <span className={cn('mr-1.5', m.status === 'erro' && 'text-bad')} title={m.erro ?? undefined}>{status}</span>}
                  {hora(m.created_at)}
                </small>
              </div>
            )
          })}
        </div>
      </div>
      <p className="px-3 pt-2.5 pb-1 text-xs text-[#8696a0]">
        O dono conversa pelo próprio WhatsApp; aqui é só o histórico.
      </p>
    </section>
  )
}

/** Interruptor liga/desliga (checkbox nativo por baixo, para teclado e leitor de tela). */
function Interruptor({ rotulo, apoio, ligado, onMudar }: { rotulo: string; apoio?: string; ligado: boolean; onMudar: (v: boolean) => void }) {
  return (
    <label className="flex cursor-pointer items-center justify-between gap-4 rounded-lg border border-border p-3.5 hover:bg-surface">
      <span>
        <span className="block text-sm font-medium">{rotulo}</span>
        {apoio && <span className="block text-[13px] text-muted-foreground">{apoio}</span>}
      </span>
      <input type="checkbox" role="switch" className="peer sr-only" checked={ligado} onChange={(e) => onMudar(e.target.checked)} />
      <span
        aria-hidden
        className="relative h-6 w-11 shrink-0 rounded-full bg-border-strong transition-colors peer-checked:bg-go peer-focus-visible:ring-3 peer-focus-visible:ring-go/30 after:absolute after:top-0.5 after:left-0.5 after:size-5 after:rounded-full after:bg-white after:shadow after:transition-transform peer-checked:after:translate-x-5"
      />
    </label>
  )
}
