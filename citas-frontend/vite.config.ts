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
      // Ruta hacia el Agente MCP en Python
      '/api/chat': {
        target: 'http://localhost:3001',
        changeOrigin: true,
      },
      // Ruta hacia el Servidor MCP oficial (Spring AI WebFlux)
      '/mcp': {
        target: 'http://localhost:7206',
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
