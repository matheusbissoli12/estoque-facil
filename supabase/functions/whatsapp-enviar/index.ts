// Chamado pelo pg_cron a cada minuto (ver supabase/agendamentos.sql).
// Autenticação: Authorization: Bearer <CRON_SECRET>. Deploy com --no-verify-jwt.
import { json } from '../_shared/http.ts'
import { supabaseAdmin } from '../_shared/supabase-admin.ts'
import { criarProvider } from '../_shared/whatsapp.ts'
import { cronAutorizado } from '../_shared/cron.ts'
import { enviarFila, type MensagemFila } from './fila.ts'

Deno.serve(async (req) => {
  if (!cronAutorizado(req)) return json(401, { erro: 'Não autorizado.' })
  const db = supabaseAdmin()
  let provider
  try {
    provider = criarProvider((k) => Deno.env.get(k))
  } catch (e) {
    return json(503, { erro: (e as Error).message })
  }

  const resultado = await enviarFila({
    provider,
    async pegarPendentes(limite) {
      const { data, error } = await db.rpc('pegar_mensagens_pendentes', { p_limite: limite })
      if (error) throw error
      return (data ?? []) as MensagemFila[]
    },
    async numeroDoDono(lojaId) {
      const { data } = await db.from('lojas').select('whatsapp_dono').eq('id', lojaId).maybeSingle()
      return data?.whatsapp_dono ?? null
    },
    async ultimaRecebida(lojaId) {
      const { data } = await db
        .from('whatsapp_mensagens')
        .select('created_at')
        .eq('loja_id', lojaId)
        .eq('direcao', 'recebida')
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle()
      return data?.created_at ?? null
    },
    async marcar(id, campos) {
      const { error } = await db.from('whatsapp_mensagens').update(campos).eq('id', id)
      if (error) console.error('whatsapp-enviar marcar', id, error.message)
    },
  })
  return json(200, resultado)
})
