import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

export default defineConfig({
  plugins: [
    react(),
    tailwindcss(),
  ],
  build: {
    rollupOptions: {
      output: {
        manualChunks(id) {
          const normalizedId = id.replace(/\\/g, '/')
          if (
            normalizedId.includes('/node_modules/leaflet/')
            || normalizedId.includes('/node_modules/react-leaflet/')
            || normalizedId.includes('/node_modules/@react-leaflet/')
          ) {
            return 'leaflet'
          }
          if (normalizedId.includes('/node_modules/recharts/')) {
            return 'charts'
          }
          return undefined
        },
      },
    },
  },
})