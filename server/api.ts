import type { IncomingMessage, ServerResponse } from 'node:http'
import { accounts, Invalid } from './accounts.ts'
import { payments } from './payments.ts'

export function sameOrigin(req: IncomingMessage) {
  const origin = req.headers.origin
  return process.env.PUBLIC_ORIGIN ? origin === process.env.PUBLIC_ORIGIN :
    ['https://', 'http://'].some(scheme => origin === scheme + req.headers.host)
}

export function createApi() {
  const store = accounts()
  const pay = payments(store)
  const attempts = new Map<string, { until: number; count: number }>()
  let hashing = 0
  async function handle(req: IncomingMessage, res: ServerResponse) {
    const path = req.url
    res.setHeader('Cache-Control', 'no-store')
    res.setHeader('Content-Type', 'application/json')
    function send(data: object, status = 200) {
      res.statusCode = status
      res.end(JSON.stringify(data))
    }
    try {
      const cookie = req.headers.cookie
      const user = store.identify(cookie)
      let uid = user?.id
      function session() {
        send({ profile: uid ? store.profile(uid) : null, checkout: pay.mode })
      }
      if (req.method === 'GET' && path === '/api/session') return session()
      if (req.method === 'GET' && path === '/api/rankings') return send(store.standings())
      const webhook = path === '/api/razorpay/webhook'
      if (req.method !== 'POST' || (!webhook && (!sameOrigin(req) || !req.headers['content-type']?.startsWith('application/json'))))
        return send({ error: 'Request rejected.' }, 403)
      const chunks: Buffer[] = []
      let size = 0
      for await (const chunk of req) {
        size += chunk.length
        if (size > (webhook ? 131072 : 4096)) throw new Invalid('Request too large.')
        chunks.push(chunk)
      }
      const raw = Buffer.concat(chunks)
      if (webhook) {
        pay.webhook(raw, String(req.headers['x-razorpay-signature'] || ''))
        return send({ ok: true })
      }
      const body = JSON.parse(raw.toString())
      if (!body || typeof body !== 'object') throw new Invalid('Invalid request.')
      const secure = process.env.PUBLIC_ORIGIN?.startsWith('https://') || req.headers.origin?.startsWith('https://')
      const setCookie = (token: string) => res.setHeader('Set-Cookie',
        'tf_session=' + token + '; Path=/; HttpOnly; SameSite=Lax; Max-Age=' + (token ? 2592000 : 0) + (secure ? '; Secure' : ''))
      if (path === '/api/register' || path === '/api/login') {
        const ip = String(req.socket.remoteAddress)
        for (const [key, value] of attempts) if (value.until <= Date.now()) attempts.delete(key)
        const bucket = attempts.get(ip) || { until: Date.now() + 60000, count: 0 }
        attempts.set(ip, bucket)
        if (++bucket.count > 20 || hashing >= 4) return send({ error: 'Please try again in a minute.' }, 429)
        hashing++
        try {
          const auth = await store.authenticate(body.name, body.password, path === '/api/register', cookie)
          setCookie(auth.token)
          uid = auth.uid
        } finally { hashing-- }
      } else if (path === '/api/logout') {
        store.logout(cookie)
        setCookie('')
        uid = undefined
      } else if (!uid) return send({ error: 'Sign in to continue.' }, 401)
      else if (path !== '/api/confirm' && body.name !== user?.name) throw new Invalid('Account changed. Refresh this page.')
      else if (path === '/api/buy' || path === '/api/equip') store.shop(uid, body.id, path === '/api/buy')
      else if (path === '/api/solo') {
        if (!body.result) throw new Invalid('Missing result.')
        store.save(uid, body.result)
      } else if (path === '/api/order') return send(await pay.order(uid, body.units))
      else if (path === '/api/confirm') await pay.confirm(uid, body.razorpay_order_id, body.razorpay_payment_id, body.razorpay_signature)
      else return send({ error: 'Unknown request.' }, 404)
      session()
    } catch (error) {
      if (error instanceof Invalid) return send({ error: error.message }, 400)
      if (error instanceof SyntaxError) return send({ error: 'Invalid request.' }, 400)
      send({ error: 'Server unavailable. Please try again.' }, 500)
    }
  }
  return { store, handle }
}
