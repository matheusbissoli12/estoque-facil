import { useEffect, useState, type ReactNode } from 'react'
import { AuthContext, type AuthState } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, carregando: true })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, carregando: false }))
    const { data } = supabase.auth.onAuthStateChange((evento, session) => {
      setState({ session, carregando: false })
      // Link de "esqueci minha senha": se o Supabase devolveu o usuário para outra página
      // (ex.: a raiz, quando /nova-senha não está nas Redirect URLs), leva para trocar a
      // senha — senão ele entraria logado sem definir a nova.
      if (evento === 'PASSWORD_RECOVERY' && window.location.pathname !== '/nova-senha') {
        window.location.replace('/nova-senha')
      }
    })
    return () => data.subscription.unsubscribe()
  }, [])

  return <AuthContext value={state}>{children}</AuthContext>
}
