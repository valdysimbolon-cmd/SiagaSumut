import { env } from 'node:process'
import { defineConfig } from 'vite'
import react from '@vitejs/plugin-react'
import tailwindcss from '@tailwindcss/vite'

if (env.VERCEL_ENV === 'production') {
  const apiBaseUrl = env.VITE_API_BASE_URL
  if (!apiBaseUrl) {
    throw new Error('VITE_API_BASE_URL must point to the public API before a Vercel production build.')
  }

  const apiUrl = new URL(apiBaseUrl)
  const isLocalHost = ['localhost', '127.0.0.1', '0.0.0.0', '[::1]'].includes(apiUrl.hostname)
    || apiUrl.hostname.endsWith('.localhost')
  if (
    apiUrl.protocol !== 'https:'
    || isLocalHost
    || apiUrl.username
    || apiUrl.password
    || apiUrl.pathname !== '/'
    || apiUrl.search
    || apiUrl.hash
  ) {
    throw new Error('VITE_API_BASE_URL must be an HTTPS public API origin without a path.')
  }
}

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