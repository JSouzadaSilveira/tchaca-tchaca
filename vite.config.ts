import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  server: {
    // No dev o servidor do jogo roda em outro processo (npm run dev:server);
    // o proxy esconde a porta dele: o cliente sempre fala com /ws relativo.
    proxy: {
      '/ws': { target: 'ws://localhost:8787', ws: true },
    },
  },
  test: {
    // O motor é TypeScript puro, então os testes rodam em Node, sem DOM.
    // Os testes de interface pedem jsdom no próprio arquivo.
    environment: 'node',
  },
})
