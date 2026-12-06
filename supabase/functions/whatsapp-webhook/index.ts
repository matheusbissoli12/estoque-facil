// Webhook do WhatsApp Cloud API (Meta).
//   GET  → verificação (hub.mode=subscribe, hub.verify_token, hub.challenge)
//   POST → mensagens do dono; responde 200 na hora e processa em segundo plano.
// Secrets: WHATSAPP_VERIFY_TOKEN, WHATSAPP_APP_SECRET, WHATSAPP_TOKEN, WHATSAPP_PHONE_ID,
//          ANTHROPIC_API_KEY, IA_MODELO (opcional, padrão claude-sonnet-5-5).
// Deploy: npx supabase functions deploy whatsapp-webhook --no-verify-jwt
import Anthropic from 'npm:@anthropic-ai/sdk'
import { json } from '../_shared/http.ts'
import { supabaseAdmin } from '../_shared/supabase-admin.ts'
import { assinaturaMetaConfere, criarProvider, textosRecebidos } from '../_shared/whatsapp.ts'
import { responder, type ChamarModelo, type Turno } from './assistente.ts'
import { processarRecebida, type DepsConversa, type Pendencia } from './conversa.ts'
import type { ConsultasLoja } from './ferramentas.ts'

declare const EdgeRuntime: { waitUntil(p: Promise<unknown>): void }

const MODELO = Deno.env.get('IA_MODELO') ?? 'claude-sonnet-5-5'
const anthropic = new Anthropic()

/**
 * Chamada ao modelo. Esforço baixo: respostas curtas de chat. No Sonnet 5.5, liga o
 * fallback do servidor para recusas por engano (o Haiku 5.5 não tem fallback).
 */
const chamarModelo: ChamarModelo = ({ system, messages, tools }) =>
  anthropic.beta.messages.create({
    model: MODELO,
    max_tokens: 4000,
    system,
    tools,
    messages,
    output_config: { effort: 'low' },
    cache_control: { type: 'ephemeral' },
    ...(MODELO === 'claude-sonnet-5-5' ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
  })

/** "Agora: sábado, 06/12/2026 14:30 (Brasília). Hoje = 2026-12-06." — vai junto com a pergunta, não no system (cache). */
function contextoData(agora = new Date()) {
  const fuso = 'America/Sao_Paulo'
  const legivel = new Intl.DateTimeFormat('pt-BR', { timeZone: fuso, weekday: 'long', day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' }).format(agora)
  const iso = new Intl.DateTimeFormat('en-CA', { timeZone: fuso, year: 'numeric', month: '2-digit', day: '2-digit' }).format(agora)
  return `[Agora: ${legivel} (horário de Brasília). Hoje = ${iso}.]`
}

Deno.serve(async (req) => {
  const url = new URL(req.url)

  if (req.method === 'GET') {
    const ok = url.searchParams.get('hub.mode') === 'subscribe' && url.searchParams.get('hub.verify_token') === Deno.env.get('WHATSAPP_VERIFY_TOKEN')
    return ok ? new Response(url.searchParams.get('hub.challenge') ?? '', { status: 200 }) : new Response('Forbidden', { status: 403 })
  }
  if (req.method !== 'POST') return json(405, { erro: 'Use POST.' })

  const cru = await req.text()
  if (!(await assinaturaMetaConfere(cru, req.headers.get('X-Hub-Signature-256'), Deno.env.get('WHATSAPP_APP_SECRET') ?? ''))) {
    return json(401, { erro: 'Assinatura inválida.' })
  }
  let corpo: unknown
  try {
    corpo = JSON.parse(cru)
  } catch {
    return json(400, { erro: 'JSON inválido.' })
  }

  const recebidas = textosRecebidos(corpo)
  if (recebidas.length) {
    const deps = criarDeps()
    // A Meta espera 200 rápido; a IA pode levar alguns segundos.
    EdgeRuntime.waitUntil(
      (async () => {
        for (const m of recebidas) {
          try {
            await processarRecebida(deps, m)
          } catch (e) {
            console.error('whatsapp-webhook', m.id, e)
          }
        }
      })(),
    )
  }
  return json(200, { recebido: true })
})

function criarDeps(): DepsConversa {
  const db = supabaseAdmin()
  const provider = criarProvider((k) => Deno.env.get(k))

  const consultas = (lojaId: string): ConsultasLoja => ({
    async buscarProdutos(busca) {
      const { data, error } = await db.rpc('buscar_produtos', { p_loja: lojaId, p_busca: busca })
      if (error) throw error
      return data ?? []
    },
    async produtosCriticos() {
      const { data, error } = await db.rpc('produtos_criticos', { p_loja: lojaId })
      if (error) throw error
      return data ?? []
    },
    async resumoVendas(inicioIso, fimIso) {
      const { data, error } = await db.rpc('resumo_vendas', { p_loja: lojaId, p_inicio: inicioIso, p_fim: fimIso })
      if (error) throw error
      return data
    },
    async guardarPendencia(tipo, dados) {
      const { error } = await db.from('whatsapp_acoes_pendentes').upsert({ loja_id: lojaId, tipo, dados, criada_em: new Date().toISOString() })
      if (error) throw error
    },
  })

  return {
    provider,
    async lojaDoDono({ usuario, numeros }) {
      const campos = 'id, nome, whatsapp_dono, whatsapp_dono_usuario'
      if (usuario) {
        const { data } = await db.from('lojas').select(campos).eq('whatsapp_dono_usuario', usuario).maybeSingle()
        if (data) return data
      }
      if (!numeros.length) return null
      const { data } = await db.from('lojas').select(campos).in('whatsapp_dono', numeros).limit(1).maybeSingle()
      return data
    },
    async aprenderUsuario(lojaId, usuario) {
      // Conflito no índice único (o ID já está noutra loja) não impede a conversa.
      const { error } = await db.from('lojas').update({ whatsapp_dono_usuario: usuario }).eq('id', lojaId)
      if (error) console.error('aprenderUsuario', lojaId, error.message)
    },
    async gravarRecebida(lojaId, waId, texto, quando) {
      const { error } = await db.from('whatsapp_mensagens').insert({
        loja_id: lojaId, direcao: 'recebida', tipo: 'chat', texto, status: 'recebida', wa_id: waId, created_at: quando,
      })
      if (error?.code === '23505') return false // reenvio da Meta
      if (error) throw error
      return true
    },
    async gravarEnviada(lojaId, texto, waId, erro) {
      await db.from('whatsapp_mensagens').insert({
        loja_id: lojaId, direcao: 'enviada', tipo: 'chat', texto, wa_id: waId, erro,
        status: erro ? 'erro' : 'enviada', enviada_em: erro ? null : new Date().toISOString(),
      })
    },
    async historico(lojaId, excluirWaId) {
      const { data } = await db
        .from('whatsapp_mensagens')
        .select('direcao, texto, status, wa_id')
        .eq('loja_id', lojaId)
        .in('status', ['enviada', 'recebida'])
        .gte('created_at', new Date(Date.now() - 24 * 3600 * 1000).toISOString())
        .order('created_at', { ascending: false })
        .limit(13)
      return (data ?? [])
        .filter((m) => m.wa_id !== excluirWaId)
        .slice(0, 12)
        .reverse()
        .map((m): Turno => ({ papel: m.direcao === 'recebida' ? 'dono' : 'assistente', texto: m.texto }))
    },
    async pendencia(lojaId) {
      const { data } = await db.from('whatsapp_acoes_pendentes').select('tipo, dados, criada_em').eq('loja_id', lojaId).maybeSingle()
      return data as Pendencia | null
    },
    async apagarPendencia(lojaId) {
      await db.from('whatsapp_acoes_pendentes').delete().eq('loja_id', lojaId)
    },
    async ajustarMinimo(lojaId, produtoId, minimo) {
      const { data, error } = await db.from('produtos').update({ minimo }).eq('id', produtoId).eq('loja_id', lojaId).select('id')
      return !error && (data?.length ?? 0) === 1
    },
    async perguntarIA(loja, historico, texto) {
      const r = await responder(chamarModelo, consultas(loja.id), loja.nome, historico, texto, contextoData())
      return r.texto
    },
  }
}
