// Dono da conexão online e da ponte para o GameContext.
//
// Um único useEffect cuida do socket: abre, reabre com backoff quando cai e,
// a cada reabertura, reentra na sala com a sessão salva (rejoin). O socket e a
// fila de saída vivem em ref — o React só enxerga o resultado: conn, room,
// game e error.
//
// Quando chega partida (`game`), o GameContext do modo "mesmo aparelho" é
// montado em volta dos filhos com uma GameApi compatível: TableScreen,
// Scoreboard, ActionBar e as telas de fim de rodada funcionam sem saber que o
// jogo é online. No lugar de `takeDevice` (não existe aparelho para pegar),
// cada cliente abre o resultado da rodada quando quer, como no hot-seat.
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react'
import type { Action } from '../../engine'
import { isServerMessage } from '../../protocol/guards'
import type { ClientMessage, ErrorCode, GameSync, RoomView } from '../../protocol/messages'
import { GameContext, type GameApi } from '../game-context'
import { OnlineContext, type Conn, type OnlineApi } from './online-context'
import { createBrowserSocket, type SocketLike } from './socket'
import { clearSession, loadSession, saveSession } from './session'

interface OnlineProviderProps {
  children: ReactNode
  /** Default é o WebSocket do browser; os testes injetam um falso. */
  createSocket?: () => SocketLike
}

// Erros de sessão não recuperável: as credenciais não valem mais nada e o
// cliente volta ao lobby. Os demais são só avisos para a tela atual.
const FATAL_ERRORS: ReadonlySet<ErrorCode> = new Set([
  'bad-token',
  'room-not-found',
  'room-closed',
])

// Backoff da reconexão: 1s, 2s, 4s… com teto, mais um jitter para as
// reconexões de vários clientes não baterem no servidor no mesmo instante.
const FIRST_BACKOFF_MS = 1000
const MAX_BACKOFF_MS = 15000
const JITTER_MS = 250

/** Controle de qual resultado de rodada já foi aberto neste cliente. */
interface RevealState {
  /** Maior rodada já vista na partida atual: ao recuar, é partida nova. */
  seenRound: number
  revealedRound: number
}

const INITIAL_REVEAL: RevealState = { seenRound: 0, revealedRound: 0 }

export function OnlineProvider({ children, createSocket = createBrowserSocket }: OnlineProviderProps) {
  const [conn, setConn] = useState<Conn>('connecting')
  const [room, setRoom] = useState<RoomView | null>(null)
  const [game, setGame] = useState<GameSync | null>(null)
  const [error, setError] = useState<ErrorCode | null>(null)
  const [reveal, setReveal] = useState<RevealState>(INITIAL_REVEAL)
  // Jogada enviada e resposta ainda não chegou: os controles de mesa travam.
  const [busy, setBusy] = useState(false)

  // O factory vai em ref para o efeito da conexão não refazer a cada render.
  const createSocketRef = useRef(createSocket)
  useEffect(() => {
    createSocketRef.current = createSocket
  }, [createSocket])

  const socketRef = useRef<SocketLike | null>(null)
  const openRef = useRef(false)
  // Mensagens escritas com o socket fora: saem na reabertura, na mesma ordem.
  const outboxRef = useRef<ClientMessage[]>([])
  // O `joined` do servidor não devolve o nome; guardamos o que foi enviado.
  const nameRef = useRef<string | null>(null)

  const send = useCallback((message: ClientMessage) => {
    if (message.type === 'create' || message.type === 'join') {
      nameRef.current = message.name
    }
    const socket = socketRef.current
    if (openRef.current && socket) {
      socket.send(JSON.stringify(message))
      return
    }
    outboxRef.current.push(message)
  }, [])

  // Sair e encerrar compartilham tudo, menos a mensagem: as duas acabam com a
  // sessão local e voltam ao lobby; o eco do servidor só confirma.
  const leaveWith = useCallback(
    (message: ClientMessage) => {
      send(message)
      clearSession()
      // A fila pertencia à sessão que acabou de sair.
      outboxRef.current = []
      setRoom(null)
      setGame(null)
      setError(null)
      setBusy(false)
      setReveal(INITIAL_REVEAL)
    },
    [send],
  )

  const leave = useCallback(() => leaveWith({ type: 'leave' }), [leaveWith])
  const closeRoom = useCallback(() => leaveWith({ type: 'close-room' }), [leaveWith])

  const dismissError = useCallback(() => setError(null), [])

  useEffect(() => {
    let unmounted = false
    let attempts = 0
    let timer: ReturnType<typeof setTimeout> | null = null
    // O rejoin que sai na abertura é automático: se ele for recusado, é sessão
    // vencida (o servidor reiniciou e as salas são em memória), não erro que o
    // usuário tenha provocado — limpa calado em vez de acusar banner.
    let autoRejoin = false

    // Todo estado que o handler mexe vem de setState funcional ou de ref, então
    // ele pode nascer e morrer aqui dentro, sem fechar em valores velhos.
    const receive = (data: unknown) => {
      // O WebSocket pode entregar Blob/ArrayBuffer: só texto JSON interessa.
      if (typeof data !== 'string') return
      let message: unknown
      try {
        message = JSON.parse(data)
      } catch {
        return
      }
      if (!isServerMessage(message)) return

      switch (message.type) {
        case 'joined': {
          // O lugar foi devolvido: daqui em diante, erro é erro de verdade.
          autoRejoin = false
          // Credenciais do lugar: guardadas para a reconexão reentrar sozinha.
          const name =
            message.room.players.find((player) => player.id === message.playerId)?.name ??
            nameRef.current ??
            ''
          saveSession({
            code: message.room.code,
            playerId: message.playerId,
            token: message.token,
            name,
          })
          // Sala nova é começo limpo: sem partida nem recusa antiga na tela.
          setError(null)
          setRoom(message.room)
          setGame(null)
          setReveal(INITIAL_REVEAL)
          break
        }
        case 'sync': {
          setRoom(message.room)
          setGame(message.game)
          setBusy(false)
          // O resultado de rodada só fica aberto se este cliente o abriu; numa
          // partida nova (rodada menor que a maior vista) o controle recomeça.
          setReveal((current) => {
            const round = message.game ? message.game.table.round : 0
            if (message.game === null || round < current.seenRound) {
              return { seenRound: round, revealedRound: 0 }
            }
            return { seenRound: round, revealedRound: current.revealedRound }
          })
          break
        }
        case 'error': {
          // Recusa devolve o controle da mesa, mesmo quando o estado não muda.
          setBusy(false)
          if (FATAL_ERRORS.has(message.code)) {
            // Recusa do rejoin automático não vira banner: "confira o código"
            // sem código nenhum digitado só confunde. O `joined` e qualquer
            // recusa encerram a janela — inclusive `room-closed`, que chega
            // sempre depois do `joined` e por isso continua avisando.
            if (!autoRejoin) setError(message.code)
            autoRejoin = false
            clearSession()
            outboxRef.current = []
            setRoom(null)
            setGame(null)
            setReveal(INITIAL_REVEAL)
          } else {
            setError(message.code)
          }
          break
        }
      }
    }

    const open = () => {
      if (unmounted) return
      setConn('connecting')
      const socket = createSocketRef.current()
      socketRef.current = socket

      socket.onopen = () => {
        openRef.current = true
        attempts = 0
        setConn('online')
        // Reentrada vem antes de qualquer fila: é ela que devolve o lugar.
        const session = loadSession()
        if (session) {
          autoRejoin = true
          socket.send(
            JSON.stringify({
              type: 'rejoin',
              code: session.code,
              playerId: session.playerId,
              token: session.token,
            }),
          )
        }
        const queued = outboxRef.current
        outboxRef.current = []
        for (const message of queued) {
          socket.send(JSON.stringify(message))
        }
      }

      socket.onmessage = (event) => receive(event.data)

      socket.onclose = () => {
        // Só o close do socket da vez muda o estado: o StrictMode desmonta e
        // fecha o primeiro socket enquanto ele ainda conectava, e o close dele
        // chega DEPOIS que o segundo já existe — sem essa guarda, ele zeria a
        // referência do novo e o send passaria a enfilar no outbox para sempre.
        if (socketRef.current !== socket) return
        openRef.current = false
        socketRef.current = null
        setConn('offline')
        const delay = Math.min(FIRST_BACKOFF_MS * 2 ** attempts, MAX_BACKOFF_MS)
        attempts += 1
        timer = setTimeout(open, delay + Math.random() * JITTER_MS)
      }
    }

    open()
    return () => {
      unmounted = true
      if (timer !== null) clearTimeout(timer)
      openRef.current = false
      socketRef.current?.close()
      socketRef.current = null
    }
  }, [])

  const round = game?.table.round ?? 0
  const resultOpen = game !== null && reveal.revealedRound === round
  const revealResult = useCallback(
    () => setReveal((current) => ({ ...current, revealedRound: round })),
    [round],
  )
  const sendAction = useCallback(
    (action: Action) => {
      setBusy(true)
      send({ type: 'action', action })
    },
    [send],
  )
  // Online ninguém "pega o aparelho": a visão de cada um já é a dele.
  const takeDevice = useCallback(() => {}, [])

  const onlineApi = useMemo<OnlineApi>(
    () => ({ conn, room, game, error, send, leave, closeRoom, dismissError }),
    [conn, room, game, error, send, leave, closeRoom, dismissError],
  )

  const gameApi = useMemo<GameApi | null>(() => {
    if (!game) return null
    return {
      view: game.view,
      table: game.table,
      send: sendAction,
      busy,
      turnDeadline: game.turnDeadline ?? null,
      takeDevice,
      revealResult,
      resultOpen,
    }
  }, [game, sendAction, busy, takeDevice, revealResult, resultOpen])

  return (
    <OnlineContext value={onlineApi}>
      {/* O aviso react(refs) é falso positivo: `send` só toca na ref do socket
          na hora do evento (manda ou guarda na fila), nunca durante o render.
          A arquitetura pede o socket em ref justamente para o render não
          depender dele — a análise do aviso não acompanha essa fronteira. */}
      {/* oxlint-disable-next-line react/refs */}
      {gameApi ? <GameContext value={gameApi}>{children}</GameContext> : children}
    </OnlineContext>
  )
}
