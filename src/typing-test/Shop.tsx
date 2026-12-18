import { useEffect, useRef, useState } from 'react'
import { cosmetics, packs, type Outfit, type Session } from './catalog'
import { createRing } from './boxing'
import { Icon } from './Icon'
import './shop.css'

export async function api<T = Session>(path: string, data?: object): Promise<T> {
  const response = await fetch('/api/' + path, data ? {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data),
  } : {})
  if (!response.headers.get('content-type')?.includes('application/json')) throw new Error('The Typefighter server is unavailable.')
  const body = await response.json()
  if (!response.ok) throw new Error(body.error || 'Request failed.')
  return body
}

type Props = { session: Session; update: (session: Session) => void }
type Checkout = new (options: object) => { open: () => void }
declare global { interface Window { Razorpay?: Checkout } }

async function checkout(units: number, name: string): Promise<Session> {
  if (!window.Razorpay) await new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = 'https://checkout.razorpay.com/v1/checkout.js'
    script.onload = () => resolve()
    script.onerror = () => reject(new Error('Could not load Razorpay.'))
    document.head.append(script)
  })
  const order = await api<object>('order', { units, name })
  return new Promise((resolve, reject) => {
    const Gateway = window.Razorpay!
    new Gateway({
      ...order, name: 'Typefighter', description: units + ' Typucks',
      theme: { color: '#bb422c' },
      handler: (payment: object) => resolve(api('confirm', payment)),
      modal: { ondismiss: () => reject(new Error('Checkout closed.')) },
    }).open()
  })
}

function Preview({ outfit }: { outfit: Outfit }) {
  const ref = useRef<HTMLCanvasElement>(null)
  useEffect(() => {
    const ring = createRing(ref.current!, outfit, {}, true)
    if (!ring) return
    const reduced = matchMedia('(prefers-reduced-motion: reduce)')
    let frame = 0
    function render(time: number) {
      ring!.draw(time / 1000, 0, 1, 0, false, false, reduced.matches, 0)
      frame = requestAnimationFrame(render)
    }
    frame = requestAnimationFrame(render)
    return () => { cancelAnimationFrame(frame); ring.dispose() }
  }, [outfit.suit, outfit.gloves, outfit.headgear])
  return <canvas className="outfit-preview" ref={ref} aria-label="Fighter preview" />
}

export function Account({ session, update }: Props) {
  const [register, setRegister] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const user = session.profile
  async function submit(path: string, data: object) {
    setMessage('')
    setBusy(true)
    try { update(await api(path, data)) }
    catch (err) { setMessage((err as Error).message) }
    finally { setBusy(false) }
  }
  return <section className="secondary-page">
    <h1>{user ? 'Profile' : 'Account'}<span className="brand-period">.</span></h1>
    {user ? <div className="card profile">
      <Preview outfit={user.outfit} />
      <div>
        <h2>{user.name}</h2>
        <p className="money">{user.balance} Typucks</p>
        <h3>Multiplayer</h3>
        <p>{user.wins} {user.wins === 1 ? 'win' : 'wins'} · {user.losses} {user.losses === 1 ? 'loss' : 'losses'} · {user.draws} {user.draws === 1 ? 'draw' : 'draws'}</p>
        <h3>Solo</h3>
        <p>{user.tests} {user.tests === 1 ? 'test' : 'tests'} · Best {user.best} WPM</p>
        <button className="restart-button" disabled={busy} onClick={() => submit('logout', {})}>Sign out</button>
      </div>
    </div> : <form className="card lobby" onSubmit={event => {
      event.preventDefault()
      submit(register ? 'register' : 'login', Object.fromEntries(new FormData(event.currentTarget)))
    }}>
      <div className="segments">
        <button type="button" aria-pressed={!register} onClick={() => setRegister(false)}>Sign in</button>
        <button type="button" aria-pressed={register} onClick={() => setRegister(true)}>Create account</button>
      </div>
      <p>Save your stats, outfits and Typucks across devices. New players start with 250 Typucks.</p>
      <label>Username<input name="name" autoComplete="username" pattern="[a-zA-Z0-9_]{3,16}" placeholder="3–16 letters, numbers or _" required /></label>
      <label>Password<input name="password" autoComplete={register ? 'new-password' : 'current-password'} minLength={10} maxLength={128} type="password" placeholder="At least 10 characters" required /></label>
      <button className="restart-button primary" disabled={busy}>{register ? 'Register' : 'Sign in to Typefighter'}</button>
    </form>}
    {message && <p role="alert">{message}</p>}
  </section>
}

export function Shop({ session, update, signIn }: Props & { signIn: () => void }) {
  const [selected, select] = useState<string>('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const user = session.profile
  const fitting = useRef<HTMLDivElement>(null)
  const item = cosmetics.find(c => c.id === selected)
  const outfit = { ...user?.outfit }
  const owned = item && user?.owned.includes(item.id)
  const active = item && outfit[item.slot] === item.id
  if (item) outfit[item.slot] = item.id
  async function act(action: Promise<Session>, success: string) {
    setBusy(true)
    setMessage('')
    try {
      update(await action)
      setMessage(success)
      select('')
    } catch (err) { setMessage((err as Error).message) }
    finally { setBusy(false) }
  }
  return <section className="secondary-page shop">
    <div className="shop-heading"><h1>Store<span className="brand-period">.</span></h1>
      {user ? <a className="money" href="#packs">{user.balance} Typucks +</a> :
        <button className="restart-button" onClick={signIn}>Sign in to buy</button>}
    </div>
    <p>Preview a look, then equip it for solo and multiplayer fights.</p>
    <div className="shop-grid">
      <div className="card fitting" ref={fitting}>
        <Preview outfit={outfit} />
        <h2>{item?.name ?? 'Your fighter'}</h2>
        {item && <button className="restart-button" disabled={busy || !!(user && !owned && user.balance < item.price)}
          onClick={() => user ? act(api(owned ? 'equip' : 'buy', { id: item.id, name: user.name }),
            item.name + (active ? ' removed.' : ' equipped.')) : signIn()}>
          {!user ? 'Sign in to buy' : active ? 'Remove' : owned ? 'Equip' :
            user.balance < item.price ? 'Not enough Typucks' : 'Buy & equip · ' + item.price + ' Typucks'}
        </button>}
        {selected && <button className="clear-preview" onClick={() => select('')}>Reset preview</button>}
      </div>
      <div className="wardrobe">
        {(['suit', 'gloves', 'headgear'] as const).map(slot => <div key={slot}>
          <h2>{slot}</h2>
          <div className="shelf">{cosmetics.filter(c => c.slot === slot).map(c =>
            <button className="card product" key={c.id} aria-pressed={selected === c.id} disabled={busy}
              onClick={() => {
                select(c.id)
                setMessage('')
                if (window.matchMedia('(max-width: 760px)').matches) fitting.current?.scrollIntoView({ block: 'nearest' })
              }}>
              <span className={'swatch ' + slot} style={{ backgroundColor: '#' + c.color.toString(16).padStart(6, '0') }} />
              <strong>{c.name}</strong>
              <span>{user?.outfit[slot] === c.id ? <><Icon name="check" size={14} /> Equipped</> :
                user?.owned.includes(c.id) ? 'Owned' : c.price + ' Typucks'}</span>
            </button>)}</div>
        </div>)}
      </div>
    </div>
    <p role="status">{message}</p>
    <h2 id="packs">Buy Typucks</h2>
    <p>For cosmetics only. Typucks cannot be transferred or redeemed for cash.</p>
    <div className="shelf packs">{packs.map(pack =>
      <button className="card product" key={pack.units} disabled={busy || session.checkout === 'off'}
        onClick={() => user ? act(checkout(pack.units, user.name), 'Payment confirmed. Typucks added.') : signIn()}>
        <strong>{pack.units} Typucks</strong><span>₹{pack.rupees} · Razorpay</span>
      </button>)}</div>
    {session.checkout !== 'live' && <p>{session.checkout === 'off' ? 'Purchases are unavailable until the server owner configures checkout.' : 'Test checkout only. No real payments.'}</p>}
  </section>
}
