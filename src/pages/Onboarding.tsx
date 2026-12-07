import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { TelaAuth } from '@/components/TelaAuth'
import { Aviso } from '@/components/ui/aviso'
import { Button } from '@/components/ui/button'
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
    <TelaAuth
      titulo="Cadastre sua loja"
      apoio="Com o WhatsApp do dono, avisamos quando um produto chegar ao mínimo que você definir."
      rodape={
        <Button variant="link" className="text-sm" onClick={() => supabase.auth.signOut()}>
          Sair
        </Button>
      }
    >
      <form onSubmit={enviar} className="grid gap-4" noValidate>
        <Label>
          Nome da loja
          <Input autoFocus placeholder="Mercadinho São José" aria-invalid={!!errors.nome} {...form.register('nome')} />
          <FieldError>{errors.nome?.message}</FieldError>
        </Label>
        <Label>
          <span>
            WhatsApp do dono <span className="font-normal text-muted-foreground">(opcional)</span>
          </span>
          <Input type="tel" inputMode="tel" placeholder="(27) 99999-0000" aria-invalid={!!errors.whatsapp} {...form.register('whatsapp')} />
          <FieldError>{errors.whatsapp?.message}</FieldError>
        </Label>

        {criar.error && <Aviso role="alert" tom="erro">{mensagemDeErro(criar.error)}</Aviso>}

        <Button type="submit" disabled={criar.isPending} className="mt-1">
          {criar.isPending ? 'Criando…' : 'Criar loja'}
        </Button>
      </form>
    </TelaAuth>
  )
}
