import tailwindcss from '@tailwindcss/vite'
import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

// https://vite.dev/config/
export default defineConfig({
  plugins: [react(), tailwindcss()],
  test: {
    // O motor é TypeScript puro, então os testes rodam em Node, sem DOM.
    // Os testes de interface pedem jsdom no próprio arquivo.
    environment: 'node',
  },
})
