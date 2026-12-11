// Todos os textos do jogo, em português. A interface não tem texto fora daqui.
import type { Card, PublicEvent, Rank, RoundScoreRow, Suit } from '../engine'
import type { ErrorCode } from '../protocol/messages'

export const GAME_NAME = 'Tchaca Tchaca'

export const SUIT_SYMBOL: Record<Suit, string> = {
  hearts: '♥',
  diamonds: '♦',
  spades: '♠',
  clubs: '♣',
}

export const SUIT_NAME: Record<Suit, string> = {
  hearts: 'copas',
  diamonds: 'ouros',
  spades: 'espadas',
  clubs: 'paus',
}

/**
 * Escrita que aparece na carta: a letra do rank, como num baralho de verdade
 * (A, J, Q e R — o R de Rei é a convenção brasileira). Nomes por extenso
 * ficam para texto corrido, em `RANK_NAME`.
 */
export const RANK_LABEL: Record<Rank, string> = {
  A: 'A',
  '2': '2',
  '3': '3',
  '4': '4',
  '5': '5',
  '6': '6',
  '7': '7',
  '8': '8',
  '9': '9',
  '10': '10',
  J: 'J',
  Q: 'Q',
  K: 'R',
}

export const RANK_NAME: Record<Rank, string> = {
  A: 'Ás',
  '2': 'Dois',
  '3': 'Três',
  '4': 'Quatro',
  '5': 'Cinco',
  '6': 'Seis',
  '7': 'Sete',
  '8': 'Oito',
  '9': 'Nove',
  '10': 'Dez',
  J: 'Valete',
  Q: 'Dama',
  K: 'Rei',
}

/** Escrita curta da carta, como "R♥". Só para a face da carta; em textos, use `cardName`. */
export function cardLabel(card: Card): string {
  return `${RANK_LABEL[card.rank]}${SUIT_SYMBOL[card.suit]}`
}

/** Nome completo da carta, como "Rei de paus". */
export function cardName(card: Card): string {
  return `${RANK_NAME[card.rank]} de ${SUIT_NAME[card.suit]}`
}

export function isRedSuit(suit: Suit): boolean {
  return suit === 'hearts' || suit === 'diamonds'
}

/** Posição da mão como as pessoas falam: primeira, segunda, terceira, quarta. */
export function slotName(slot: number): string {
  return ['primeira', 'segunda', 'terceira', 'quarta'][slot] ?? `${slot + 1}ª`
}

/** O que uma linha de rodada vira quando é resumida: +N, "zerou" ou "dobrou". */
export function deltaLabel(row: RoundScoreRow): string {
  if (row.outcome === 'zero') return TEXT.summary.zero
  if (row.outcome === 'double') return TEXT.summary.double
  return TEXT.summary.earned(row.scored)
}

/**
 * Transforma o histórico público em frases. As três etapas de uma espiada
 * (aviso, compra e olhada) viram uma linha só.
 */
export function describeEvents(
  events: readonly PublicEvent[],
  nameOf: (playerId: string) => string,
): string[] {
  const lines: string[] = []
  for (let index = 0; index < events.length; index++) {
    const event = events[index]
    const name = 'playerId' in event ? nameOf(event.playerId) : ''
    switch (event.type) {
      case 'discard-start':
        lines.push(
          `Uma carta do monte foi virada para começar o descarte: ${cardName(event.card)}.`,
        )
        break
      case 'setup-peek':
        lines.push(`${name} olhou a ${slotName(event.slot)} carta.`)
        break
      case 'setup-done':
        break
      case 'look-forfeit':
        lines.push(
          `${name} não concluiu a olhada a tempo: as cartas continuam viradas para baixo.`,
        )
        break
      case 'flip':
        // A compra é privada: o evento público não traz a carta.
        lines.push(`${name} virou uma carta do monte, sem mostrar.`)
        break
      case 'keep-flipped':
        lines.push(
          `${name} ficou com a carta virada e pôs ${cardName(event.discarded)} no descarte, ` +
            `trocando a ${slotName(event.slot)} carta.`,
        )
        break
      case 'discard-flipped':
        lines.push(`${name} descartou ${cardName(event.card)}, que tinha virado do monte.`)
        break
      case 'peek-announce': {
        const drawn = events[index + 1]
        const looked = events[index + 2]
        const complete =
          drawn?.type === 'peek-discard' &&
          looked?.type === 'peek-reveal' &&
          drawn.playerId === event.playerId &&
          looked.playerId === event.playerId
        if (complete && drawn.type === 'peek-discard' && looked.type === 'peek-reveal') {
          lines.push(
            `${name} avisou que ia espiar, comprou e descartou ${cardName(drawn.card)} ` +
              `e olhou a ${slotName(looked.slot)} carta.`,
          )
          index += 2
        } else {
          lines.push(`${name} avisou que vai espiar uma carta.`)
        }
        break
      }
      case 'peek-discard':
        lines.push(`${name} comprou ${cardName(event.card)} do monte e descartou direto.`)
        break
      case 'peek-reveal':
        lines.push(`${name} olhou a ${slotName(event.slot)} carta.`)
        break
      case 'take-discard':
        lines.push(
          `${name} pegou ${cardName(event.taken)} do descarte e pôs ${cardName(event.discarded)} ` +
            `no lugar da ${slotName(event.slot)} carta.`,
        )
        break
      case 'tchaca':
        lines.push(`${name} pediu tchaca-tchaca!`)
        break
      case 'turn-forfeit':
        lines.push(
          event.discarded
            ? `${name} demorou demais: ${cardName(event.discarded)} foi ao descarte e a vez passou.`
            : `${name} demorou demais e perdeu a vez.`,
        )
        break
      case 'reshuffle':
        lines.push('O monte estava vazio: o descarte foi embaralhado e virou o novo monte.')
        break
    }
  }
  return lines
}

export const TEXT = {
  menu: {
    tagline: 'O baralho na mesa, todo mundo junto.',
    play: 'Jogar',
    or: 'OU',
    sameDevice: {
      title: 'No mesmo aparelho',
      hint: '2 a 6 pessoas, um aparelho passando de mão em mão.',
    },
    online: {
      title: 'Online',
      hint: 'Crie uma sala e chame os amigos, cada um do seu aparelho.',
    },
  },
  setup: {
    title: 'Nova partida',
    intro: 'De 2 a 6 pessoas no mesmo aparelho. Vence quem somar menos pontos.',
    playerCount: 'Número de jogadores',
    player: (index: number) => `Jogador ${index}`,
    defaultName: (index: number) => `Jogador ${index}`,
    names: 'Nomes',
    scoreLimit: 'Pontuação-limite',
    scoreLimitHint:
      'Quando alguém chega a esse total, a partida acaba e ganha quem tiver menos pontos.',
    customLimit: 'Outro valor',
    start: 'Começar partida',
    rules: 'Como jogar',
    back: 'Voltar ao menu',
    nameTaken: 'Cada jogador precisa de um nome diferente.',
    nameBlank: 'Todo jogador precisa de um nome.',
    limitInvalid: 'A pontuação-limite precisa ser um número inteiro maior que zero.',
  },
  pass: {
    handOver: (name: string) => `Passe o aparelho para ${name}`,
    lookTitle: 'Olhada inicial',
    lookHint: (name: string) => `${name}, veja 2 das suas 4 cartas.`,
    lookWho: 'Quem está com o aparelho toca no próprio nome para ver as cartas.',
    lookProgress: (done: number, total: number) => `Já viram as cartas: ${done} de ${total}`,
    turnHint: (name: string) => `É a vez de ${name}.`,
    finalLap: (name: string) => `Rodada final: ${name} pediu tchaca-tchaca.`,
    roundOver: (round: number) => `Rodada ${round} encerrada`,
    roundOverHint: 'Todas as cartas serão mostradas. Deixe o aparelho ao alcance de todos.',
    gameOver: 'Fim de jogo',
    gameOverHint: 'Deixe o aparelho ao alcance de todos para ver o resultado.',
    confirm: (name: string) => `Sou ${name}`,
    reveal: 'Ver o resultado',
    recent: 'O que aconteceu',
    nothingYet: 'Ainda não aconteceu nada nesta partida.',
  },
  table: {
    round: (round: number) => `Rodada ${round}`,
    standings: 'Placar',
    opponents: 'Adversários',
    opponentSeen: (seen: number, total: number) => `Viu ${seen} de ${total} cartas`,
    center: 'Monte e descarte',
    drawPile: 'Monte',
    discardPile: 'Descarte',
    flipped: 'Carta virada',
    flippedSecret: 'Só quem virou sabe qual é.',
    cardCount: (count: number) => (count === 1 ? '1 carta' : `${count} cartas`),
    /** Nome da carta que está no topo do descarte, para dar para ler mesmo quando a carta é pequena. */
    discardTop: (card: Card, count: number) => `${cardName(card)}, ${count === 1 ? '1 carta' : `${count} cartas`}`,
    emptyDiscard: 'vazio',
    yourHand: 'Sua mão',
    position: (slot: number) => `${slotName(slot)} posição`,
    hiddenCard: (slot: number) => `Carta virada para baixo, ${slotName(slot)} posição`,
    tapToChoose: 'Toque para escolher.',
    yourTurn: 'É a sua vez. Escolha uma ação.',
    panel: 'Ações do turno',
    flip: 'Comprar carta',
    flipHint: 'Só você vê a carta que saiu do monte. Troque por uma sua ou descarte.',
    peek: 'Espiar carta',
    peekHint: 'Você compra e descarta uma carta, e olha uma das suas que está para baixo.',
    takeDiscard: 'Pegar do descarte',
    takeDiscardHint: 'A carta do topo entra na sua mão no lugar de uma carta sua.',
    pickPeek: 'Toque na carta virada para baixo que você quer olhar.',
    pickSwap: (card: Card) =>
      `Toque na carta da sua mão que sai no lugar de ${cardName(card)}.`,
    cancel: 'Cancelar',
    decide: (card: Card) => `Você virou ${cardName(card)}.`,
    decideHint: 'Toque na carta da sua mão que sai no lugar dela, ou descarte.',
    discard: 'Descartar esta carta',
    turnDone: 'Ação feita. Passa a vez ou pede tchaca-tchaca?',
    pass: 'Passar a vez',
    call: 'Tchaca-tchaca!',
    callConfirm: 'Pedir tchaca-tchaca?',
    callWarning:
      'Cada outro jogador ainda joga um turno. Se você não tiver a menor soma, seus pontos dobram. Em caso de empate na menor soma, você zera.',
    callYes: 'Sim, tchaca-tchaca!',
    callNo: 'Melhor não',
    finalLap: (name: string) =>
      `${name} pediu tchaca-tchaca. Depois da última volta, a rodada acaba.`,
    // Cronômetro do turno (só existe online; no mesmo aparelho não há relógio).
    timeLeft: (seconds: number) => `Tempo: ${seconds} s`,
    // Online, entre a jogada e a resposta do servidor.
    sent: 'Jogada enviada…',
    // O cronômetro zerou: o pulo vem pelo sync, mas o esgotamento se anuncia.
    timeExpired: 'Tempo esgotado',
  },
  confirm: {
    leaveRoomTitle: 'Sair da sala',
    leaveRoomText:
      'Você sai da sala e libera o seu lugar. Enquanto a partida não começar, dá para voltar com o código.',
    leaveRoomConfirm: 'Sair da sala',
    closeRoomTitle: 'Encerrar sala para todos',
    closeRoomText: 'A sala acaba para todo mundo, esteja a partida esperando ou em jogo. Não tem volta.',
    closeRoomConfirm: 'Encerrar para todos',
    endGameTitle: 'Encerrar partida',
    endGameText:
      'A partida no mesmo aparelho não fica guardada: ao encerrar, tudo volta para o começo.',
    endGameConfirm: 'Encerrar partida',
  },
  scoreboard: {
    // O chip vermelho de quem pediu tchaca-tchaca.
    callerBadge: 'tchaca',
    /** Quanto falta para a partida acabar, pela liderança (a menor soma). */
    toLimit: (missing: number, limit: number) =>
      missing === 1 ? `Falta 1 para ${limit}` : `Faltam ${missing} para ${limit}`,
    // O placar lateral: a aba fechada mostra o líder; aberta, o leaderboard.
    open: 'Abrir placar',
    close: 'Fechar placar',
    rank: (position: number) => `${position}º`,
    tabLeader: (name: string, score: number) => `1º ${name} · ${score}`,
    you: 'você',
    historyTitle: 'Rodadas',
    historyRound: (round: number) => `Rodada ${round}`,
    historyTotal: 'Total',
    historyEmpty: 'Nenhuma rodada terminou ainda.',
  },
  look: {
    title: 'Olhada inicial',
    intro:
      'Antes de jogar, todos veem 2 das próprias cartas ao mesmo tempo. Elas continuam visíveis só para o dono.',
    discardTitle: 'Descarte',
    discardStart: (card: Card) =>
      `Carta virada no início: ${cardName(card)}. Ela começa o descarte, e quem abrir a rodada já pode pegá-la.`,
    pickTwo: 'Toque nas 2 cartas que você quer ver.',
    pickOne: 'Escolha mais uma carta para ver.',
    done: 'Estas são as suas cartas.',
    // Os dois modos têm o mesmo botão: no online conclui a própria olhada, no
    // mesmo aparelho encerra a vez com o aparelho e libera o próximo.
    finish: 'Concluir olhada',
    // Online, depois de concluir: a rodada só começa quando todos concluírem.
    waiting: 'Aguardando quem ainda está olhando…',
  },
  log: {
    title: 'Histórico',
  },
  summary: {
    title: (round: number) => `Fim da rodada ${round}`,
    caller: (name: string) => `${name} pediu tchaca-tchaca.`,
    callerBadge: 'pediu tchaca-tchaca',
    cards: 'Cartas',
    hand: 'Mão',
    zero: 'Zerou',
    double: 'Dobrou',
    points: (count: number) => (count === 1 ? '1 ponto' : `${count} pontos`),
    earned: (count: number) => `+${count}`,
    total: (count: number) => (count === 1 ? 'Total: 1 ponto' : `Total: ${count} pontos`),
    next: 'Próxima rodada',
    tiebreak: 'Empate na liderança: mais uma rodada valendo o desempate.',
  },
  gameOver: {
    title: 'Fim de jogo',
    wins: (name: string) => `${name} venceu!`,
    badge: 'venceu',
    lastRound: 'Como ficou a última rodada',
    standings: 'Classificação final',
    again: 'Jogar de novo',
  },
  rules: {
    title: 'Como jogar',
    close: 'Fechar',
  },
  settings: {
    title: 'Configurações',
    open: 'Abrir configurações',
    turnSound: 'Notificação',
    turnSoundHint: 'Toca um aviso quando chegar a sua vez de jogar no modo online.',
  },
  error: {
    title: 'Algo deu errado',
    hint: 'A partida não conseguiu continuar. Você pode recomeçar.',
    retry: 'Recomeçar',
  },
  online: {
    lobby: {
      title: 'Jogar online',
      intro: 'Crie uma sala e chame os amigos: cada um joga do próprio aparelho.',
      name: 'Seu nome',
      nameRequired: 'Digite o seu nome.',
      // O que fazer primeiro: as configurações de sala só aparecem para quem cria.
      mode: 'Criar ou entrar',
      modeCreate: 'Criar',
      modeJoin: 'Entrar',
      create: 'Criar sala',
      turnTime: 'Tempo por turno',
      turnTimeHint:
        'Vale para cada turno e para a olhada inicial. Quem demora mais que isso perde a vez, sem virar carta.',
      turnUnlimited: 'Sem limite',
      customTurnTime: 'Outro valor',
      hasCode: 'Recebeu um código?',
      code: 'Código da sala',
      codeRequired: 'Digite o código da sala.',
      join: 'Entrar na sala',
      back: 'Voltar ao menu',
    },
    room: {
      code: 'Código da sala',
      codeHint: 'Quem entra de outro aparelho digita este código.',
      turnTime: (seconds: number) =>
        seconds === 0 ? 'Tempo por turno: sem limite' : `Tempo por turno: ${seconds} s`,
      scoreLimit: (points: number) =>
        points === 1 ? 'Partida até 1 ponto' : `Partida até ${points} pontos`,
      players: (count: number) => `Jogadores (${count})`,
      host: 'Anfitrião',
      you: 'você',
      disconnected: 'desconectou',
      start: 'Começar a partida',
      missing: (missing: number) =>
        missing === 1
          ? 'Falta 1 jogador para começar.'
          : `Faltam ${missing} jogadores para começar.`,
      waitingHost: 'Aguardando o anfitrião começar a partida.',
      leave: 'Sair da sala',
      closeRoom: 'Encerrar sala para todos',
    },
    status: {
      connecting: 'Conectando ao servidor…',
      reconnecting: 'Conexão caiu. Reconectando…',
      // A olhada inicial é simultânea: o aviso cita todos que ainda não concluíram.
      looking: (count: number, names: string) =>
        count === 1
          ? `${names} está olhando as cartas…`
          : `${names} estão olhando as cartas…`,
      // O aviso cita quem caiu; quando há mais de um, a tela junta os nomes.
      disconnected: (names: string) => `${names} desconectou — aguardando reconexão.`,
      roundOverHint: 'Todas as mãos foram reveladas. Abra o resultado quando quiser.',
    },
    gameOver: {
      waiting: 'Aguardando o anfitrião começar outra partida.',
    },
    // O recorde garante que todo motivo de recusa do servidor tenha frase própria.
    errors: {
      'invalid-message': 'O servidor não entendeu uma mensagem. Atualize a página.',
      'bad-name': 'Esse nome não vale: está vazio ou é longo demais.',
      'name-taken': 'Alguém na sala já usa esse nome. Escolha outro.',
      'room-not-found': 'Sala não encontrada. Confira o código.',
      'room-full': 'A sala está cheia.',
      'room-closed': 'A sala foi encerrada no servidor.',
      'already-started': 'A partida dessa sala já começou.',
      'not-host': 'Só o anfitrião pode fazer isso.',
      'not-enough-players': 'A partida precisa de mais jogadores.',
      'bad-token': 'Sua sessão não vale mais. Entre na sala de novo.',
      'not-in-room': 'Você não está mais nessa sala.',
      'game-error': 'Sua última jogada não foi aceita. Tente de novo.',
    } as Record<ErrorCode, string>,
  },
} as const

export const RULES: readonly { title: string; text: string; items?: readonly string[] }[] = [
  {
    title: 'Objetivo',
    text: 'Ter a menor soma de pontos. Quando a partida acaba, vence quem somou menos.',
  },
  {
    title: 'As cartas',
    text: 'Dois baralhos, 104 cartas. Ás vale 1, os números valem o valor da carta, Valete e Dama valem 10 e Rei vale 0.',
  },
  {
    title: 'Começo da rodada',
    text: 'Uma carta do monte é virada para começar o descarte. Depois, cada jogador recebe 4 cartas viradas para baixo e olha 2 delas. A olhada não é um turno e todos olham ao mesmo tempo (no mesmo aparelho, um de cada vez, passando o aparelho): a rodada começa quando todos terminam, com o jogador sorteado. Ele já pode pegar a carta do descarte. Só o dono vê as cartas que já olhou.',
  },
  {
    title: 'O turno',
    text: 'No seu turno, escolha uma ação:',
    items: [
      'Comprar carta: só você vê a carta que saiu do monte. Trocando, ela entra na sua mão em segredo e a carta que sai vai à vista para o descarte; descartando, ela entra no descarte à vista.',
      'Espiar: você avisa que vai olhar, compra uma carta e a descarta direto, e vira uma carta sua que estava para baixo.',
      'Pegar do descarte: a carta do topo do descarte entra na sua mão no lugar de uma carta sua.',
    ],
  },
  {
    title: 'Tchaca-tchaca',
    text: 'Depois de agir, você pode pedir tchaca-tchaca. Cada outro jogador joga mais um turno e a rodada acaba. Se você tiver a menor soma (vale empate), fica com 0 pontos. Se não tiver, seus pontos dobram.',
  },
  {
    title: 'Placar',
    text: 'No fim da rodada, a soma das suas cartas entra no placar. Quando alguém atinge a pontuação-limite, a partida acaba e vence quem tiver menos pontos. Se a liderança empatar, vem mais uma rodada.',
  },
  {
    title: 'Monte vazio',
    text: 'O descarte, menos a carta do topo, é embaralhado e vira o novo monte.',
  },
]
