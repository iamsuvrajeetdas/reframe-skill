// This protects records at rest. Same-origin scripts can still use the key,
// so never persist PINs, OTPs, credentials or raw camera/speech input here.
const encoder = new TextEncoder()
const decoder = new TextDecoder('utf-8', {fatal: true})
const natural = x => Number.isSafeInteger(x) && x >= 0
const nonempty = x => typeof x === 'string' && x.trim().length > 0
const payment = x => nonempty(x?.merchant) && natural(x.amount) && x.amount > 0
const entry = x => nonempty(x?.id) && natural(x.amount) && x.amount > 0 &&
  (natural(x.at) || (nonempty(x.at) && Number.isFinite(Date.parse(x.at))))
function validate(value) {
  const {state, syncedAt, pending, draft} = value
  if (!natural(syncedAt) ||
      (pending !== null && !(payment(pending) && nonempty(pending.id))) ||
      (draft !== null && !payment(draft)) ||
      (state !== null && !(
        natural(state.balance) && natural(state.bank) && natural(state.spent) &&
        natural(state.version) && Array.isArray(state.receipts) &&
        state.receipts.every(x => entry(x) && payment(x)) &&
        Array.isArray(state.loads) && state.loads.every(entry)))) {
    throw new Error('Invalid wallet journal. Stop and reconcile before continuing.')
  }
  return value
}

function params(wallet, revision, iv) {
  return {name:'AES-GCM', iv, additionalData:encoder.encode(JSON.stringify(['wallet/v1', wallet, revision]))}
}
async function seal(key, wallet, revision, value) {
  const iv = crypto.getRandomValues(new Uint8Array(12))
  const ciphertext = await crypto.subtle.encrypt(params(wallet, revision, iv), key,
    encoder.encode(JSON.stringify(value)))
  return {wallet, revision, iv, ciphertext, key}
}

async function connect() {
  // Create the first encrypted record inside the upgrade transaction. An
  // existing store with a missing record must never silently create a wallet.
  const key = await crypto.subtle.generateKey({name:'AES-GCM', length:256}, false, ['encrypt','decrypt'])
  const initial = await seal(key, crypto.randomUUID(), 0,
    {state:null, syncedAt:0, pending:null, draft:null})
  return new Promise((resolve, reject) => {
    const req = indexedDB.open('b-wallet-journal', 1)
    req.onupgradeneeded = () => req.result.createObjectStore('journal').add(initial, 'wallet')
    req.onerror = () => reject(req.error)
    req.onsuccess = () => {
      const db = req.result
      db.onversionchange = () => db.close()
      resolve(db)
    }
  })
}

// No await between the read and write. IndexedDB can auto-commit on yield.
function transact(db, previous, next) {
  return new Promise((resolve, reject) => {
    const tx = db.transaction('journal', next ? 'readwrite' : 'readonly')
    const store = tx.objectStore('journal')
    const req = store.get('wallet')
    let error
    tx.onabort = () => reject(error || tx.error || new Error('Wallet storage failed'))
    tx.oncomplete = () => resolve(req.result)
    req.onsuccess = () => {
      const record = req.result
      if (!record || (previous && (record.wallet !== previous.wallet ||
          record.revision !== previous.revision ||
          !equalBytes(record.iv, previous.iv) ||
          !equalBytes(record.ciphertext, previous.ciphertext)))) {
        error = new Error('Wallet journal changed or unavailable. Reload before continuing.')
        tx.abort()
      } else if (next) {
        store.put(next, 'wallet')
      }
    }
  })
}
function equalBytes(a, b) {
  const bytes = new Uint8Array(b)
  return a?.byteLength === bytes.length &&
    new Uint8Array(a).every((byte,i) => byte === bytes[i])
}

export async function openJournal() {
  if (!globalThis.crypto?.subtle || !globalThis.indexedDB) {
    throw new Error('Wallet requires HTTPS or localhost and browser storage.')
  }
  const db = await connect()
  try {
    let record = await transact(db)
    const {wallet, key, revision, iv, ciphertext} = record
    if (!nonempty(wallet) || !natural(revision) || !key || key.extractable) {
      throw new Error('Invalid wallet metadata')
    }
    const raw = await crypto.subtle.decrypt(params(wallet, revision, iv), key, ciphertext)
    let current = validate(JSON.parse(decoder.decode(raw)))
    return {
      wallet,
      async read() {
        await transact(db, record)
        return structuredClone(current)
      },
      async save(nextWholeObject) {
        const previous = record
        const value = validate(structuredClone(nextWholeObject))
        if (current.state && (!value.state || value.state.version < current.state.version)) {
          throw new Error('Stale wallet snapshot')
        }
        const next = await seal(key, wallet, previous.revision + 1, value)
        await transact(db, previous, next)
        record = next
        current = value
      }
    }
  } catch (error) {
    db.close()
    throw error
  }
}
