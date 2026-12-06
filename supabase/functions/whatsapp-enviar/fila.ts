import { dentroDaJanela, ErroWhatsApp, type WhatsAppProvider } from '../_shared/whatsapp.ts'

export type MensagemFila = {
  id: string
  loja_id: string
  texto: string
  template: string | null
  parametros: string[] | null
  tentativas: number
}

export interface DepsFila {
  provider: WhatsAppProvider
  pegarPendentes(limite: number): Promise<MensagemFila[]>
  numeroDoDono(lojaId: string): Promise<string | null>
  /** Última mensagem recebida do dono (abre a janela de 24h), ISO ou null. */
  ultimaRecebida(lojaId: string): Promise<string | null>
  marcar(id: string, campos: { status: 'enviada' | 'erro' | 'pendente'; erro?: string | null; wa_id?: string; enviada_em?: string }): Promise<void>
}

/** Depois disso, erro transitório vira erro definitivo. */
export const MAX_TENTATIVAS = 3

/**
 * Envia o que está na fila. Dentro da janela de 24h manda o texto completo;
 * fora dela, o template aprovado com as variáveis. Se o texto voltar com
 * "fora da janela" (relógio diferente da Meta), tenta o template na hora.
 */
export async function enviarFila(d: DepsFila, limite = 50) {
  const resultado = { enviadas: 0, erros: 0, reagendadas: 0 }
  const janelas = new Map<string, string | null>()

  for (const m of await d.pegarPendentes(limite)) {
    const para = await d.numeroDoDono(m.loja_id)
    if (!para) {
      await d.marcar(m.id, { status: 'erro', erro: 'Loja sem WhatsApp do dono cadastrado.' })
      resultado.erros++
      continue
    }
    if (!janelas.has(m.loja_id)) janelas.set(m.loja_id, await d.ultimaRecebida(m.loja_id))
    const porTemplate = () => {
      if (!m.template) throw new ErroWhatsApp('Fora da janela de 24h e a mensagem não tem template aprovado.', null, true, false)
      return d.provider.enviarTemplate(para, m.template, m.parametros ?? [])
    }

    try {
      let r
      if (dentroDaJanela(janelas.get(m.loja_id) ?? null)) {
        try {
          r = await d.provider.enviarTexto(para, m.texto)
        } catch (e) {
          if (e instanceof ErroWhatsApp && e.foraDaJanela) r = await porTemplate()
          else throw e
        }
      } else {
        r = await porTemplate()
      }
      await d.marcar(m.id, { status: 'enviada', erro: null, wa_id: r.id, enviada_em: new Date().toISOString() })
      resultado.enviadas++
    } catch (e) {
      const transitorio = e instanceof ErroWhatsApp && e.transitorio && m.tentativas < MAX_TENTATIVAS
      await d.marcar(m.id, { status: transitorio ? 'pendente' : 'erro', erro: (e as Error).message })
      if (transitorio) resultado.reagendadas++
      else resultado.erros++
    }
  }
  return resultado
}
