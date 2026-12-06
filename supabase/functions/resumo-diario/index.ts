// Chamado pelo pg_cron às 11:00 UTC (8h em Brasília) — ver supabase/agendamentos.sql.
// Para cada loja com resumo_diario = true, enfileira o resumo; o whatsapp-enviar manda
// (texto dentro da janela de 24h, template resumo_diario_estoque fora dela).
// Autenticação: Authorization: Bearer <CRON_SECRET>. Deploy com --no-verify-jwt.
import { cronAutorizado } from '../_shared/cron.ts'
import { json } from '../_shared/http.ts'
import { supabaseAdmin } from '../_shared/supabase-admin.ts'
import { montarResumo, ontemBrasilia, TEMPLATE_RESUMO } from './resumo.ts'

Deno.serve(async (req) => {
  if (!cronAutorizado(req)) return json(401, { erro: 'Não autorizado.' })
  const db = supabaseAdmin()
  const { inicioIso, fimIso, rotulo } = ontemBrasilia()

  const { data: lojas, error } = await db.from('lojas').select('id').eq('resumo_diario', true).not('whatsapp_dono', 'is', null)
  if (error) return json(500, { erro: error.message })

  const resultado = { enfileirados: 0, ja_enviados: 0, erros: 0 }
  for (const loja of lojas ?? []) {
    try {
      // Rodou duas vezes no mesmo dia? Não duplica.
      const { count } = await db
        .from('whatsapp_mensagens')
        .select('id', { count: 'exact', head: true })
        .eq('loja_id', loja.id)
        .eq('tipo', 'resumo')
        .gte('created_at', fimIso)
      if (count) {
        resultado.ja_enviados++
        continue
      }
      const [vendas, criticos] = await Promise.all([
        db.rpc('resumo_vendas', { p_loja: loja.id, p_inicio: inicioIso, p_fim: fimIso }),
        db.rpc('produtos_criticos', { p_loja: loja.id }),
      ])
      if (vendas.error) throw vendas.error
      if (criticos.error) throw criticos.error
      const { texto, parametros } = montarResumo(rotulo, vendas.data, criticos.data ?? [])
      const { error: e2 } = await db.from('whatsapp_mensagens').insert({
        loja_id: loja.id, direcao: 'enviada', tipo: 'resumo', texto, template: TEMPLATE_RESUMO, parametros,
      })
      if (e2) throw e2
      resultado.enfileirados++
    } catch (e) {
      console.error('resumo-diario', loja.id, e)
      resultado.erros++
    }
  }
  return json(200, resultado)
})
