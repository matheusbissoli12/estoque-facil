import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { Marca } from '@/components/Marca'
import { RodapeLegal } from '@/components/RodapeLegal'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { FieldError, Label } from '@/components/ui/label'
import { useCriarLoja } from '@/hooks/useLoja'
import { normalizarWhatsApp } from '@/lib/format'
import { mensagemDeErro, supabase } from '@/lib/supabase'

const schema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome da loja.').max(80, 'Use até 80 caracteres.'),
  whatsapp: z
    .string()
    .trim()
    .refine((v) => v === '' || normalizarWhatsApp(v) !== null, 'Use DDD + número, ex.: (27) 99999-0000.'),
})
type Dados = z.infer<typeof schema>

export default function Onboarding() {
  const navigate = useNavigate()
  const criar = useCriarLoja()
  const form = useForm<Dados>({ resolver: zodResolver(schema), defaultValues: { nome: '', whatsapp: '' } })
  const { errors } = form.formState

  const enviar = form.handleSubmit(async ({ nome, whatsapp }) => {
    await criar.mutateAsync({ nome, whatsapp: whatsapp ? normalizarWhatsApp(whatsapp) : null })
    navigate('/', { replace: true })
  })

  return (
    <main className="grid min-h-screen place-items-center bg-mist px-4 py-10">
      <div className="w-full max-w-[460px] space-y-6">
        <Marca className="justify-center" />
        <Card className="space-y-5 p-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold">Cadastre sua loja</h1>
            <p className="text-sm text-muted-foreground">
              Com o WhatsApp do dono, avisamos quando um produto chegar ao mínimo que você definir.
            </p>
          </div>

          <form onSubmit={enviar} className="grid gap-3" noValidate>
            <Label>
              Nome da loja
              <Input autoFocus placeholder="Mercadinho São José" aria-invalid={!!errors.nome} {...form.register('nome')} />
              <FieldError>{errors.nome?.message}</FieldError>
            </Label>
            <Label>
              WhatsApp do dono (opcional)
              <Input type="tel" inputMode="tel" placeholder="(27) 99999-0000" aria-invalid={!!errors.whatsapp} {...form.register('whatsapp')} />
              <FieldError>{errors.whatsapp?.message}</FieldError>
            </Label>

            {criar.error && <p role="alert" className="text-sm text-bad">{mensagemDeErro(criar.error)}</p>}

            <Button type="submit" disabled={criar.isPending} className="mt-1">
              {criar.isPending ? 'Criando…' : 'Criar loja'}
            </Button>
          </form>
        </Card>
        <p className="text-center text-sm">
          <Button variant="link" onClick={() => supabase.auth.signOut()}>Sair</Button>
        </p>
        <RodapeLegal />
      </div>
    </main>
  )
}
