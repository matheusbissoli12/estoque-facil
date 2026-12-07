import { zodResolver } from '@hookform/resolvers/zod'
import { useForm } from 'react-hook-form'
import { Link, useNavigate } from 'react-router'
import { z } from 'zod'
import { Marca } from '@/components/Marca'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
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

  return (
    <main className="grid min-h-screen place-items-center bg-mist px-4 py-10">
      <div className="w-full max-w-[420px] space-y-6">
        <Marca className="justify-center" />
        <Card className="space-y-5 p-6">
          {carregando ? (
            <p className="text-muted-foreground" role="status">Carregando…</p>
          ) : !session ? (
            <div className="space-y-3">
              <h1 className="text-2xl font-bold">Link inválido ou vencido</h1>
              <p className="text-sm text-muted-foreground">
                O link para trocar a senha vale por pouco tempo e só pode ser usado uma vez. Peça um novo na tela de login.
              </p>
              <Link to="/login" className="inline-flex min-h-11 items-center rounded-[10px] bg-primary px-4 font-semibold text-primary-foreground">
                Ir para o login
              </Link>
            </div>
          ) : (
            <>
              <div className="space-y-1">
                <h1 className="text-2xl font-bold">Crie uma senha nova</h1>
                <p className="text-sm text-muted-foreground">Para {session.user.email}.</p>
              </div>
              <form onSubmit={salvar} className="grid gap-3" noValidate>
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
                {errors.root && <p role="alert" className="text-sm text-bad">{errors.root.message}</p>}
                <Button type="submit" disabled={isSubmitting} className="mt-1">
                  {isSubmitting ? 'Salvando…' : 'Salvar senha e entrar'}
                </Button>
              </form>
            </>
          )}
        </Card>
      </div>
    </main>
  )
}
