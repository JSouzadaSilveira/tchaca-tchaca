// Controles de formulário compartilhados pelas telas de configuração (setup,
// lobby online e os controles novos que vierem). Um só lugar para o estilo
// mudar em todas as telas de uma vez.

export const inputClass =
  'rounded-lg bg-white/10 px-3 py-2 text-base text-cream ring ring-white/15 focus:ring-2 focus:ring-gold focus:outline-none'

interface SegmentedOption<T> {
  value: T
  label: string
}

interface SegmentedProps<T> {
  /** Rótulo do grupo, para o leitor de tela. */
  label: string
  /** Opção escolhida; null quando nenhuma está (ex.: campo "outro valor" preenchido). */
  value: T | null
  options: SegmentedOption<T>[]
  /** Quantas colunas de opções; por padrão 3. */
  columns?: number
  onChange: (value: T) => void
}

/**
 * Fileira de botões que funcionam como opções de um mesmo grupo: só uma fica
 * escolhida (`aria-pressed`), e escolher outra não é destrutivo.
 */
export function Segmented<T>({ label, value, options, columns = 3, onChange }: SegmentedProps<T>) {
  return (
    <div
      className={`grid gap-2 ${columns === 4 ? 'grid-cols-4' : 'grid-cols-3'}`}
      role="group"
      aria-label={label}
    >
      {options.map((option) => (
        <button
          key={String(option.value)}
          type="button"
          aria-pressed={option.value === value}
          className={`min-h-12 cursor-pointer rounded-xl px-4 py-2 font-semibold transition duration-150 active:scale-95 ${
            option.value === value
              ? 'bg-gold text-card-ink'
              : 'bg-white/10 text-cream hover:bg-white/20'
          }`}
          onClick={() => onChange(option.value)}
        >
          {option.label}
        </button>
      ))}
    </div>
  )
}
