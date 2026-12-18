import { createApi } from './api.ts'
import { createServer } from 'node:http'
import { readFileSync, readdirSync } from 'node:fs'
import { extname } from 'node:path'
import { attachDuels } from './duels.ts'

// Serve only files in the build manifest, never paths supplied by a request.
const types: Record<string, string> = {
  '.html': 'text/html; charset=utf-8', '.css': 'text/css', '.js': 'text/javascript',
  '.woff2': 'font/woff2', '.txt': 'text/plain; charset=utf-8',
}
const files = new Map<string, { content: Buffer; type: string }>()
for (const path of readdirSync('dist', { recursive: true, encoding: 'utf8' })) {
  const type = types[extname(path)]
  if (type) files.set('/' + path.replaceAll('\\', '/'), { type, content: readFileSync('dist/' + path) })
}
const api = createApi()
const http = createServer((req, res) => {
  if (req.url?.startsWith('/api/')) return api.handle(req, res)
  const path = req.url?.split('?')[0] || '/'
  const file = files.get(path === '/' ? '/index.html' : path)
  if (!file) return res.writeHead(404).end()
  res.writeHead(200, { 'Content-Type': file.type })
  res.end(file.content)
})
attachDuels(http, api.store)
const port = Number(process.env.PORT || 4173)
http.listen(port, process.env.HOST || '0.0.0.0', () => console.log('Typefighter listening on port ' + port))
