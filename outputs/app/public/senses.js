// Only accept this demo's two merchant IDs. Never follow embedded links.
export function parseQR(text) {
  if (typeof text !== 'string' || text.length > 64) return null
  const match = /^buddy-demo:\/\/merchant\/(auto-01|cafe)(?:\?paise=([1-9]\d{0,11}))?$/.exec(text)
  if (!match) return null
  return {merchant: match[1], amount: match[2] ? Number(match[2]) : null}
}

function decoder() {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', {willReadFrequently:true})
  return source => {
    const w = source.videoWidth || source.width
    const h = source.videoHeight || source.height
    if (!w || !h) return
    const ratio = Math.min(1, 960 / Math.max(w,h))
    const width = Math.round(w * ratio), height = Math.round(h * ratio)
    if (!width || !height) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    ctx.drawImage(source,0,0,width,height)
    const pixels = ctx.getImageData(0,0,width,height)
    return globalThis.jsQR(pixels.data,width,height,{inversionAttempts:'dontInvert'})?.data
  }
}

export async function readFile(file) {
  let bitmap
  try {
    bitmap = await createImageBitmap(file)
    return parseQR(decoder()(bitmap))
  } catch { return null }
  finally { bitmap?.close() }
}

export function scan(video,onResult,onError) {
  let stopped = false, stream, timer
  const timeout = setTimeout(() => fail('Scan timed out. Move closer and try again.'),5000)
  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(timeout)
    clearTimeout(timer)
    stream?.getTracks().forEach(t => t.stop())
    if (stream && video.srcObject === stream) video.srcObject = null
  }
  function fail(msg) {
    if (stopped) return
    stop()
    onError(msg)
  }
  async function start() {
    try {
      const decode = decoder()
      stream = await navigator.mediaDevices.getUserMedia({
        video:{facingMode:{ideal:'environment'},width:{ideal:960},frameRate:{ideal:10}},audio:false
      })
      if (stopped) return stream.getTracks().forEach(t => t.stop())
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      await video.play()
      function frame() {
        if (stopped) return
        let text
        try { if (video.readyState >= 2) text = decode(video) }
        catch { return fail('QR reader unavailable. Try a demo code.') }
        if (text !== undefined) {
          stop()
          return onResult(parseQR(text))
        }
        timer = setTimeout(frame,200)
      }
      frame()
    } catch { fail('Camera unavailable. Allow camera access or choose a QR image.') }
  }
  void start()
  return stop
}

// Only start recognition when the browser can enforce local processing.
// Never install language packs or fall back to a network recognizer.
export function listen(lang,onResult,onError) {
  let done = false, engine
  const timeout = setTimeout(() => fail('No speech detected. Enter the fare manually.'),10000)
  function stop() {
    if (done) return
    done = true
    clearTimeout(timeout)
    try { engine?.abort() } catch {}
  }
  function fail(message) {
    if (done) return
    stop()
    onError(message)
  }
  const unavailable = 'On-device speech unavailable for this language. Enter the fare manually.'
  queueMicrotask(async () => {
    if (done) return
    try {
      const Speech = globalThis.SpeechRecognition || globalThis.webkitSpeechRecognition
      if (!Speech || typeof Speech.available !== 'function') return fail(unavailable)
      engine = new Speech()
      if (!('processLocally' in engine)) return fail(unavailable)
      engine.lang = lang
      engine.processLocally = true
      if (engine.processLocally !== true) return fail(unavailable)
      const status = await Speech.available({langs:[lang],processLocally:true})
      if (done) return
      if (status !== 'available') return fail(unavailable)
      engine.continuous = false
      engine.interimResults = false
      engine.onerror = () => fail('Could not hear the fare. Check microphone access or type it.')
      engine.onend = () => fail('No fare heard. Try again or type it.')
      engine.onresult = event => {
        if (done) return
        const text = event.results[0]?.[0]?.transcript?.trim()
        if (!text) return fail('No fare heard. Try again or type it.')
        stop()
        onResult(text)
      }
      engine.start()
    } catch { fail(unavailable) }
  })
  return stop
}

export function speak(text,lang,onEnd) {
  const synth = globalThis.speechSynthesis
  let done = false, utterance, wait
  const timeout = setTimeout(() => finish(false),20000)
  function stop() {
    if (done) return
    done = true
    clearTimeout(wait)
    clearTimeout(timeout)
    synth?.removeEventListener?.('voiceschanged',start)
    if (utterance) synth.cancel()
  }
  function finish(ok) {
    if (done) return
    stop()
    onEnd(ok)
  }
  function start() {
    if (done || utterance) return
    try {
      const desired = lang.toLowerCase().replace('_','-')
      const local = synth.getVoices().filter(v => v.localService === true)
      const voice = local.find(v => v.lang.toLowerCase().replace('_','-') === desired)
        || local.find(v => v.lang.toLowerCase().split(/[-_]/)[0] === desired.split('-')[0])
      if (!voice) {
        if (!wait) {
          synth.addEventListener?.('voiceschanged',start)
          wait = setTimeout(() => finish(false),800)
        }
        return
      }
      clearTimeout(wait)
      utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = voice.lang
      utterance.voice = voice
      utterance.onend = () => finish(true)
      utterance.onerror = () => finish(false)
      synth.speak(utterance)
    } catch { finish(false) }
  }
  queueMicrotask(start)
  return stop
}

const values = new Map()
function register(words,start,step=1) {
  words.split(' ').forEach((aliases,i) => {
    for (const alias of aliases.split('/')) values.set(alias,start+i*step)
  })
}
register('zero/shunya/शून्य one/ek/एक two/do/दो three/teen/तीन four/char/chaar/चार five/panch/paanch/पाँच/पांच six/chhe/che/छह/छः seven/saat/सात eight/aath/आठ nine/nau/नौ ten/das/दस eleven/gyarah/ग्यारह twelve/barah/बारह thirteen/terah/तेरह fourteen/chaudah/चौदह fifteen/pandrah/पंद्रह sixteen/solah/सोलह seventeen/satrah/सत्रह eighteen/atharah/अठारह nineteen/unnis/उन्नीस',0)
register('twenty/bees/bis/बीस thirty/tees/tis/तीस forty/chalis/chaalis/चालीस fifty/pachas/pachaas/पचास sixty/saath/saathh/साठ seventy/sattar/सत्तर eighty/assi/अस्सी ninety/nabbe/नब्बे',20,10)
register('pachis/pachchis/pachees/पच्चीस paintis/पैंतीस paintalis/पैंतालीस pachpan/पचपन painsath/पैंसठ pachattar/पचहत्तर pachasi/पचासी',25,10)
register('dedh/डेढ़/डेढ dhai/ढाई',1.5)
function spokenNumber(words) {
  if (!words.length) return null
  const number = w => /^\d{1,9}$/.test(w) ? Number(w) : values.get(w)
  if (words.length === 1) return number(words[0]) ?? null
  for (const [scale,units] of [[1000,['thousand','hazar','hazaar','हजार','हज़ार']],[100,['hundred','sau','so','सौ']]]) {
    const i = words.findIndex(w => units.includes(w))
    if (i < 0) continue
    const left = i ? spokenNumber(words.slice(0,i)) : 1
    const tail = words.slice(i+1)
    if (tail[0] === 'and' && tail.length > 1) tail.shift()
    const right = tail.length ? spokenNumber(tail) : 0
    return left > 0 && left < 100 && right !== null && right < scale ? left*scale + right : null
  }
  const a = number(words[0]), b = number(words[1])
  if (words.length === 2 && a >= 20 && a <= 90 && a%10 === 0 && b >= 1 && b <= 9) return a+b
  if (words.length === 2 && a >= 1 && a <= 9 && b >= 10 && b <= 99) return a*100+b
  if (words.length === 3 && words.every(w => Number.isInteger(number(w)) && number(w)<10))
    return Number(words.map(number).join(''))
  return null
}

// Parse only an unambiguous proposal. Caller must still read back and confirm it.
export function parseFare(text) {
  if (typeof text !== 'string' || text.length > 200) return null
  const cleaned = text.toLowerCase().replace(/[०-९]/g,c => c.charCodeAt(0)-2406)
    .replace(/(\d),(?=\d{3}(?:\D|$))/g,'$1').replace(/[₹,!?।]/g,' ')
    .replace(/([a-z])-([a-z])/g,'$1 $2').replace(/\.$/,'').trim()
  const last = cleaned.split(/(?:^|\s)(?:no|sorry|actually|correction|i mean|instead|nahi|nahin|नहीं|नही|सॉरी)(?=\s|$)/).pop().trim()
  const words = last.replace(/^(?:make it|pay|send|fare is|the fare is|amount is|it's|it is)\s+/,'')
    .replace(/^(?:rs\.?|inr|rupees?)\s*/,'').replace(/\s*(?:rupees?|rs\.?|inr|rupaye|rupee|rupay|rupaiye|रुपये|रुपए|रुपया|रूपए|रूपये|है|please|only|करो|karo|hai)(?:\s+(?:only|please|है|hai|करो|karo))?$/,'').trim()
  const digits = /^(\d{1,9})(?:\.(\d{1,2}))?$/.exec(words)
  const paise = digits ? Number(digits[1])*100 + Number((digits[2] || '').padEnd(2,'0')) : spokenNumber(words.split(/\s+/))*100
  return Number.isSafeInteger(paise) && paise > 0 ? paise : null
}
