// Explosão do tchaca-tchaca na tela de quem NÃO pediu: vídeo de explosão
// composto sobre a mesa (fundo preto + mix-blend screen), estrondo sincronizado,
// clarão dourado, banner cartoon e tremida da página. O chamador não vê nem
// ouve — o painel de espera dele já anuncia a jogada. Montado no
// OnlineGameShell, acima de qualquer tela.
import { useEffect, useRef, useState } from 'react'
import type { PublicView } from '../../engine'
import { TEXT } from '../../i18n/pt-BR'
import { playerName } from '../players'
import { useSettings } from '../settings/context'

interface TchacaExplosionProps {
  table: Pick<PublicView, 'tchaca' | 'players'>
  myId: string
}

interface Blast {
  callerName: string
  /** Capturada na hora do disparo: com movimento reduzido o efeito é só o banner. */
  reduced: boolean
}

// O efeito inteiro dura isto: o vídeo é cortado no apagar do overlay.
const BLAST_DURATION_MS = 2_500

export function TchacaExplosion({ table, myId }: TchacaExplosionProps) {
  const { settings } = useSettings()
  // O gatilho é a borda null → chamado no estado do tchaca, que o motor zera a
  // cada rodada — a borda reaparece sempre. O log não serve de gatilho: é
  // podado em 60 eventos, e a contagem para de crescer quando o tchaca antigo
  // sai da janela (era o bug do efeito sumir depois da primeira vez).
  const [seen, setSeen] = useState(() => table.tchaca !== null)
  const [blast, setBlast] = useState<Blast | null>(null)
  const videoRef = useRef<HTMLVideoElement | null>(null)
  const audioRef = useRef<HTMLAudioElement | null>(null)

  // A detecção vive no render: reagir a mudança de props com setState no corpo
  // é o padrão do React para ajustar estado sem efeito em cascata. Marca como
  // visto mesmo com o efeito desligado, para não disparar atrasado se ligar.
  if (table.tchaca && !seen) {
    setSeen(true)
    if (settings.blastAnimation && table.tchaca.callerId !== myId) {
      setBlast({
        callerName: playerName(table.players, table.tchaca.callerId),
        reduced: window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false,
      })
    }
  } else if (!table.tchaca && seen) {
    setSeen(false)
  }

  useEffect(() => {
    if (!blast) return
    // O vídeo é capturado agora: o cleanup não deve reler o ref.
    const video = videoRef.current
    const audio = audioRef.current
    if (!blast.reduced) {
      // A tremida vai no body: transform nele arrasta página e overlay juntos.
      document.body.classList.add('blast-shake')
      if (video) {
        // Rodadas diferentes repetem o vídeo do zero.
        video.currentTime = 0
        video.play()?.catch(() => {})
      }
    }
    // O estrondo não depende de movimento: com efeito reduzido, o banner
    // continua merecendo o som. O OnlineGameShell dispensa o aviso de vez
    // justamente para dar lugar a ele aqui.
    if (audio) {
      audio.currentTime = 0
      audio.play()?.catch(() => {})
    }
    const timeout = setTimeout(() => setBlast(null), BLAST_DURATION_MS)
    return () => {
      clearTimeout(timeout)
      document.body.classList.remove('blast-shake')
      video?.pause()
      audio?.pause()
    }
  }, [blast])

  const playing = blast !== null && !blast.reduced

  // O vídeo fica sempre montado com preload (enquanto o efeito está ligado):
  // quando o tchaca chegar, ele sai na hora, sem esperar download. Invisível,
  // sem tomar clique nenhum.
  return (
    <>
      {settings.blastAnimation && (
        <>
          <video
            ref={videoRef}
            src="/videos/tchaca-explosion.mp4"
            muted
            playsInline
            preload="auto"
            disablePictureInPicture
            onEnded={() => setBlast(null)}
            className={`pointer-events-none fixed inset-0 z-50 h-full w-full object-cover mix-blend-screen ${playing ? '' : 'invisible'}`}
          />
          {/* Sempre montado com preload, como o vídeo: quando o tchaca chegar,
              o estrondo sai na hora, sem esperar download. O som (2,48s) acaba
              junto com o apagar do overlay (2,5s). */}
          <audio ref={audioRef} src="/sounds/blast-explosion.mp3" preload="auto" />
        </>
      )}
      {blast && (
        <div className="pointer-events-none fixed inset-0 z-50 flex flex-col items-center justify-center gap-4">
          {!blast.reduced && <div className="blast-flash absolute inset-0 bg-gold" />}
          <div className="relative flex flex-col items-center gap-4">
            <p
              role="alert"
              className="blast-pop rounded-3xl border-4 border-card-ink bg-danger px-8 py-4 text-center font-display text-5xl font-black text-cream uppercase shadow-[0_8px_0_0_var(--color-card-ink)] sm:text-7xl"
            >
              {TEXT.blast.shout}
            </p>
            <p className="chip chip-paper rounded-xl text-base font-semibold sm:text-lg">
              {TEXT.blast.by(blast.callerName)}
            </p>
          </div>
        </div>
      )}
    </>
  )
}
