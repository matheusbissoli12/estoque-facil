import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { useNavigate } from 'react-router'
import { z } from 'zod'
import { TelaAuth } from '@/components/TelaAuth'
import { Aviso } from '@/components/ui/aviso'
import { Button, LinkBotao } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FieldError, Label } from '@/components/ui/label'
import { useAuth } from '@/hooks/useAuth'
import { mensagemDeErro, supabase } from '@/lib/supabase'
import { MIN_SENHA } from '@/lib/senha'

const schema = z
  .object({
    senha: z.string().min(MIN_SENHA, `Use pelo menos ${MIN_SENHA} caracteres.`),
    confirmar: z.string(),
  })
  .refine((d) => d.senha === d.confirmar, { path: ['confirmar'], message: 'As senhas não são iguais.' })
type Dados = z.infer<typeof schema>

/**
 * Destino do link "esqueci minha senha". O Supabase já abre a sessão a partir do link
 * (fluxo implícito); aqui o usuário só define a senha nova.
 */
export default function NovaSenha() {
  const { session, carregando } = useAuth()
  const navigate = useNavigate()
  const form = useForm<Dados>({ resolver: zodResolver(schema), defaultValues: { senha: '', confirmar: '' } })
  const { errors, isSubmitting } = form.formState

  const salvar = form.handleSubmit(async ({ senha }) => {
    const { error } = await supabase.auth.updateUser({ password: senha })
    if (error) return form.setError('root', { message: mensagemDeErro(error) })
    navigate('/', { replace: true })
  })

  if (carregando) {
    return (
      <TelaAuth titulo="Crie uma senha nova">
        <p className="text-muted-foreground" role="status">Carregando…</p>
      </TelaAuth>
    )
  }

  if (!session) {
    return (
      <TelaAuth
        titulo="Link inválido ou vencido"
        apoio="O link para trocar a senha vale por pouco tempo e só pode ser usado uma vez. Peça um novo na tela de login."
      >
        <LinkBotao to="/login" className="w-full">Ir para o login</LinkBotao>
      </TelaAuth>
    )
  }

  return (
    <TelaAuth titulo="Crie uma senha nova" apoio={<>Para <b className="font-medium text-foreground">{session.user.email}</b>.</>}>
      <form onSubmit={salvar} className="grid gap-4" noValidate>
        <Label>
          Senha nova
          <Input type="password" autoComplete="new-password" autoFocus aria-invalid={!!errors.senha} {...form.register('senha')} />
          <FieldError>{errors.senha?.message}</FieldError>
        </Label>
        <Label>
          Repita a senha
          <Input type="password" autoComplete="new-password" aria-invalid={!!errors.confirmar} {...form.register('confirmar')} />
          <FieldError>{errors.confirmar?.message}</FieldError>
        </Label>
        {errors.root && <Aviso role="alert" tom="erro">{errors.root.message}</Aviso>}
        <Button type="submit" disabled={isSubmitting} className="mt-1">
          {isSubmitting ? 'Salvando…' : 'Salvar senha e entrar'}
        </Button>
      </form>
    </TelaAuth>
  )
}
