import { createClient } from '@supabase/supabase-js'
import type { Database } from './database.types'

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY as string | undefined

/** false quando o .env.local ainda não foi preenchido — o App mostra instruções. */
export const supabaseConfigurado = Boolean(url && anonKey)

// Tipos do banco gerados do projeto: `npm run db:types:remoto` (ou `db:types` com o banco local).
export const supabase = createClient<Database>(url ?? 'http://localhost:54321', anonKey ?? 'sem-chave', {
  auth: { persistSession: true, autoRefreshToken: true },
})

/** Mensagem legível para erros do Postgres/PostgREST mostrados ao lojista. */
export function mensagemDeErro(e: unknown): string {
  const msg = (e as { message?: string })?.message ?? String(e)
  if (msg.includes('Invalid login credentials')) return 'E-mail ou senha incorretos.'
  if (msg.includes('User already registered')) return 'Já existe uma conta com este e-mail. Entre com sua senha.'
  if (msg.includes('Password should be at least')) return 'A senha precisa ter pelo menos 6 caracteres.'
  if (msg.includes('Email not confirmed')) return 'Confirme seu e-mail pelo link que enviamos antes de entrar.'
  if (msg.includes('lojas_whatsapp_dono_unico')) return 'Este WhatsApp já está ligado a outra loja.'
  if (msg.includes('produtos_loja_id_sku_key')) return 'Já existe um produto com este SKU na loja.'
  if (msg.includes('produtos_quantidade_check')) return 'O estoque não pode ficar negativo.'
  // Mensagens do banco já escritas para o lojista ("Só há 3 un de Café em estoque", "Esta NF-e já foi lançada...")
  if (msg.includes('Failed to fetch') || msg.includes('Failed to send a request')) return 'Sem conexão com o servidor. Verifique sua internet.'
  return msg
}
