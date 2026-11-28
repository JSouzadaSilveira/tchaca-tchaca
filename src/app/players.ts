// Nome de um jogador pelo id, para montar as frases do histórico.

interface Named {
  id: string
  name: string
}

export function playerName(players: readonly Named[], playerId: string): string {
  return players.find((player) => player.id === playerId)?.name ?? 'alguém'
}
