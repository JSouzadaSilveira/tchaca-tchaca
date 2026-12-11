// @vitest-environment jsdom
import '@testing-library/jest-dom/vitest'
import { screen, within } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import {
  callTchaca,
  newGame,
  setHands,
  skipTurn,
} from '../../engine/__tests__/helpers'
import { TEXT, cardName } from '../../i18n/pt-BR'
import {
  STARTER,
  expectCardVisible,
  facesOnScreen,
  handFaceIds,
  knownTable,
  renderShell,
} from './fixtures'

const THIRD_CARD = /terceira posição.*Toque para escolher/
const idsOnScreen = () => facesOnScreen().map((face) => face.dataset.cardId)
const countOnScreen = (cardId: string) => idsOnScreen().filter((id) => id === cardId).length

describe('histórico de jogadas', () => {
  it('aberto, o detalhe entrega a lista inteira, não só um resumo', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    // A olhada inicial da rodada inteira já rendeu mais de 8 eventos.
    await user.click(screen.getByText(TEXT.log.title))
    const lines = document.querySelectorAll('details li')
    expect(lines.length).toBeGreaterThan(8)
  })
})

describe('turno pela interface', () => {
  it('no primeiro turno já dá para pegar a carta virada no início', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    expectCardVisible(STARTER)
    expect(screen.getByRole('button', { name: /^Comprar carta/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Espiar carta/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Pegar do descarte/ })).toBeEnabled()
  })

  it('o primeiro jogador pode levar a carta virada no início para a mão', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const replaced = actor.hand[2].card
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    await user.click(screen.getByRole('button', { name: /^Pegar do descarte/ }))
    await user.click(screen.getByRole('button', { name: THIRD_CARD }))

    // A carta do início foi para a mão, e a que saiu virou o topo do descarte.
    expect(handFaceIds()).toContain(STARTER.id)
    expect(countOnScreen(STARTER.id)).toBe(1)
    expectCardVisible(replaced)
    expect(screen.getByRole('button', { name: TEXT.table.pass })).toBeInTheDocument()
  })

  it('sem carta no descarte, não dá para pegar dele', async () => {
    const state = { ...knownTable(), discardPile: [] }
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    expect(screen.getByRole('button', { name: /^Comprar carta/ })).toBeEnabled()
    expect(screen.getByRole('button', { name: /^Espiar carta/ })).toBeEnabled()
    // Sem descarte o botão nem existe: ilegal não é desabilitado, é ausente.
    expect(screen.queryByRole('button', { name: /^Pegar do descarte/ })).toBeNull()
  })

  it('Comprar carta mostra a carta e deixa trocar por uma da mão', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const flipped = state.drawPile[state.drawPile.length - 1]
    const replaced = actor.hand[2].card
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    await user.click(screen.getByRole('button', { name: /^Comprar carta/ }))
    expect(screen.getByRole('heading', { name: /Você virou/ })).toBeInTheDocument()
    // A carta virada é pública: aparece uma vez, na mesa.
    expect(countOnScreen(flipped.id)).toBe(1)
    expect(screen.getByRole('button', { name: TEXT.table.discard })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: THIRD_CARD }))
    // A carta virada foi para a mão, e a antiga virou o topo do descarte.
    expect(countOnScreen(flipped.id)).toBe(1)
    expectCardVisible(replaced)
    expect(screen.getByRole('button', { name: TEXT.table.pass })).toBeInTheDocument()
  })

  it('descartar a carta virada deixa a mão como estava', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const flipped = state.drawPile[state.drawPile.length - 1]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    await user.click(screen.getByRole('button', { name: /^Comprar carta/ }))
    await user.click(screen.getByRole('button', { name: TEXT.table.discard }))

    expectCardVisible(flipped)
    for (const slot of actor.hand.filter((handSlot) => handSlot.knownByOwner)) {
      expectCardVisible(slot.card)
    }
  })

  it('pegar do descarte troca pela carta escolhida', async () => {
    const before = skipTurn(knownTable())
    const actor = before.players[before.actorIndex]
    const replaced = actor.hand[1].card
    const taken = before.discardPile[before.discardPile.length - 1]
    const { user } = renderShell(before)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    await user.click(screen.getByRole('button', { name: /^Pegar do descarte/ }))
    // A segunda carta já foi vista, então o botão a chama pelo nome e pela posição.
    await user.click(
      screen.getByRole('button', {
        name: `${cardName(replaced)}, ${TEXT.table.position(1)} ${TEXT.table.tapToChoose}`,
      }),
    )

    expect(countOnScreen(taken.id)).toBe(1)
    expectCardVisible(replaced)
    expect(screen.getByRole('button', { name: TEXT.table.pass })).toBeInTheDocument()
  })

  it('dá para cancelar a escolha e voltar às ações', async () => {
    const state = skipTurn(knownTable())
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    await user.click(screen.getByRole('button', { name: /^Espiar carta/ }))
    expect(screen.getByRole('button', { name: TEXT.table.cancel })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: TEXT.table.cancel }))

    expect(screen.getByRole('button', { name: /^Comprar carta/ })).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: THIRD_CARD })).toBeNull()
  })

  it('quem já viu as quatro cartas não tem a opção de espiar', async () => {
    const base = knownTable()
    const actorIndex = base.actorIndex
    const state = setHands(
      base,
      base.players.map((player, index) => ({
        cards: player.hand.map((slot) => slot.card),
        known: index === actorIndex ? [0, 1, 2, 3] : [0, 1],
      })),
    )
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    // Sem carta virada para baixo, a opção não aparece: só desaparece.
    expect(screen.queryByRole('button', { name: /^Espiar carta/ })).toBeNull()
    expect(screen.getByRole('button', { name: /^Comprar carta/ })).toBeEnabled()
  })

  it('mostrador dos adversários indica quantas cartas cada jogador já viu', async () => {
    const base = knownTable()
    const firstIndex = base.actorIndex
    const secondIndex = (firstIndex + 1) % base.players.length
    const state = setHands(
      base,
      base.players.map((player, index) => ({
        cards: player.hand.map((slot) => slot.card),
        known: index === secondIndex ? [0, 1, 2] : [0],
      })),
    )
    const actor = state.players[firstIndex]
    const second = state.players[secondIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    const opponents = screen.getByRole('list', { name: TEXT.table.opponents })
    const items = within(opponents).getAllByRole('listitem')
    expect(items).toHaveLength(3)

    const secondItem = items.find((item) => item.textContent?.includes(second.name))
    if (!secondItem) throw new Error('O segundo jogador deveria aparecer nos adversários.')
    const indicator = within(secondItem).getByRole('img', {
      name: TEXT.table.opponentSeen(3, 4),
    })
    expect(indicator.querySelectorAll('.card-seen')).toHaveLength(3)
    expect(indicator.querySelectorAll('.card-back')).toHaveLength(1)
  })
})

describe('tchaca-tchaca pela interface', () => {
  it('pedir tchaca-tchaca pede confirmação', async () => {
    const state = knownTable()
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))

    // Antes de agir não há como pedir.
    expect(screen.queryByRole('button', { name: TEXT.table.call })).toBeNull()

    await user.click(screen.getByRole('button', { name: /^Espiar carta/ }))
    await user.click(screen.getByRole('button', { name: THIRD_CARD }))

    await user.click(screen.getByRole('button', { name: TEXT.table.call }))
    expect(screen.getByRole('heading', { name: TEXT.table.callConfirm })).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: TEXT.table.callNo }))
    expect(screen.getByRole('button', { name: TEXT.table.call })).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: TEXT.table.call }))
    await user.click(screen.getByRole('button', { name: TEXT.table.callYes }))

    // A rodada final foi anunciada na tela de passar o aparelho.
    expect(screen.getByText(TEXT.pass.finalLap(actor.name))).toBeInTheDocument()
    expect(facesOnScreen()).toHaveLength(0)
  })

  it('na volta final, os outros jogadores não podem pedir de novo', async () => {
    // O primeiro jogador pediu e o segundo já jogou; falta o terceiro.
    const state = skipTurn(callTchaca(knownTable()))
    const callerId = state.tchaca?.callerId
    const caller = state.players.find((player) => player.id === callerId)
    if (!caller) throw new Error('Alguém deveria ter pedido tchaca-tchaca.')
    const actor = state.players[state.actorIndex]
    const { user } = renderShell(state)
    await user.click(screen.getByRole('button', { name: `Sou ${actor.name}` }))
    expect(screen.getByText(TEXT.table.finalLap(caller.name))).toBeInTheDocument()

    await user.click(screen.getByRole('button', { name: /^Comprar carta/ }))
    await user.click(screen.getByRole('button', { name: TEXT.table.discard }))

    expect(screen.queryByRole('button', { name: TEXT.table.call })).toBeNull()
    expect(screen.getByRole('button', { name: TEXT.table.pass })).toBeEnabled()
  })
})

describe('olhada inicial', () => {
  /** Cartas destacadas no placar: durante a olhada ninguém pode estar. */
  const highlighted = () => document.querySelectorAll('ol[aria-label="Placar"] > li.bg-gold')

  it('não é turno: no motor todos olham ao mesmo tempo e no aparelho viram fila; ao concluir, o primeiro jogador abre os turnos', async () => {
    const state = newGame(4)
    const first = state.players[state.firstPlayerIndex]
    const starter = state.discardPile[0]
    const { user } = renderShell(state)

    // O primeiro da fila é quem abre a rodada por último: assim, quando ele
    // conclui, a rodada começa direto na vez dele.
    const fila = state.players.filter((player) => player.id !== first.id)
    fila.push(first)

    for (const [position, looker] of fila.entries()) {
      // Tela de passar o aparelho: cada pendente tem o próprio botão "Sou X",
      // porque no motor qualquer pendente pode olhar em qualquer ordem.
      expect(screen.getByRole('heading', { name: TEXT.pass.lookTitle })).toBeInTheDocument()
      expect(screen.getByText(TEXT.pass.lookWho)).toBeInTheDocument()
      expect(
        screen.getByText(new RegExp(`Já viram as cartas: ${position} de ${fila.length}`)),
      ).toBeInTheDocument()
      expect(facesOnScreen()).toHaveLength(0)
      expect(highlighted()).toHaveLength(0)

      await user.click(screen.getByRole('button', { name: `Sou ${looker.name}` }))

      // Tela de olhada: não há ação de turno e as quatro cartas estão viradas
      // para baixo. A única carta aberta é a que foi virada no início, pública.
      expect(screen.getByRole('heading', { name: TEXT.look.title })).toBeInTheDocument()
      expect(screen.getByText(TEXT.look.pickTwo)).toBeInTheDocument()
      expect(screen.queryByRole('heading', { name: TEXT.table.yourTurn })).toBeNull()
      expect(handFaceIds()).toHaveLength(0)
      expect(idsOnScreen()).toEqual([starter.id])

      await user.click(
        screen.getByRole('button', { name: /quarta posição.*Toque para escolher/ }),
      )
      expect(screen.getByText(TEXT.look.pickOne)).toBeInTheDocument()
      expectCardVisible(looker.hand[3].card)
      // A carta já olhada não pode ser escolhida de novo.
      expect(screen.queryByRole('button', { name: /quarta posição.*Toque para escolher/ })).toBeNull()

      await user.click(
        screen.getByRole('button', { name: /primeira posição.*Toque para escolher/ }),
      )
      // Na mão só aparecem as duas cartas que ele olhou.
      expect(handFaceIds().sort()).toEqual(
        [looker.hand[0].card.id, looker.hand[3].card.id].sort(),
      )

      // Conclui a própria olhada; quem ainda falta volta à fila do aparelho.
      await user.click(screen.getByRole('button', { name: TEXT.look.finish }))
    }

    // O último a concluir é quem começa a rodada: acabou de olhar e já está na vez.
    expect(screen.getByRole('heading', { name: TEXT.table.yourTurn })).toBeInTheDocument()
    expect(screen.queryByText(TEXT.look.finish)).toBeNull()
    expectCardVisible(first.hand[0].card)
    expectCardVisible(first.hand[3].card)
    expect(handFaceIds()).toHaveLength(2)
    // O destaque da vez mora no leaderboard lateral: abre a aba para conferir.
    await user.click(screen.getByRole('button', { name: TEXT.scoreboard.open }))
    expect(highlighted()).toHaveLength(1)
    expect(highlighted()[0]).toHaveTextContent(first.name)
  })
})
