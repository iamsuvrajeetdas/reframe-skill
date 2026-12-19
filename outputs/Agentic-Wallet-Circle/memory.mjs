import {bindContext} from './public/context.js'
const uuid = w => {
  if (typeof w !== 'string' || !/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(w))
    throw new TypeError('Invalid wallet ID')
}
export function makeMemory(db,clock=Date.now) {
  db.exec(`CREATE TABLE IF NOT EXISTS buddy_memory(
    wallet TEXT PRIMARY KEY, day INTEGER NOT NULL, destination TEXT,
    budget INTEGER, topic TEXT)`)
  const read = db.prepare('SELECT destination,budget,topic FROM buddy_memory WHERE wallet=? AND day=?')
  const write = db.prepare('INSERT OR REPLACE INTO buddy_memory(wallet,day,destination,budget,topic) VALUES (?,?,?,?,?)')
  const clear = db.prepare('DELETE FROM buddy_memory WHERE wallet=?')
  function forget(wallet) { uuid(wallet); return clear.run(wallet).changes > 0 }
  return bindContext(read,write,forget,clock)
}
