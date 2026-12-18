import { attachDuels } from './server/duels.ts'
import { createApi } from './server/api.ts'
import { defineConfig, type ViteDevServer, type PreviewServer } from 'vite'
import react from '@vitejs/plugin-react'

function configure(server: ViteDevServer | PreviewServer) {
  const api = createApi()
  server.middlewares.use((req, res, next) => {
    if (req.url?.startsWith('/api/')) return api.handle(req, res)
    next()
  })
  if (server.httpServer) {
    attachDuels(server.httpServer, api.store)
    server.httpServer.on('close', () => api.store.db.close())
  }
}
export default defineConfig({
  plugins: [react(), { name: 'duels', configureServer: configure, configurePreviewServer: configure }],
  base: './',
})
