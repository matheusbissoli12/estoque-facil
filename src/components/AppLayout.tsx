import { Suspense, type ReactNode } from 'react'
import { ArrowLeftRight, FileInput, LayoutDashboard, LogOut, MessageCircle, Package, Plug, type LucideIcon } from 'lucide-react'
import { NavLink, Outlet } from 'react-router'
import { BotaoTema } from '@/components/BotaoTema'
import { Marca } from '@/components/Marca'
import { useAuth } from '@/hooks/useAuth'
import type { Loja } from '@/hooks/useLoja'
import { useProdutos, useRealtimeLoja } from '@/hooks/useProdutos'
import { situacao } from '@/lib/estoque'
import { supabase } from '@/lib/supabase'
import { cn } from '@/lib/utils'

type Aba = { to: string; rotulo: string; icone: LucideIcon; end?: boolean }

const GRUPOS: { titulo: string; abas: Aba[] }[] = [
  {
    titulo: 'Operação',
    abas: [
      { to: '/', rotulo: 'Painel', icone: LayoutDashboard, end: true },
      { to: '/estoque', rotulo: 'Estoque', icone: Package },
      { to: '/entrada', rotulo: 'Entrada por NF-e', icone: FileInput },
      { to: '/vendas', rotulo: 'Vendas', icone: ArrowLeftRight },
    ],
  },
  {
    titulo: 'Automação',
    abas: [
      { to: '/whatsapp', rotulo: 'IA no WhatsApp', icone: MessageCircle },
      { to: '/integracoes', rotulo: 'Integrações', icone: Plug },
    ],
  },
]

/** Barra lateral escura + área de trabalho; no celular (≤ 860px) a barra vira linha rolável no topo. */
export function AppLayout({ loja }: { loja: Loja }) {
  useRealtimeLoja(loja.id)
  const { session } = useAuth()
  const produtos = useProdutos(loja.id)
  const abaixo = (produtos.data ?? []).filter((p) => p.ativo && situacao(p) === 'low').length

  return (
    <div className="grid min-h-screen grid-cols-1 grid-rows-[auto_1fr] min-[861px]:grid-cols-[248px_minmax(0,1fr)] min-[861px]:grid-rows-1">
      <nav
        aria-label="Seções"
        className="sticky top-0 z-10 flex items-center gap-1 overflow-x-auto [scrollbar-width:none] bg-side px-3 py-2 text-side-foreground min-[861px]:h-screen min-[861px]:flex-col min-[861px]:items-stretch min-[861px]:overflow-y-auto min-[861px]:px-3 min-[861px]:py-5"
      >
        <Marca className="shrink-0 pr-3 text-white min-[861px]:px-2 min-[861px]:pr-2 min-[861px]:pb-6" />
        {GRUPOS.map((g) => (
          <div key={g.titulo} className="contents min-[861px]:mb-5 min-[861px]:grid min-[861px]:gap-0.5">
            <p className="hidden px-2.5 pb-1.5 text-[11px] font-semibold tracking-[0.08em] text-side-muted uppercase min-[861px]:block">
              {g.titulo}
            </p>
            {g.abas.map((a) => (
              <NavLink
                key={a.to}
                to={a.to}
                end={a.end}
                className={({ isActive }) =>
                  cn(
                    'group relative flex min-h-10 shrink-0 items-center gap-3 rounded-lg px-2.5 text-sm font-medium whitespace-nowrap text-side-muted transition-colors outline-none hover:bg-side-hover hover:text-white focus-visible:ring-2 focus-visible:ring-go',
                    isActive && 'bg-side-hover text-white',
                  )
                }
              >
                {({ isActive }) => (
                  <>
                    {isActive && <i className="absolute inset-y-2 -left-3 hidden w-[3px] rounded-r bg-go min-[861px]:block" aria-hidden />}
                    <a.icone className={cn('size-[18px]', isActive ? 'text-go' : 'opacity-80')} aria-hidden />
                    <span className="flex-1">{a.rotulo}</span>
                    {a.to === '/estoque' && abaixo > 0 && (
                      <span
                        className="grid h-5 min-w-5 place-items-center rounded-full bg-bad px-1.5 text-[11px] font-semibold text-white tabular-nums"
                        aria-label={`${abaixo} abaixo do mínimo`}
                      >
                        {abaixo}
                      </span>
                    )}
                  </>
                )}
              </NavLink>
            ))}
          </div>
        ))}

        <div className="ml-auto flex shrink-0 items-center gap-2.5 pl-2 min-[861px]:mt-auto min-[861px]:ml-0 min-[861px]:rounded-lg min-[861px]:border min-[861px]:border-side-border min-[861px]:p-2.5">
          <span
            className="hidden size-9 shrink-0 place-items-center rounded-lg bg-go/15 font-display text-sm font-bold text-go min-[861px]:grid"
            aria-hidden
          >
            {iniciais(loja.nome)}
          </span>
          <span className="hidden min-w-0 flex-1 leading-tight min-[861px]:block">
            <span className="block truncate text-sm font-medium text-white" title={loja.nome}>{loja.nome}</span>
            <span className="block truncate text-xs text-side-muted" title={session?.user.email}>{session?.user.email}</span>
          </span>
          <BotaoTema className="-mr-1.5 text-side-muted hover:bg-side-hover hover:text-white" />
          <button
            onClick={() => supabase.auth.signOut()}
            className="grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg text-side-muted transition-colors outline-none hover:bg-side-hover hover:text-white focus-visible:ring-2 focus-visible:ring-go"
            aria-label="Sair"
            title="Sair"
          >
            <LogOut className="size-[18px]" />
          </button>
        </div>
      </nav>
      <main className="mx-auto w-full max-w-[1280px] px-[max(3.5vw,16px)] py-[clamp(20px,3vw,36px)]">
        <Suspense fallback={<Carregando />}>
          <Outlet />
        </Suspense>
      </main>
    </div>
  )
}

/** "Mercadinho São José" → "MS" */
function iniciais(nome: string) {
  const p = nome.trim().split(/\s+/).filter((w) => w.length > 2 || /^[A-ZÀ-Ú]/.test(w))
  return ((p[0]?.[0] ?? '') + (p[1]?.[0] ?? '')).toUpperCase() || '·'
}

/** Esqueleto enquanto a tela carrega. */
export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div role="status" className="grid gap-4">
      <span className="sr-only">{texto}</span>
      <div className="h-8 w-64 animate-pulse rounded-lg bg-border/70" />
      <div className="h-4 w-96 max-w-full animate-pulse rounded bg-border/50" />
      <div className="mt-2 h-48 animate-pulse rounded-xl bg-border/40" />
    </div>
  )
}

/** Cabeçalho padrão das páginas (título + linha de apoio + ações). */
export function Cabecalho({ titulo, apoio, children }: { titulo: string; apoio?: ReactNode; children?: ReactNode }) {
  return (
    <header className="mb-7 flex flex-wrap items-end justify-between gap-4">
      <div className="max-w-3xl">
        <h1 className="text-[clamp(24px,2.6vw,30px)] font-bold">{titulo}</h1>
        {apoio && <p className="mt-1.5 text-sm text-muted-foreground">{apoio}</p>}
      </div>
      {children && <div className="flex flex-wrap gap-2.5">{children}</div>}
    </header>
  )
}
