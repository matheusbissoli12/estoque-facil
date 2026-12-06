import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Navigate } from 'react-router'
import { z } from 'zod'
import { Marca } from '@/components/Marca'
import { Button } from '@/components/ui/button'
import { Card } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { FieldError, Label } from '@/components/ui/label'
import { useAuth } from '@/hooks/useAuth'
import { mensagemDeErro, supabase } from '@/lib/supabase'

const schema = z.object({
  email: z.email('Informe um e-mail válido.'),
  senha: z.string().min(6, 'A senha precisa ter pelo menos 6 caracteres.'),
})
type Dados = z.infer<typeof schema>

export default function Login() {
  const { session } = useAuth()
  const [modo, setModo] = useState<'entrar' | 'criar'>('entrar')
  const [aviso, setAviso] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null)
  const form = useForm<Dados>({ resolver: zodResolver(schema), defaultValues: { email: '', senha: '' } })
  const { errors, isSubmitting } = form.formState

  if (session) return <Navigate to="/" replace />

  const enviar = form.handleSubmit(async ({ email, senha }) => {
    setAviso(null)
    if (modo === 'entrar') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
      if (error) setAviso({ tipo: 'erro', texto: mensagemDeErro(error) })
      return
    }
    const { data, error } = await supabase.auth.signUp({
      email,
      password: senha,
      options: { emailRedirectTo: `${window.location.origin}/onboarding` },
    })
    if (error) return setAviso({ tipo: 'erro', texto: mensagemDeErro(error) })
    // Com confirmação de e-mail ligada, não vem sessão: o lojista precisa clicar no link.
    if (!data.session) setAviso({ tipo: 'ok', texto: `Enviamos um link de confirmação para ${email}. Abra o e-mail para ativar sua conta.` })
  })

  return (
    <main className="grid min-h-screen place-items-center bg-mist px-4 py-10">
      <div className="w-full max-w-[420px] space-y-6">
        <Marca className="justify-center" />
        <Card className="space-y-5 p-6">
          <div className="space-y-1">
            <h1 className="text-2xl font-bold">{modo === 'entrar' ? 'Entrar na sua loja' : 'Criar sua conta'}</h1>
            <p className="text-sm text-muted-foreground">
              {modo === 'entrar'
                ? 'Controle de estoque com aviso no WhatsApp.'
                : 'Leva um minuto. Depois você cadastra a loja e os produtos.'}
            </p>
          </div>

          <form onSubmit={enviar} className="grid gap-3" noValidate>
            <Label>
              E-mail
              <Input type="email" autoComplete="email" aria-invalid={!!errors.email} {...form.register('email')} />
              <FieldError>{errors.email?.message}</FieldError>
            </Label>
            <Label>
              Senha
              <Input
                type="password"
                autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
                aria-invalid={!!errors.senha}
                {...form.register('senha')}
              />
              <FieldError>{errors.senha?.message}</FieldError>
            </Label>

            {aviso && (
              <p role="status" className={aviso.tipo === 'erro' ? 'text-sm text-bad' : 'rounded-[10px] bg-mist p-3 text-sm'}>
                {aviso.texto}
              </p>
            )}

            <Button type="submit" disabled={isSubmitting} className="mt-1">
              {isSubmitting ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
            </Button>
          </form>

          <p className="text-center text-sm text-muted-foreground">
            {modo === 'entrar' ? 'Ainda não tem conta? ' : 'Já tem conta? '}
            <Button
              variant="link"
              type="button"
              onClick={() => {
                setModo(modo === 'entrar' ? 'criar' : 'entrar')
                setAviso(null)
              }}
            >
              {modo === 'entrar' ? 'Criar conta' : 'Entrar'}
            </Button>
          </p>
        </Card>
      </div>
    </main>
  )
}
