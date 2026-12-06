import { createClient, type SupabaseClient } from 'jsr:@supabase/supabase-js@2'

/** Cliente com service role: ignora RLS. Toda função que o usa valida a loja por conta própria. */
export function supabaseAdmin(): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
    auth: { persistSession: false, autoRefreshToken: false },
  })
}

/** Cliente agindo como o usuário que chamou (JWT do cabeçalho Authorization): respeita RLS. */
export function supabaseDoUsuario(req: Request): SupabaseClient {
  return createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_ANON_KEY')!, {
    global: { headers: { Authorization: req.headers.get('Authorization') ?? '' } },
    auth: { persistSession: false, autoRefreshToken: false },
  })
}
