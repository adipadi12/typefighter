import test from 'node:test'
import assert from 'node:assert/strict'
import { createHmac } from 'node:crypto'
import { mkdtempSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { accounts } from '../server/accounts.ts'
import { payments } from '../server/payments.ts'

test('account login, items, session, history and standings survive reopening SQLite', async t => {
  const directory = mkdtempSync(join(tmpdir(), 'tf-store-'))
  const path = join(directory, 'store.sqlite')
  let store = accounts(path)
  t.after(() => {
    store.db.close()
    rmSync(directory, { recursive: true, force: true })
  })
  const { uid, token } = await store.authenticate('Fighter', 'a long test password', true)
  const cookie = 'tf_session=' + token
  assert.throws(() => store.shop(uid, 'crown', false))
  assert.throws(() => store.shop(uid, 'missing', true))
  store.shop(uid, 'crown', true)
  assert.throws(() => store.shop(uid, 'crown', true))
  assert.throws(() => store.shop(uid, 'jade', true))
  const result = { id: 'run', label: '30s', wpm: 90, raw: 95, accuracy: 92, elapsed: 8400, errors: 3 }
  store.save(uid, result)
  store.save(uid, result)
  store.record([{ uid, hits: 10 }, { hits: 5 }])
  store.db.close()
  store = accounts(path)
  assert.equal(store.identify(cookie).id, uid)
  const profile = store.profile(uid)
  assert.equal(profile.tests, 1)
  assert.equal(profile.best, 90)
  assert.equal(profile.balance, 0)
  assert.equal(profile.outfit.headgear, 'crown')
  assert.deepEqual(profile.owned, ['crown'])
  assert.equal(store.standings()[0].wins, 1)
  store.shop(uid, 'crown', false)
  assert.deepEqual(store.profile(uid).outfit, {})
  store.logout(cookie)
  assert.equal(store.identify(cookie), undefined)
  await assert.rejects(store.authenticate('fighter', 'incorrect password', false))
  await assert.rejects(store.authenticate('FIGHTER', 'a long test password', true))
  assert.equal((await store.authenticate('fighter', 'a long test password', false)).uid, uid)
})

const env = { RAZORPAY_KEY_ID: 'rzp_test_example', RAZORPAY_KEY_SECRET: 'example-key', RAZORPAY_WEBHOOK_SECRET: 'example-hook' }
const sign = (data, secret) => createHmac('sha256', secret).update(data).digest('hex')

test('Razorpay credits only a matching captured payment, once across both delivery paths', async t => {
  const store = accounts(':memory:')
  t.after(() => store.db.close())
  const { uid } = await store.authenticate('Player', 'temporary test pass', true)
  const entity = { id: 'pay_ABC', order_id: 'order_ABC', amount: 4900, currency: 'INR', status: 'captured', captured: true }
  const pay = payments(store, env, async (url, options) => {
    if (url.endsWith('/orders')) {
      const order = JSON.parse(options.body)
      assert.equal(order.amount, 4900)
      assert.equal(order.currency, 'INR')
      return Response.json({ id: 'order_ABC', ...order })
    }
    assert.ok(url.endsWith('/payments/pay_ABC'))
    return Response.json(entity)
  })
  assert.equal(payments(store, {}).mode, 'off')
  await assert.rejects(payments(store, {}).order(uid, 100))
  await assert.rejects(pay.order(uid, 999))
  const order = await pay.order(uid, 100)
  assert.equal(order.amount, 4900)
  const signature = sign('order_ABC|pay_ABC', env.RAZORPAY_KEY_SECRET)
  const confirm = (id, sig) => pay.confirm(id, 'order_ABC', 'pay_ABC', sig)
  await assert.rejects(confirm(uid + 1, signature))
  await assert.rejects(confirm(uid, '0'.repeat(64)))
  function notify(fields = {}, secret = env.RAZORPAY_WEBHOOK_SECRET) {
    const raw = Buffer.from(JSON.stringify({ event: 'payment.captured', payload: { payment: { entity: { ...entity, ...fields } } } }))
    pay.webhook(raw, sign(raw, secret))
  }
  assert.throws(() => notify({}, 'wrong-secret'))
  for (const invalid of [{ amount: 1 }, { currency: 'USD' }, { status: 'authorized' }, { captured: false }]) {
    assert.throws(() => notify(invalid))
  }
  assert.equal(store.profile(uid).balance, 250)
  notify()
  notify()
  await confirm(uid, signature)
  assert.equal(store.profile(uid).balance, 350)
  const live = { ...env, RAZORPAY_KEY_ID: 'rzp_live_example', PUBLIC_ORIGIN: 'https://example.org' }
  assert.equal(payments(store, live).mode, 'off')
  assert.throws(() => payments(store, { ...live, TYPEFIGHTER_LIVE: '1' }), /separate/)
})
