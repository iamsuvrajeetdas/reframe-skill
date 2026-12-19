import test from 'node:test'
import assert from 'node:assert/strict'
import {openJournal} from './public/journal.js'

// Minimal transaction double for Node. WebCrypto and structured cloning are
// real. Browser persistence and quota failures require a device smoke test.
function storage() {
  let row, fresh = true
  const store = {
    add(value) { row = structuredClone(value) },
    put(value) { row = structuredClone(value) }
  }
  const db = {
    createObjectStore() {return store}, close() {},
    transaction() {
      const tx = {
        abort() { tx.aborted = true },
        objectStore() {
          return {...store, get() {
            const req = {}
            queueMicrotask(() => {
              req.result = structuredClone(row)
              req.onsuccess()
              if (tx.aborted) tx.onabort()
              else tx.oncomplete()
            })
            return req
          }}
        }
      }
      return tx
    }
  }
  globalThis.indexedDB = {open() {
    const req = {result:db}
    queueMicrotask(() => {
      if (fresh) req.onupgradeneeded()
      fresh = false
      req.onsuccess()
    })
    return req
  }}
  return () => row
}

const first = {state:null, syncedAt:0, pending:null, draft:null}
const data = {
  state:{balance:100, bank:5000, spent:50, version:2,
    receipts:[{id:'r1',merchant:'cafe',amount:50,at:1000}],
    loads:[{id:'l1',amount:150,at:999}]},
  syncedAt:1001, pending:{id:'r2',merchant:'auto-01',amount:30}, draft:null
}

test('encrypted round trip preserves wallet and pending payment', async () => {
  const row = storage()
  const journal = await openJournal()
  assert.deepEqual(await journal.read(), first)
  const before = row().iv
  await journal.save(data)
  assert.equal(row().key.extractable, false)
  assert.notDeepEqual(before, row().iv)
  assert.equal(JSON.stringify(row()).includes('auto-01'), false)
  const resumed = await openJournal()
  assert.equal(resumed.wallet, journal.wallet)
  const copy = await resumed.read()
  copy.state.receipts.length = 0
  assert.deepEqual(await resumed.read(), data)
  await assert.rejects(resumed.save({...data,state:{...data.state,version:1}}))
  await assert.rejects(resumed.save({...data,draft:{merchant:'cafe',amount:0.5}}))
})

test('concurrent saves have one winner and stale handles fail', async () => {
  storage()
  const a = await openJournal(), b = await openJournal()
  const results = await Promise.allSettled([a.save(data),a.save(data)])
  assert.equal(results.filter(r => r.status === 'fulfilled').length, 1)
  await assert.rejects(b.save(data))
  await assert.rejects(b.read())
})

test('tampered bytes block both reopen and overwrite', async () => {
  const row = storage()
  const a = await openJournal()
  await a.save(data)
  new Uint8Array(row().ciphertext)[0] ^= 1
  await assert.rejects(openJournal())
  await assert.rejects(a.save(data))
})
