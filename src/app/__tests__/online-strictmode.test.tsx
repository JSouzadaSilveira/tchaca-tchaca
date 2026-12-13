// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { TEXT } from '../../i18n/pt-BR'
import { renderOnline, serverClose, serverOpen } from './online-fixtures'

// O dev roda em StrictMode: o efeito da conexão monta, desmonta e monta de
// novo. O browser avisa o close do primeiro socket (fechado enquanto ainda
// conectava) só DEPOIS que o segundo já existe — se esse close tardio derrubar
// o estado do segundo, o send passa a enfilar no outbox e o clique de
// "Criar sala" nunca sai (bug visto em 2026-12-05: clicar não fazia nada).
describe('montagem dupla do StrictMode', () => {
  it('o close tardio do primeiro socket não derruba o segundo', async () => {
    const { user, sockets } = renderOnline({ strict: true })

    // Dois sockets: o primeiro já foi fechado pela desmontagem do StrictMode.
    expect(sockets).toHaveLength(2)
    serverOpen(sockets[1])
    serverClose(sockets[0])

    await user.type(screen.getByLabelText(TEXT.online.lobby.name), 'Ana')
    // Dois cliques: escolher "Criar sala" e confirmar no formulário que abre.
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))
    await user.click(screen.getByRole('button', { name: TEXT.online.lobby.create }))

    // A mensagem saiu pelo socket vivo — não ficou presa na fila do outbox.
    expect(sockets[1].sentPayloads()).toContainEqual({
      type: 'create',
      name: 'Ana',
      scoreLimit: 50,
      turnSeconds: 30,
    })
    // E o close velho não agendou reconexão extra.
    expect(sockets).toHaveLength(2)
  })
})
