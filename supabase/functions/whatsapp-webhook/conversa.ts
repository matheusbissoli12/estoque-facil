// Uma mensagem recebida do dono: acha a loja, trata o "sim" de uma ação pendente
// e, no resto, pergunta à IA. Sem dependências de Deno (testável no Vitest).
import { variantesNumeroBR, type MensagemRecebida, type WhatsAppProvider } from '../_shared/whatsapp.ts'
import { RESPOSTA_FALHA, type Turno } from './assistente.ts'

export type LojaDono = { id: string; nome: string; whatsapp_dono: string; whatsapp_dono_usuario: string | null }

export type Pendencia ={ tipo: 'ajustar_minimo'; dados: { produto_id: string; nome: string; minimo_atual: number; novo_minimo: number }; criada_em: string }

export interface DepsConversa {
  provider: WhatsAppProvider
  /**
   * Loja do dono: primeiro pelo ID de usuário já aprendido (whatsapp_dono_usuario),
   * depois pelo número (whatsapp_dono, com/sem o 9 extra).
   */
  lojaDoDono(contato: { usuario: string | null; numeros: string[] }): Promise<LojaDono | null>
  /** Guarda o ID de usuário do dono (só o servidor grava; ver migration 0008). */
  aprenderUsuario(lojaId: string, usuario: string): Promise<void>
  /** Grava a mensagem recebida; false se o wa_id já existia (reenvio da Meta). */
  gravarRecebida(lojaId: string, waId: string, texto: string, quando: string): Promise<boolean>
  gravarEnviada(lojaId: string, texto: string, waId: string | null, erro: string | null): Promise<void>
  /** Conversa recente (24h), sem a mensagem que acabou de chegar. */
  historico(lojaId: string, excluirWaId: string): Promise<Turno[]>
  pendencia(lojaId: string): Promise<Pendencia | null>
  apagarPendencia(lojaId: string): Promise<void>
  ajustarMinimo(lojaId: string, produtoId: string, minimo: number): Promise<boolean>
  /** Chama a IA (assistente.responder já configurado para a loja). */
  perguntarIA(loja: { id: string; nome: string }, historico: Turno[], texto: string): Promise<string>
}

/** Validade da pergunta "confirma?" — depois disso, "sim" não executa nada. */
export const VALIDADE_PENDENCIA_MS = 15 * 60 * 1000

const normalizar = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().replace(/[^a-z ]/g, '').trim()
const SIM = new Set(['sim', 's', 'confirmo', 'confirmar', 'confirma', 'pode', 'pode sim', 'ok', 'isso', 'sim pode', 'sim confirmo'])
const NAO = new Set(['nao', 'n', 'cancela', 'cancelar', 'deixa', 'esquece', 'nao precisa'])

const fmt = (v: number) => new Intl.NumberFormat('pt-BR', { maximumFractionDigits: 3 }).format(v)

export type Desfecho = 'ignorada' | 'repetida' | 'confirmada' | 'cancelada' | 'respondida'

export async function processarRecebida(
  d: DepsConversa,
  msg: MensagemRecebida,
  agora = Date.now(),
): Promise<Desfecho> {
  // Dono desconhecido: ignora sem responder (não vira canal aberto para qualquer um).
  // Só pelo ID de usuário, sem número, só reconhece quem já foi aprendido antes.
  const loja = await d.lojaDoDono({ usuario: msg.usuario, numeros: msg.de ? variantesNumeroBR(msg.de) : [] })
  if (!loja) return 'ignorada'
  if (!(await d.gravarRecebida(loja.id, msg.id, msg.texto, msg.quando))) return 'repetida'

  // Número e ID juntos de um dono reconhecido pelo número: guarda o ID para quando
  // ele adotar nome de usuário e a Meta parar de mandar o número.
  if (msg.de && msg.usuario && loja.whatsapp_dono_usuario !== msg.usuario) {
    await d.aprenderUsuario(loja.id, msg.usuario)
  }

  const responder = async (texto: string) => {
    try {
      // Responde a quem escreveu: pelo número exato (no Brasil a Meta pode mudar o
      // prefixo) ou, sem número, pelo ID de usuário (campo "recipient").
      const r = await d.provider.enviarTexto(msg.de ?? msg.usuario!, texto)
      await d.gravarEnviada(loja.id, texto, r.id, null)
    } catch (e) {
      await d.gravarEnviada(loja.id, texto, null, (e as Error).message)
    }
  }

  const pend = await d.pendencia(loja.id)
  if (pend) {
    const valida = agora - Date.parse(pend.criada_em) < VALIDADE_PENDENCIA_MS
    const resposta = normalizar(msg.texto)
    await d.apagarPendencia(loja.id)
    if (valida && SIM.has(resposta)) {
      const ok = await d.ajustarMinimo(loja.id, pend.dados.produto_id, pend.dados.novo_minimo)
      await responder(
        ok
          ? `Pronto ✅ O mínimo de *${pend.dados.nome}* agora é *${fmt(pend.dados.novo_minimo)}* (era ${fmt(pend.dados.minimo_atual)}).`
          : `Não consegui mudar o mínimo de *${pend.dados.nome}*. O produto ainda existe? Tente pelo painel.`,
      )
      return 'confirmada'
    }
    if (valida && NAO.has(resposta)) {
      await responder(`Ok, não mudei nada. O mínimo de *${pend.dados.nome}* continua *${fmt(pend.dados.minimo_atual)}*.`)
      return 'cancelada'
    }
    // Outra mensagem (ou confirmação vencida): a pergunta caduca e a conversa segue.
  }

  let texto: string
  try {
    texto = await d.perguntarIA(loja, await d.historico(loja.id, msg.id), msg.texto)
  } catch (e) {
    console.error('IA', e)
    texto = RESPOSTA_FALHA
  }
  await responder(texto)
  return 'respondida'
}
