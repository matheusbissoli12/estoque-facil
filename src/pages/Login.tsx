import { zodResolver } from '@hookform/resolvers/zod'
import { useState } from 'react'
import { useForm } from 'react-hook-form'
import { Link, Navigate } from 'react-router'
import { z } from 'zod'
import { TelaAuth } from '@/components/TelaAuth'
import { Aviso } from '@/components/ui/aviso'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { FieldError, Label } from '@/components/ui/label'
import { useAuth } from '@/hooks/useAuth'
import { MIN_SENHA } from '@/lib/senha'
import { mensagemDeErro, supabase } from '@/lib/supabase'

const schema = z.object({
  email: z.email('Informe um e-mail válido.'),
  senha: z.string().min(1, 'Informe a senha.'),
})
type Dados = z.infer<typeof schema>

export default function Login() {
  const { session } = useAuth()
  const [modo, setModo] = useState<'entrar' | 'criar' | 'recuperar'>('entrar')
  const [aviso, setAviso] = useState<{ tipo: 'erro' | 'ok'; texto: string } | null>(null)
  const form = useForm<Dados>({ resolver: zodResolver(schema), defaultValues: { email: '', senha: '' } })
  const { errors, isSubmitting } = form.formState

  if (session) return <Navigate to="/" replace />
  if (modo === 'recuperar') return <Recuperar voltar={() => setModo('entrar')} />

  const irPara = (m: 'entrar' | 'criar' | 'recuperar') => {
    setModo(m)
    setAviso(null)
  }

  const enviar = form.handleSubmit(async ({ email, senha }) => {
    setAviso(null)
    if (modo === 'entrar') {
      const { error } = await supabase.auth.signInWithPassword({ email, password: senha })
      if (error) setAviso({ tipo: 'erro', texto: mensagemDeErro(error) })
      return
    }
    if (senha.length < MIN_SENHA) {
      return form.setError('senha', { message: `Use pelo menos ${MIN_SENHA} caracteres.` })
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
    <TelaAuth
      titulo={modo === 'entrar' ? 'Entrar na sua loja' : 'Criar sua conta'}
      apoio={modo === 'entrar' ? 'Use o e-mail e a senha da sua conta.' : 'Leva um minuto. Depois você cadastra a loja e os produtos.'}
      rodape={
        <>
          {modo === 'entrar' ? 'Ainda não tem conta? ' : 'Já tem conta? '}
          <Button variant="link" type="button" className="text-sm" onClick={() => irPara(modo === 'entrar' ? 'criar' : 'entrar')}>
            {modo === 'entrar' ? 'Criar conta' : 'Entrar'}
          </Button>
        </>
      }
    >
      <form onSubmit={enviar} className="grid gap-4" noValidate>
        <Label>
          E-mail
          <Input type="email" autoComplete="email" placeholder="voce@sualoja.com.br" aria-invalid={!!errors.email} {...form.register('email')} />
          <FieldError>{errors.email?.message}</FieldError>
        </Label>
        <div className="grid gap-1.5">
          <span className="flex items-center justify-between">
            <label htmlFor="senha" className="text-sm font-medium">Senha</label>
            {modo === 'entrar' && (
              <Button type="button" variant="link" className="text-[13px] font-medium" onClick={() => irPara('recuperar')}>
                Esqueci minha senha
              </Button>
            )}
          </span>
          <Input
            id="senha"
            type="password"
            autoComplete={modo === 'entrar' ? 'current-password' : 'new-password'}
            placeholder={modo === 'criar' ? `Pelo menos ${MIN_SENHA} caracteres` : undefined}
            aria-invalid={!!errors.senha}
            {...form.register('senha')}
          />
          <FieldError>{errors.senha?.message}</FieldError>
        </div>

        {aviso && (
          <Aviso role="status" tom={aviso.tipo === 'erro' ? 'erro' : 'info'}>
            {aviso.texto}
          </Aviso>
        )}

        <Button type="submit" disabled={isSubmitting} className="mt-1">
          {isSubmitting ? 'Aguarde…' : modo === 'entrar' ? 'Entrar' : 'Criar conta'}
        </Button>
        {modo === 'criar' && (
          <p className="text-center text-[13px] text-muted-foreground">
            Ao criar a conta, você concorda com os <Link to="/termos" className="text-go-ink underline">Termos de uso</Link> e a{' '}
            <Link to="/privacidade" className="text-go-ink underline">Política de privacidade</Link>.
          </p>
        )}
      </form>
    </TelaAuth>
  )
}

const schemaEmail = z.object({ email: z.email('Informe um e-mail válido.') })

/** "Esqueci minha senha": manda o link de troca para /nova-senha. */
function Recuperar({ voltar }: { voltar: () => void }) {
  const [enviado, setEnviado] = useState<string | null>(null)
  const form = useForm<{ email: string }>({ resolver: zodResolver(schemaEmail), defaultValues: { email: '' } })
  const { errors, isSubmitting } = form.formState

  const enviar = form.handleSubmit(async ({ email }) => {
    const { error } = await supabase.auth.resetPasswordForEmail(email, { redirectTo: `${window.location.origin}/nova-senha` })
    if (error) return form.setError('root', { message: mensagemDeErro(error) })
    setEnviado(email)
  })

  return (
    <TelaAuth
      titulo="Esqueci minha senha"
      apoio="Enviamos um link para você criar uma senha nova."
      rodape={
        <Button variant="link" type="button" className="text-sm" onClick={voltar}>
          ← Voltar para o login
        </Button>
      }
    >
      {enviado ? (
        <Aviso role="status">
          Se existir uma conta com <b>{enviado}</b>, o link já está a caminho. Confira também a caixa de spam. O link vale por pouco
          tempo.
        </Aviso>
      ) : (
        <form onSubmit={enviar} className="grid gap-4" noValidate>
          <Label>
            E-mail da conta
            <Input type="email" autoComplete="email" autoFocus aria-invalid={!!errors.email} {...form.register('email')} />
            <FieldError>{errors.email?.message}</FieldError>
          </Label>
          {errors.root && <Aviso role="alert" tom="erro">{errors.root.message}</Aviso>}
          <Button type="submit" disabled={isSubmitting} className="mt-1">
            {isSubmitting ? 'Enviando…' : 'Enviar link'}
          </Button>
        </form>
      )}
    </TelaAuth>
  )
}
