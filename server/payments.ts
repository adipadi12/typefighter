import { createHmac, randomUUID, timingSafeEqual } from 'node:crypto'
import { packs, type Session } from '../src/typing-test/catalog.ts'
import { Invalid, type Accounts } from './accounts.ts'

function verify(message: string | Buffer, signature: string, secret: string) {
  const expected = createHmac('sha256', secret).update(message).digest()
  if (typeof signature !== 'string' || !/^[a-f0-9]{64}$/.test(signature) ||
      !timingSafeEqual(expected, Buffer.from(signature, 'hex'))) throw new Invalid('Invalid signature.')
}

type Payment = { id: string; order_id: string; amount: number; currency: string; status: string; captured: boolean }

export function payments(store: Accounts, env = process.env, request = fetch) {
  const key = env.RAZORPAY_KEY_ID || ''
  const secret = env.RAZORPAY_KEY_SECRET || ''
  const webhookSecret = env.RAZORPAY_WEBHOOK_SECRET || ''
  const mode: Session['checkout'] = !key || !secret || !webhookSecret ? 'off' :
    key.startsWith('rzp_test_') ? 'test' :
    key.startsWith('rzp_live_') && env.TYPEFIGHTER_LIVE === '1' && env.PUBLIC_ORIGIN?.startsWith('https://') ? 'live' : 'off'
  const { db } = store
  if (mode !== 'off' && db.prepare('SELECT 1 FROM orders WHERE mode<>? LIMIT 1').get(mode))
    throw new Error('Use separate TYPEFIGHTER_DB files for test and live orders.')
  async function razorpay(path: string, payload?: object) {
    if (mode === 'off') throw new Invalid('Checkout is unavailable.')
    const response = await request('https://api.razorpay.com/v1/' + path, {
      headers: { Authorization: 'Basic ' + Buffer.from(key + ':' + secret).toString('base64'), 'Content-Type': 'application/json' },
      method: payload ? 'POST' : 'GET', body: payload && JSON.stringify(payload), signal: AbortSignal.timeout(10000),
    })
    if (!response.ok) throw new Invalid('Razorpay could not confirm this request. Check your wallet before retrying.')
    return response.json()
  }
  async function order(uid: number, units: number) {
    const pack = packs.find(p => p.units === units)
    if (!pack) throw new Invalid('Unknown Typucks pack.')
    const amount = pack.rupees * 100
    const data = await razorpay('orders', { amount, currency: 'INR', receipt: randomUUID() })
    if (!/^order_[a-zA-Z0-9]+$/.test(data.id) || data.amount !== amount || data.currency !== 'INR')
      throw new Invalid('Unexpected order details.')
    db.prepare('INSERT INTO orders(id,uid,amount,units,mode) VALUES (?,?,?,?,?)').run(data.id, uid, amount, units, mode)
    return { key, order_id: data.id, amount, currency: 'INR' }
  }
  function credit(payment: Payment) {
    if (!payment || !/^pay_[A-Za-z0-9]+$/.test(payment.id) || typeof payment.order_id !== 'string' ||
        payment.currency !== 'INR' || payment.status !== 'captured' || payment.captured !== true)
      throw new Invalid('Payment has not been captured yet. Check your wallet shortly.')
    store.transaction(() => {
      const row = db.prepare('SELECT * FROM orders WHERE id=? AND mode=?').get(payment.order_id, mode)
      if (!row || row.amount !== payment.amount) throw new Invalid('Order mismatch.')
      if (row.payment === payment.id) return
      if (row.payment || db.prepare('SELECT id FROM orders WHERE payment=?').get(payment.id)) throw new Invalid('Payment mismatch.')
      db.prepare('UPDATE orders SET payment=? WHERE id=?').run(payment.id, payment.order_id)
      db.prepare('UPDATE users SET balance=balance+? WHERE id=?').run(row.units, row.uid)
    })
  }
  async function confirm(uid: number, orderId: string, paymentId: string, signature: string) {
    if (mode === 'off' || typeof orderId !== 'string' || !/^pay_[A-Za-z0-9]+$/.test(paymentId)) throw new Invalid('Invalid payment.')
    const row = db.prepare('SELECT id FROM orders WHERE id=? AND uid=? AND mode=?').get(orderId, uid, mode)
    if (!row) throw new Invalid('Unknown order.')
    verify(row.id + '|' + paymentId, signature, secret)
    const payment: Payment = await razorpay('payments/' + paymentId)
    if (payment.id !== paymentId || payment.order_id !== row.id) throw new Invalid('Payment mismatch.')
    credit(payment)
  }
  function webhook(raw: Buffer, signature: string) {
    if (mode === 'off') throw new Invalid('Checkout disabled.')
    verify(raw, signature, webhookSecret)
    const event = JSON.parse(raw.toString())
    if (event.event === 'payment.captured') {
      const payment = event.payload?.payment?.entity
      // A merchant may use this account for more than one storefront.
      if (payment?.order_id && db.prepare('SELECT 1 FROM orders WHERE id=?').get(payment.order_id)) credit(payment)
    }
  }
  return { mode, order, confirm, webhook }
}
