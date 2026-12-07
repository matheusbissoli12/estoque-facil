import { useState } from 'react'
import { Monitor, Moon, Sun } from 'lucide-react'
import { aplicarTema, lerTema, proximoTema, ROTULO_TEMA, type Tema } from '@/lib/tema'
import { cn } from '@/lib/utils'

const ICONE = { sistema: Monitor, claro: Sun, escuro: Moon } as const

/** Alterna o tema: automático → claro → escuro. A escolha fica salva neste navegador. */
export function BotaoTema({ className }: { className?: string }) {
  const [tema, setTema] = useState<Tema>(lerTema)
  const Icone = ICONE[tema]
  const proximo = proximoTema(tema)
  const descricao = `Tema: ${ROTULO_TEMA[tema]}. Clique para ${proximo === 'sistema' ? 'seguir o sistema' : `usar o ${ROTULO_TEMA[proximo].toLowerCase()}`}.`

  return (
    <button
      type="button"
      onClick={() => {
        aplicarTema(proximo)
        setTema(proximo)
      }}
      className={cn('grid size-10 shrink-0 cursor-pointer place-items-center rounded-lg transition-colors outline-none focus-visible:ring-2 focus-visible:ring-go', className)}
      aria-label={descricao}
      title={descricao}
    >
      <Icone className="size-[18px]" aria-hidden />
    </button>
  )
}
