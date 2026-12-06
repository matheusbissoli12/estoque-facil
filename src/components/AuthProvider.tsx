import { useEffect, useState, type ReactNode } from 'react'
import { AuthContext, type AuthState } from '@/hooks/useAuth'
import { supabase } from '@/lib/supabase'

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({ session: null, carregando: true })

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => setState({ session: data.session, carregando: false }))
    const { data } = supabase.auth.onAuthStateChange((_evento, session) => setState({ session, carregando: false }))
    return () => data.subscription.unsubscribe()
  }, [])

  return <AuthContext value={state}>{children}</AuthContext>
}
