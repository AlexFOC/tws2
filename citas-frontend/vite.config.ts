import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  server: {
    port: 5173,
    proxy: {
      // Rutas dirigidas al microservicio del Agente MCP
      '/api/chat': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      '/api/mcp': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      // Resto de APIs dirigidas a Spring Boot
      '/api': {
        target: 'http://localhost:8080',
        changeOrigin: true,
      }
    }
  }
})
