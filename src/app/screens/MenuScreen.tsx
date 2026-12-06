// Menu principal: os dois caminhos da mesa, lado a lado com um "OU" no meio.
// É a entrada do app — a identidade (nome) fica na tela seguinte de cada
// caminho, que é onde ela faz sentido.
import { GAME_NAME, TEXT } from '../../i18n/pt-BR'
import { CardsIcon, OnlineIcon, OuDivider, Ribbon } from '../components/cartoon'

interface MenuScreenProps {
  /** Jogar no mesmo aparelho: abre a configuração da partida local. */
  onLocal: () => void
  /** Jogar online: abre o lobby. */
  onOnline: () => void
}

export function MenuScreen({ onLocal, onOnline }: MenuScreenProps) {
  return (
    <div className="mx-auto flex min-h-dvh w-full max-w-3xl flex-col items-center justify-center gap-4 px-4 py-8">
      <header className="text-center">
        <h1 className="font-display text-5xl font-black tracking-tight text-cream [text-shadow:0_4px_0_var(--color-card-ink)]">
          {GAME_NAME}
        </h1>
        <p className="mt-1 text-cream-muted">{TEXT.menu.tagline}</p>
      </header>

      {/* As classes de componente do index.css ficam fora de qualquer @layer:
          no cascade elas vencem QUALQUER utilitário no mesmo elemento — o
          antigo "px-4 pb-8 pt-12 sm:px-8" desta seção estava morto, o padding
          real era o p-4/sm:p-6 do .panel-cream, e as caudas da fita cobriam o
          título. A folga da fita (pt-8, ~32px sobre o padding do painel,
          bem mais que as caudas alcançam) mora no filho, onde utilitário
          vale. */}
      <section className="panel-cream relative mt-8 w-full" aria-label={TEXT.menu.play}>
        <Ribbon className="-top-7 left-1/2 -translate-x-1/2">{TEXT.menu.play}</Ribbon>

        <div className="grid grid-cols-1 items-stretch gap-6 pt-8 sm:grid-cols-[1fr_auto_1fr] sm:gap-5">
          <div className="flex flex-col items-center gap-1 text-center">
            <h2 className="font-display text-xl font-black uppercase text-card-ink">
              {TEXT.menu.sameDevice.title}
            </h2>
            <p className="text-sm text-card-ink/70">{TEXT.menu.sameDevice.hint}</p>
            <button
              type="button"
              className="btn btn-primary mt-4 w-full max-w-64 text-lg"
              onClick={onLocal}
            >
              <CardsIcon className="h-6 w-6" />
              {TEXT.menu.sameDevice.title}
            </button>
          </div>

          <OuDivider />

          <div className="flex flex-col items-center gap-1 text-center">
            <h2 className="font-display text-xl font-black uppercase text-card-ink">
              {TEXT.menu.online.title}
            </h2>
            <p className="text-sm text-card-ink/70">{TEXT.menu.online.hint}</p>
            <button
              type="button"
              className="btn btn-wine mt-4 w-full max-w-64 text-lg"
              onClick={onOnline}
            >
              <OnlineIcon className="h-6 w-6" />
              {TEXT.menu.online.title}
            </button>
          </div>
        </div>
      </section>
    </div>
  )
}
