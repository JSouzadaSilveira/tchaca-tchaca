// A conexão com o servidor por trás de uma interface estrutural.
//
// O provider não depende do WebSocket do browser: os testes injetam um socket
// falso pela mesma interface, e o default aqui embaixo satisfaz com o real.
export interface SocketLike {
  send(data: string): void
  close(): void
  onopen: ((event: Event) => void) | null
  onmessage: ((event: MessageEvent) => void) | null
  onerror: ((event: Event) => void) | null
  onclose: ((event: CloseEvent) => void) | null
}

/**
 * Caminho relativo /ws: no desenvolvimento o Vite faz o proxy para o servidor
 * do jogo e, em produção, o mesmo endereço que serve as páginas serve o /ws —
 * o cliente nunca precisa saber em que porta o servidor está.
 */
export function createBrowserSocket(): SocketLike {
  // https pede wss: alguns navegadores recusam socket inseguro numa página segura.
  const protocol = window.location.protocol === 'https:' ? 'wss' : 'ws'
  return new WebSocket(`${protocol}://${window.location.host}/ws`)
}
