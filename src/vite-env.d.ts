/// <reference types="vite/client" />

interface ImportMetaEnv {
  readonly VITE_SUPABASE_URL: string
  readonly VITE_SUPABASE_ANON_KEY: string
  /** Número do WhatsApp da loja (Cloud API), exibido na tela IA no WhatsApp. Opcional. */
  readonly VITE_WHATSAPP_NUMERO?: string
}
