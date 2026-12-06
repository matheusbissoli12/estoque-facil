import type { Session } from '@supabase/supabase-js'
import { createContext, useContext } from 'react'

export type AuthState = { session: Session | null; carregando: boolean }
export const AuthContext = createContext<AuthState>({ session: null, carregando: true })

/** Sessão do Supabase Auth (null = deslogado). */
export const useAuth = () => useContext(AuthContext)
