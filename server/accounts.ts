import { DatabaseSync } from 'node:sqlite'
import { createHash, randomBytes, scrypt, timingSafeEqual } from 'node:crypto'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { cosmetics, type Profile, type Result } from '../src/typing-test/catalog.ts'

export class Invalid extends Error {}
const digest = (token: string) => createHash('sha256').update(token).digest('hex')
const derive = (password: string, salt: string) => new Promise<Buffer>((resolve, reject) =>
  scrypt(password, salt, 64, { N: 32768, r: 8, p: 3, maxmem: 64 * 1024 * 1024 },
    (error, key) => error ? reject(error) : resolve(key)))

export function accounts(path = process.env.TYPEFIGHTER_DB || join(homedir(), '.typefighter.sqlite')) {
  const db = new DatabaseSync(path)
  db.exec(`
    PRAGMA journal_mode=WAL;
    PRAGMA busy_timeout=3000;
    CREATE TABLE IF NOT EXISTS users (
      id INTEGER PRIMARY KEY, name TEXT UNIQUE COLLATE NOCASE, salt TEXT, hash BLOB,
      balance INTEGER NOT NULL DEFAULT 250 CHECK(balance >= 0), outfit TEXT DEFAULT '{}',
      wins INTEGER DEFAULT 0, losses INTEGER DEFAULT 0, draws INTEGER DEFAULT 0
    );
    CREATE TABLE IF NOT EXISTS sessions (token TEXT PRIMARY KEY, uid INTEGER REFERENCES users, expires INTEGER);
    CREATE TABLE IF NOT EXISTS inventory (uid INTEGER REFERENCES users, item TEXT, PRIMARY KEY(uid,item));
    CREATE TABLE IF NOT EXISTS results (uid INTEGER REFERENCES users, run TEXT, wpm INTEGER, data TEXT, PRIMARY KEY(uid,run));
    CREATE TABLE IF NOT EXISTS orders (
      id TEXT PRIMARY KEY, uid INTEGER REFERENCES users, amount INTEGER, units INTEGER,
      mode TEXT, payment TEXT UNIQUE
    );
  `)
  function transaction<T>(action: () => T) {
    db.exec('BEGIN IMMEDIATE')
    try {
      const result = action()
      db.exec('COMMIT')
      return result
    } catch (err) {
      db.exec('ROLLBACK')
      throw err
    }
  }
  const tokenOf = (cookie = '') => digest(cookie.match(/(?:^|; *)tf_session=([a-f0-9]{64})(?:;|$)/)?.[1] || '')
  function identify(cookie?: string) {
    return db.prepare('SELECT users.id,name,outfit FROM sessions JOIN users ON uid=users.id WHERE token=? AND expires>?')
      .get(tokenOf(cookie), Date.now()) as { id: number; name: string; outfit: string } | undefined
  }
  async function authenticate(name: string, password: string, register: boolean, cookie?: string) {
    if (typeof name !== 'string' || !/^[a-zA-Z0-9_]{3,16}$/.test(name)) throw new Invalid('Use 3–16 letters, numbers or underscores.')
    if (typeof password !== 'string' || password.length < 10 || password.length > 128) throw new Invalid('Use a password of 10–128 characters.')
    const previous = db.prepare('SELECT id, salt, hash FROM users WHERE name=?').get(name)
    const salt = String(previous?.salt || randomBytes(16).toString('hex'))
    const hash = await derive(password, salt)
    let uid = Number(previous?.id)
    if (register) {
      const inserted = db.prepare('INSERT OR IGNORE INTO users(name,salt,hash) VALUES (?,?,?)').run(name, salt, hash)
      if (!inserted.changes) throw new Invalid('That username is taken.')
      uid = Number(inserted.lastInsertRowid)
    } else if (!previous || !timingSafeEqual(hash, previous.hash as Uint8Array)) throw new Invalid('Incorrect username or password.')
    const token = randomBytes(32).toString('hex')
    db.prepare('DELETE FROM sessions WHERE expires<=? OR token=?').run(Date.now(), tokenOf(cookie))
    db.prepare('INSERT INTO sessions VALUES (?,?,?)').run(digest(token), uid, Date.now() + 30 * 86400000)
    return { uid, token }
  }
  function profile(uid: number): Profile {
    const row = db.prepare('SELECT name,balance,outfit,wins,losses,draws FROM users WHERE id=?').get(uid)!
    const stats = db.prepare('SELECT count(*) tests, coalesce(max(wpm),0) best FROM results WHERE uid=?').get(uid)!
    const history = db.prepare('SELECT data FROM results WHERE uid=? ORDER BY rowid DESC LIMIT 50').all(uid).map(r => JSON.parse(String(r.data)))
    const owned = db.prepare('SELECT item FROM inventory WHERE uid=?').all(uid).map(r => r.item)
    return { ...row, ...stats, owned, history, outfit: JSON.parse(String(row.outfit)) } as Profile
  }
  function shop(uid: number, id: string, buy: boolean) {
    const item = cosmetics.find(c => c.id === id)
    if (!item) throw new Invalid('Unknown item.')
    transaction(() => {
      const { owned, outfit } = profile(uid)
      if (buy) {
        if (owned.includes(id)) throw new Invalid('You already own this item.')
        if (!db.prepare('UPDATE users SET balance=balance-? WHERE id=? AND balance>=?').run(item.price, uid, item.price).changes)
          throw new Invalid('Not enough Typucks.')
        db.prepare('INSERT INTO inventory VALUES (?,?)').run(uid, id)
      } else if (!owned.includes(id)) throw new Invalid('Buy this item before equipping it.')
      if (outfit[item.slot] === id) delete outfit[item.slot]
      else outfit[item.slot] = id
      db.prepare('UPDATE users SET outfit=? WHERE id=?').run(JSON.stringify(outfit), uid)
    })
  }
  function save(uid: number, result: Result) {
    const { id, label, wpm, raw, accuracy, elapsed, errors } = result
    if (typeof id !== 'string' || !id || id.length > 100 || typeof label !== 'string' || label.length > 80 ||
        ![wpm, raw, accuracy, elapsed, errors].every(n => Number.isFinite(n) && n >= 0) || accuracy > 100)
      throw new Invalid('Invalid stats.')
    db.prepare('INSERT OR IGNORE INTO results VALUES (?,?,?,?)').run(uid, id, wpm,
      JSON.stringify({ id, label, wpm, raw, accuracy, elapsed, errors, date: new Date().toISOString() }))
  }
  function record(players: { uid?: number; hits: number }[]) {
    transaction(() => {
      for (const [i, player] of players.entries()) {
        if (!player.uid) continue
        const diff = player.hits - players[1 - i].hits
        const stat = diff > 0 ? 'wins' : diff < 0 ? 'losses' : 'draws'
        db.prepare('UPDATE users SET ' + stat + '=' + stat + '+1 WHERE id=?').run(player.uid)
      }
    })
  }
  function standings() {
    return db.prepare('SELECT name,wins,losses,draws FROM users WHERE wins+losses+draws>0 ORDER BY wins DESC,losses ASC,draws DESC,name LIMIT 50').all()
  }
  function logout(cookie?: string) { db.prepare('DELETE FROM sessions WHERE token=?').run(tokenOf(cookie)) }
  return { db, transaction, authenticate, identify, profile, shop, save, record, standings, logout }
}
export type Accounts = ReturnType<typeof accounts>
