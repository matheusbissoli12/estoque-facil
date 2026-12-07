import { lazy, Suspense } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router'
import { AppLayout } from '@/components/AppLayout'
import { useAuth } from '@/hooks/useAuth'
import { useLoja } from '@/hooks/useLoja'
import { mensagemDeErro, supabaseConfigurado } from '@/lib/supabase'
import Login from '@/pages/Login'
import Onboarding from '@/pages/Onboarding'

// Cada tela da área logada vira um arquivo à parte, baixado só quando aberta:
// o login abre rápido mesmo no celular. O carregamento aparece no AppLayout (Suspense).
const Painel = lazy(() => import('@/pages/Painel'))
const Estoque = lazy(() => import('@/pages/Estoque'))
const EntradaNFe = lazy(() => import('@/pages/EntradaNFe'))
const Vendas = lazy(() => import('@/pages/Vendas'))
const WhatsApp = lazy(() => import('@/pages/WhatsApp'))
const Integracoes = lazy(() => import('@/pages/Integracoes'))
// Telas públicas (sem login).
const NovaSenha = lazy(() => import('@/pages/NovaSenha'))
const Termos = lazy(() => import('@/pages/Termos'))
const Privacidade = lazy(() => import('@/pages/Privacidade'))

function Carregando() {
  return <div className="grid min-h-screen place-items-center text-muted-foreground" role="status">Carregando…</div>
}

/** Logado + com loja → app. Logado sem loja → onboarding. Sem login → /login. */
function AreaLogada({ onboarding = false }: { onboarding?: boolean }) {
  const { session, carregando } = useAuth()
  const loja = useLoja()

  if (carregando) return <Carregando />
  if (!session) return <Navigate to="/login" replace />
  if (loja.isPending) return <Carregando />
  if (loja.isError) return <div className="p-8 text-bad" role="alert">{mensagemDeErro(loja.error)}</div>

  if (onboarding) return loja.data ? <Navigate to="/" replace /> : <Onboarding />
  if (!loja.data) return <Navigate to="/onboarding" replace />
  return <AppLayout loja={loja.data} />
}

function ConfigurarEnv() {
  return (
    <main className="mx-auto max-w-xl space-y-3 p-8">
      <h1 className="text-2xl font-bold">Falta configurar o Supabase</h1>
      <p>
        Copie <code>.env.example</code> para <code>.env.local</code> e preencha <code>VITE_SUPABASE_URL</code> e{' '}
        <code>VITE_SUPABASE_ANON_KEY</code> (o <code>npx supabase status</code> mostra os valores do banco local).
      </p>
    </main>
  )
}

export default function App() {
  if (!supabaseConfigurado) return <ConfigurarEnv />
  return (
    <BrowserRouter>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/nova-senha" element={<Suspense fallback={<Carregando />}><NovaSenha /></Suspense>} />
        <Route path="/termos" element={<Suspense fallback={<Carregando />}><Termos /></Suspense>} />
        <Route path="/privacidade" element={<Suspense fallback={<Carregando />}><Privacidade /></Suspense>} />
        <Route path="/onboarding" element={<AreaLogada onboarding />} />
        <Route element={<AreaLogada />}>
          <Route index element={<Painel />} />
          <Route path="estoque" element={<Estoque />} />
          <Route path="entrada" element={<EntradaNFe />} />
          <Route path="vendas" element={<Vendas />} />
          <Route path="whatsapp" element={<WhatsApp />} />
          <Route path="integracoes" element={<Integracoes />} />
        </Route>
        <Route path="*" element={<Navigate to="/" replace />} />
      </Routes>
    </BrowserRouter>
  )
}
