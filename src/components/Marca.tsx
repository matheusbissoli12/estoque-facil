/** Logo: quadrado verde + nome, como na barra lateral do protótipo. */
export function Marca({ className = '' }: { className?: string }) {
  return (
    <div className={`flex items-center gap-2.5 font-display text-xl font-bold ${className}`}>
      <i className="block size-7 rounded-[7px] bg-go" aria-hidden />
      Estoque Fácil
    </div>
  )
}
