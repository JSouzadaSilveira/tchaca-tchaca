// Se uma jogada inválida ou outro erro quebrar a tela, mostra um aviso em vez
// de deixar a página em branco.
import { Component, type ErrorInfo, type ReactNode } from 'react'
import { TEXT } from '../../i18n/pt-BR'

interface ErrorBoundaryProps {
  children: ReactNode
  onReset: () => void
}

interface ErrorBoundaryState {
  failed: boolean
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = { failed: false }

  static getDerivedStateFromError(): ErrorBoundaryState {
    return { failed: true }
  }

  componentDidCatch(error: Error, info: ErrorInfo) {
    console.error('Erro na interface do jogo:', error, info.componentStack)
  }

  render() {
    if (!this.state.failed) return this.props.children

    return (
      <div className="mx-auto flex min-h-dvh max-w-xl flex-col items-center justify-center gap-4 px-4 text-center">
        <div className="panel-cream flex flex-col items-center gap-4 px-6 py-8">
          <h1 className="font-display text-3xl font-extrabold">{TEXT.error.title}</h1>
          <p className="text-card-ink/70">{TEXT.error.hint}</p>
          <button type="button" className="btn btn-primary" onClick={this.props.onReset}>
            {TEXT.error.retry}
          </button>
        </div>
      </div>
    )
  }
}
