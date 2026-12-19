import {dimensions} from './image-bounds.js'
import {invoiceKey} from './invoice-code.js'
import {route,parseQR} from './router.js'
export {parseQR}
// Only used to explain a refusal. No decoded URL or text reaches a handler.
function blockedKind(text){
  if(typeof text!=='string'||text.length>8192)return 'unsupported'
  const s=text.trim()
  if(/^(?:(?:wifi|otpauth(?:-migration)?|mailto|tel|sms|smsto|mecard):|begin:(?:vcard|vevent|vcalendar)\b)/i.test(s))return 'settings'
  if(/^(?:https?|intent|data|javascript|phonepe|gpay|tez|bhim|market):/i.test(s))return 'link'
  return 'unsupported'
}

export function inspectCode(text){
  if(text===undefined)return {kind:'no_code'}
  if(text==='')return {kind:'multiple'}
  const invoice=invoiceKey(text)
  if(invoice)return {invoice}
  const r=route({active:true,codes:[text],intent:'pay',online:true})
  if(r.preview?.kind==='invalid_upi'&&text.length<=8192){
    let s=text.trim()
    if(/^upi%3a/i.test(s))try{s=decodeURIComponent(s)}catch{return r.preview}
    if(/^upi:\/\/(?:mandate|autopay|collect|circle|delegate|request)(?:[/?#]|$)/i.test(s))return {kind:'other_upi'}
  }
  return r.payment??r.preview??{kind:blockedKind(text)}
}

export function decoder() {
  const canvas = document.createElement('canvas')
  const ctx = canvas.getContext('2d', {willReadFrequently:true})
  function read(source,size){
    const w = source.videoWidth || source.width
    const h = source.videoHeight || source.height
    if (!w || !h) return
    const ratio = Math.min(1, size / Math.max(w,h))
    const width = Math.round(w * ratio), height = Math.round(h * ratio)
    if (!width || !height) return
    if (canvas.width !== width || canvas.height !== height) {
      canvas.width = width
      canvas.height = height
    }
    // Transparent PNGs are normally viewed on white paper. Never retain old pixels.
    ctx.fillStyle='#fff'
    ctx.fillRect(0,0,width,height)
    ctx.drawImage(source,0,0,width,height)
    const pixels = ctx.getImageData(0,0,width,height)
    // Read both screen polarities, including on the second pass after masking
    // the first code. An inverted neighbour must also stop checkout.
    const decode=()=>globalThis.jsQR(pixels.data,width,height,{inversionAttempts:'attemptBoth'})
    const qr=decode()
    if(!qr)return
    const corners=Object.entries(qr.location).filter(([k])=>k.endsWith('Corner')).map(([,v])=>v)
    const xs=corners.map(p=>p.x),ys=corners.map(p=>p.y)
    const left=Math.max(0,Math.floor(Math.min(...xs))),right=Math.min(width,Math.ceil(Math.max(...xs)))
    const bottom=Math.min(height,Math.ceil(Math.max(...ys)))
    for(let y=Math.max(0,Math.floor(Math.min(...ys)));y<bottom;y++)
      pixels.data.fill(255,4*(width*y+left),4*(width*y+right))
    return decode() ? '' : qr.data
  }
  return (source,still=false)=>{
    const quick=read(source,960)
    const dimension=Math.max(source.videoWidth||source.width,source.videoHeight||source.height)
    // High-res review catches a small competing code next to an apparently
    // clear one. Avoid a second pass on every empty camera frame.
    if(dimension<=960||quick===''||(!still&&quick===undefined))return quick
    const detail=read(source,1600)
    if(quick===undefined)return detail
    if(detail===undefined){
      // No high-resolution corroboration for a spendable demo destination.
      return parseQR(quick)||invoiceKey(quick)?undefined:quick
    }
    return detail===quick?quick:''
  }
}

export async function readFile(file) {
  let bitmap
  try {
    const oversized={kind:'oversized'}
    if(!file||!Number.isSafeInteger(file.size)||file.size<=0||file.size>8*1024*1024)return oversized
    const size=await dimensions(file)
    if(!size||!size[0]||!size[1])return {kind:'image_format'}
    const [w,h]=size,side=Math.max(w,h)
    const large=(width,height)=>width>8192||height>8192||width*height>16000000
    if(large(w,h))return oversized
    const options=side>1600?{
      resizeWidth:Math.max(1,Math.round(1600*w/side)),
      resizeHeight:Math.max(1,Math.round(1600*h/side)),
      resizeQuality:'medium'
    }:{}
    bitmap = await createImageBitmap(file,options)
    if(large(bitmap.width,bitmap.height))return oversized
    return inspectCode(decoder()(bitmap,true))
  } catch { return null }
  finally { bitmap?.close() }
}

export const scanWindowMs=30000, cameraStartupMs=15000
export function scan(video,onResult,onError,onReady=()=>{}) {
  let stopped = false, stream, timer, decode
  let timeout = setTimeout(() => fail('Camera did not start. Check access and retry.'),cameraStartupMs)
  function stop() {
    if (stopped) return
    stopped = true
    clearTimeout(timeout)
    clearTimeout(timer)
    decode=null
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
      decode = decoder()
      stream = await navigator.mediaDevices.getUserMedia({
        video:{facingMode:{ideal:'environment'},width:{ideal:720,max:960},height:{ideal:540,max:960},frameRate:{ideal:5,max:10}},audio:false
      })
      if (stopped) return stream.getTracks().forEach(t => t.stop())
      video.muted = true
      video.playsInline = true
      video.srcObject = stream
      await video.play()
      if(stopped)return
      clearTimeout(timeout)
      const expires=performance.now()+scanWindowMs
      const expired=()=>fail('Scan timed out. Keep one QR and its border in view.')
      timeout=setTimeout(expired,scanWindowMs)
      onReady(expires)
      function frame() {
        if (stopped) return
        if(performance.now()>=expires)return expired()
        let text
        try { if (video.readyState >= 2) text = decode(video) }
        catch { return fail('QR reader unavailable. Try a demo code.') }
        if(performance.now()>=expires)return expired()
        if (text !== undefined) {
          stop()
          return onResult(inspectCode(text))
        }
        // One decode in flight. Reduce work when the person is still aiming.
        const remaining=expires-performance.now()
        timer=setTimeout(frame,remaining>25000?200:remaining>15000?350:500)
      }
      frame()
    } catch { fail('Camera unavailable. Allow camera access or choose a QR image.') }
  }
  void start()
  return stop
}

// Only a separate, explicit setup action may request a browser language pack.
// Never call start during setup or fall back to remote speech recognition.
export async function voicePack(lang,{install=false}={}){
 if(!['en-IN','hi-IN'].includes(lang))return 'unavailable'
 try{
  const Speech=globalThis.SpeechRecognition||globalThis.webkitSpeechRecognition
  if(!Speech?.available||!('processLocally' in new Speech()))return 'unavailable'
  const options={langs:[lang],processLocally:true}
  const status=await Speech.available(options)
  if(status!=='downloadable'||install!==true)return status
  if(!Speech.install||!await Speech.install(options))return 'unavailable'
  return await Speech.available(options)
 }catch{return 'unavailable'}
}

export function listen(lang,onResult,onError,onSpeech=()=>{},duration=10000,interpret=parseFare,onSpeechEnd=()=>{},onReady=()=>{}) {
  let done = false, engine
  const timeout = setTimeout(() => fail('No speech detected. Enter the fare manually.'),Math.min(duration,10000))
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
      if(status==='downloadable'||status==='downloading')return fail('Local speech needs a download. Use Demo lab to install the speech pack or type here.')
      if (status !== 'available') return fail(unavailable)
      engine.onstart = ()=>{if(!done)onReady()}
      engine.onspeechstart = ()=>{if(!done)onSpeech()}
      engine.onspeechend = ()=>{if(!done)onSpeechEnd()}
      engine.continuous = false
      engine.interimResults = false
      engine.maxAlternatives = 3
      engine.onerror = () => fail('Could not hear the fare. Check microphone access or type it.')
      engine.onend = () => fail('No fare heard. Try again or type it.')
      engine.onresult = event => {
        if (done) return
        const alternatives = event.results?.[0]
        if (!alternatives || alternatives.isFinal === false || event.results.length !== 1)
          return fail('Please repeat one amount or type it.')
        const texts = Array.from(alternatives, item => item.transcript?.trim())
        let text = texts[0]
        if (!text) return fail('No fare heard. Try again or type it.')
        if (/^(?:cancel(?: karo)?|stop|never mind|ruk jao|rehne do|रद्द(?: करो)?|रुक जाओ|मत करो)[.!।]*$/i.test(text)) text='cancel'
        else if (texts.length>1) {
          const amounts=texts.map(t=>interpret(t))
          if (amounts.some(n=>n!==amounts[0])) return fail('Ambiguous fare. Please repeat or type the amount.')
        }
        stop()
        onResult(text)
      }
      engine.start()
    } catch { fail(unavailable) }
  })
  return stop
}

export function speak(text,lang,onEnd,onStart=()=>{}) {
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
          wait = setTimeout(() => finish(false),2600)
        }
        return
      }
      clearTimeout(wait)
      utterance = new SpeechSynthesisUtterance(text)
      utterance.lang = voice.lang
      utterance.voice = voice
      utterance.onstart = ()=>{if(!done)onStart()}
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

// Reject alternatives, commands and stray digits instead of mining a number
// from a sentence. Whole and fractional parts remain integer paise.
function whole(phrase) {
  if (/^\d{1,9}$/.test(phrase)) return Number(phrase)
  if (/^(?:sawa|sava|सवा) (?:sau|so|सौ)$/.test(phrase)) return 125
  if (/^(?:paune|पौने) (?:do|दो) (?:sau|so|सौ)$/.test(phrase)) return 175
  if (/^(?:sau|सौ|hundred)$/.test(phrase)) return 100
  if (/\d/.test(phrase) && !/(?:hundred|sau|सौ|thousand|हजार)/.test(phrase)) return null
  if ((phrase.match(/(?:^| )(?:hundred|sau|so|सौ)(?= |$)/g)||[]).length>1) return null
  const n=spokenNumber(phrase.split(' '))
  return Number.isSafeInteger(n) ? n : null
}
function singleFare(phrase) {
  const amount=phrase.replace(/^(?:the fare is|fare is|amount is|it's|it is|kiraya|mera kiraya|किराया|मेरा किराया) /,'')
    .replace(/(?: (?:please|only|hai|है))$/,'')
    .replace(/^(?:₹ *|rs\.? *(?=\d)|rs\.? |inr |rupees? )/,'')
    .replace(/ *(?:rupees?|rs\.?|inr|rupaye|rupay|rupaiye|रुपये|रुपए|रुपया|रूपए|रूपये)$/,'')
  const decimal=/^(\d{1,9})\.(\d{1,2})$/.exec(amount)
  if(decimal) return Number(decimal[1])*100+Number(decimal[2].padEnd(2,'0'))
  const fraction=/^(.+?) (?:point|दशमलव|dashamlav) (.+)$/.exec(amount)
  if(fraction){
    const r=whole(fraction[1])
    const d=fraction[2].split(' ').map(w=>/^\d{1,2}$/.test(w)?w:values.get(w))
    if(r===null||!d.every(x=>x!=null&&/^\d{1,2}$/.test(String(x)))||d.join('').length>2) return null
    return r*100+Number(d.join('').padEnd(2,'0'))
  }
  const coins=/^(?:(.+?) (?:rupees?|rupaye|rupay|rupaiye|रुपये|रुपए|रुपया) (?:(?:and|aur|और) )?)?(.+) (?:paise|paisa|पैसे|पैसा)$/.exec(amount)
  if(coins){
    const r=coins[1]?whole(coins[1]):0, p=whole(coins[2])
    return r!==null&&p!==null&&p<100?r*100+p:null
  }
  const n=whole(amount)
  return n===null?null:n*100
}
export function parseFare(text) {
  if(typeof text!=='string'||text.length>200) return null
  const cleaned=text.toLowerCase().replace(/[०-९]/g,c=>c.charCodeAt(0)-2406)
    .replace(/([a-z])-([a-z])/g,'$1 $2').replace(/’/g,"'")
    .trim().replace(/[.!।]$/,'').replace(/\s+/g,' ')
  const parts=cleaned.split(/(?:, *| )(?:no|sorry|actually|correction|i mean|instead|nahi|nahin|नहीं|नही|सॉरी)(?:, *| )/)
  if(parts.length>2) return null
  if(parts.length===2) parts[1]=parts[1].replace(/^make it /,'')
  const amounts=parts.map(singleFare)
  return amounts.every(n=>Number.isSafeInteger(n)&&n>0)?amounts.at(-1):null
}
