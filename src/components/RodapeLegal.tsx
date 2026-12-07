import { Link } from 'react-router'

/** Links para os termos e a política de privacidade (telas públicas e rodapé do app). */
export function RodapeLegal({ className = '' }: { className?: string }) {
  return (
    <p className={`flex justify-center gap-4 text-[13px] text-muted-foreground ${className}`}>
      <Link to="/termos" className="hover:underline">Termos de uso</Link>
      <Link to="/privacidade" className="hover:underline">Privacidade</Link>
    </p>
  )
}
