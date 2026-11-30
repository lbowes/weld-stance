import react from '@vitejs/plugin-react'
import { defineConfig } from 'vitest/config'

export default defineConfig({
  base: '/weld-stance/',
  plugins: [react()],
  server: {
    host: true,
    port: 4731,
    strictPort: true,
    allowedHosts: true,
  },
  preview: {
    host: true,
    port: 4731,
    strictPort: true,
    allowedHosts: true,
  },
  test: {
    environment: 'node',
    include: ['src/**/*.test.ts'],
  },
})
