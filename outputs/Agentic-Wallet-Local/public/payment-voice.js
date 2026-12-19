// Local proposal language only. Never infer a recipient from speech. "pay" requests
// a scan or a review. No command can satisfy a click or passkey challenge.
import {parseFare} from './senses.js'

const normalize=text=>typeof text==='string'&&text.length<=200&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(text)
  ? text.normalize('NFC').trim().toLowerCase().replace(/’/g,"'").replace(/[.!?।]$/u,'').trim().replace(/\s+/g,' ')
  : ''

export function dialect(text,fallback='en'){
  const s=normalize(text)
  if(/[\u0900-\u0963\u0970-\u097f]/.test(s))return 'hi'
  if(/\b(?:mujhe|isko|isey|ise|inko|inhe|ko|paise bhej|paisa bhej|bhej\w*|karo|kariye|karna|karni|kar|dijiye|de|dedo|rupay\w*|rupai\w*|sau|sawa|dedh|dhai|paune|ek|teen|cha?r|chaar|paanch|panch|pacha?s|pachaas|saat|aath|bees|pachis|saath|assi|nabbe|kiraya|dobara|bolo|phir|nahi|mat)\b/i.test(s))return 'mix'
  if(s.split(' ').some(word=>compoundNumbers.has(word)))return 'mix'
  if(/[a-z]/.test(s)&&!/^(?:rs\.?|inr)?\s*[₹\d०-९.]+$/.test(s))return 'en'
  return ['hi','mix'].includes(fallback)?fallback:'en'
}
const cancel=/^(?:cancel(?: (?:it|payment|this payment|the payment|karo|kar do))?|stop|never mind|nevermind|abort|don'?t (?:send|pay)|do not (?:send|pay)|ruk jao|rehne do|mat (?:karo|bhejo|bhejna)|(?:pay|payment) mat karo|रद्द(?: करो| कर दो)?|कैंसिल(?: करो| कर दो)?|रुक जाओ|रहने दो|मत (?:करो|भेजो|भेजना)|पेमेंट मत करो)$/
const repeat=/^(?:repeat(?: (?:that|it|again|the amount|the details))?|say (?:it |that )?again|once more|again|(?:dobara|dubara|phir se|fir se|ek baar aur)(?: bolo| batao)?|(?:दोबारा|दुबारा|फिर से|एक बार और)(?: बोलो| बताओ)?|रिपीट करो)$/
const forbidden=/(?:^|[ ,])(?:don'?t|not|no|never|cancel|stop|sorry|actually|i mean|instead|correction|nahi|nahin|mat|नहीं|नही|मत|रद्द|सॉरी)(?:[ ,]|$)/
const recipient='(?:him|her|them|(?:the|this) (?:shop|shopkeeper|vendor|merchant|driver|store|payee|seller|person|auto driver))'
const targetFirst=new RegExp('^'+recipient+'(?: |$)')
const targetLast=new RegExp('(?:^| )to '+recipient+'$')
const localTarget=/^(?:(?:isko|isey|ise|inhe|inhen|inko|इसे|इन्हें|इनको|इसको)|(?:(?:is|इस) )?(?:driver|vendor|merchant|dukaandaar|dukandar|shop|auto wale|ड्राइवर|दुकानदार|ऑटो वाले|मर्चेंट) (?:ko|को)|(?:is|इस) (?:qr|qr code|क्यूआर|क्यूआर कोड) (?:pe|par|पर|पे))(?: |$)/
const request=/^(?:(?:i want to |i need to |let me )?(?:pay|send(?: money)?|transfer(?: money)?)|(?:make|do|finish|complete|process) (?:(?:a|the|this|my) )?(?:payment|transaction))(?: |$)/
const localVerb=/(?:^| )(?:(?:pay|payment|transfer|send|bhugtan|bhugtaan|भुगतान|पे|पेमेंट|ट्रांसफर|सेंड|पेमेन्ट)(?: (?:complete|poora|pura|पूरा|कम्प्लीट|कंप्लीट))? (?:kar|कर|karo|करो|karein|kariye|करें|कीजिए|kar do|kardo|kar dena|kar dijiye|कर दो|करदो|कर दीजिए|कर देना|karna hai|karni hai|करना है|करनी है)|bhejo|bhejein|bhejna hai|bhejne hain?|भेजो|भेजें|भेजना है|भेजने हैं|भेजने है|bhejdo|dedo|(?:bhej|de) (?:do|dijiye|dena)|(?:भेज|दे) (?:दो|दें|दीजिए|देना))$/
const localComplete=/^(?:(?:(?:ye|yeh|ये|यह) )?(?:transaction|लेनदेन|लेन-देन|ट्रांजैक्शन|ट्रांजेक्शन) (?:complete|poora|pura|पूरा|कंप्लीट|कम्प्लीट) (?:karo|kar do|करो|कर दो|करें)|(?:scan and pay|pay (?:for this|by qr|via qr|the bill|this bill|the fare)))$/
const unknown=()=>({action:'unknown'})
const pay=amount=>({action:'pay',amount})
// Hindi has distinct compound words for 21–99. Keep the general fare parser's
// original rupee/paise, precision and range checks by normalising whole words.
const compoundNumbers=new Map()
const decades=[
 'इक्कीस/ikkis/ikkees बाईस/baais/bais तेईस/teis/teees चौबीस/chaubis/chaubees पच्चीस/pachis/pachchis/pachees छब्बीस/chhabbis/chhabbees सत्ताईस/sattais अट्ठाईस/atthais उनतीस/untis/untees',
 'इकतीस/iktis/iktees बत्तीस/battis/battees तैंतीस/taintis/taintees चौंतीस/chauntis/chauntees पैंतीस/paintis/paintees छत्तीस/chhattis/chhattees सैंतीस/saintis/saintees अड़तीस/अड़तीस/adtis/adtees उनतालीस/untalis/untaalis',
 'इकतालीस/iktalis/iktaalis बयालीस/bayalis/bayaalis तैंतालीस/taintalis/taintaalis चवालीस/chavalis/chawalis पैंतालीस/paintalis/paintaalis छियालीस/chhiyalis सैंतालीस/saintalis अड़तालीस/adtalis उनचास/unchas/unchaas',
 'इक्यावन/ikyavan/ikyawan बावन/bavan/bawan तिरपन/tirpan चौवन/chauvan/chauwan पचपन/pachpan छप्पन/chhappan/chappan सत्तावन/sattavan/sattawan अट्ठावन/atthavan/atthawan उनसठ/unsath',
 'इकसठ/iksath बासठ/basath/baasath तिरसठ/tirsath चौंसठ/chaunsath पैंसठ/painsath छियासठ/chhiyasath सड़सठ/sadsath अड़सठ/adsath उनहत्तर/unhattar',
 'इकहत्तर/ikhattar बहत्तर/bahattar तिहत्तर/tihattar चौहत्तर/chauhattar पचहत्तर/pachhattar/pachattar छिहत्तर/chhihattar सतहत्तर/satahattar अठहत्तर/athhattar उनासी/unasi/unaasi',
 'इक्यासी/ikyasi/ikyaasi बयासी/bayasi/bayaasi तिरासी/tirasi/tiraasi चौरासी/chaurasi/chauraasi पचासी/pachasi/pachaasi छियासी/chhiyasi सत्तासी/sattasi अट्ठासी/atthasi नवासी/navasi/nawasi',
 'इक्यानवे/ikyanve/ikyanwe बानवे/baanve/banve/baanwe तिरानवे/tiranve/tiranwe चौरानवे/chauranve पचानवे/pachanve छियानवे/chhiyanve सत्तानवे/sattanve अट्ठानवे/atthanve निन्यानवे/ninyanve/ninyanwe'
]
decades.forEach((row,i)=>row.split(' ').forEach((names,j)=>{
 for(const word of names.split('/'))compoundNumbers.set(word.normalize('NFC'),String(21+i*10+j))
}))
function fare(s){
  // Indian English frequently omits "hundred" in three-digit fares.
  const extended=s.replace(/^(one|two|three|four|five|six|seven|eight|nine) ((?:twenty|thirty|forty|fifty|sixty|seventy|eighty|ninety)[ -](?:one|two|three|four|five|six|seven|eight|nine))( rupees?)?$/,'$1 hundred $2$3')
  const parsed=parseFare(extended)
  if(parsed!==null)return parsed
  const numeric=extended.split(' ').map(word=>compoundNumbers.get(word)??word).join(' ')
  return numeric===extended?null:parseFare(numeric)
}
function proposal(s){
  if(!s)return pay(null)
  // "do" on its own can be a verb or the number two.
  if(/^(do|दो)$/.test(s))return unknown()
  const n=fare(s)
  return n===null?unknown():pay(n)
}
export function paymentIntent(text){
  const clean=normalize(text)
  if(!clean)return unknown()
  const words=clean.replace(/^(?:(?:can|could|would) you )?(?:please[, ]+|कृपया |प्लीज )?/,'').replace(/,? (?:please|प्लीज)$/,'')
  if(cancel.test(words))return {action:'cancel'}
  if(repeat.test(words))return {action:'repeat'}
  // Bare replies may use the amount parser's explicit self-correction syntax.
  const amount=fare(words)
  if(amount!==null)return {action:'amount',amount}
  if(forbidden.test(words))return unknown()
  const command=words.replace(/ now$/,'')
  if(localComplete.test(command))return pay(null)
  const verb=localVerb.exec(command)
  if(verb){
    let part=command.slice(0,verb.index)
    if(/^(?:mujhe|मुझे)(?: |$)/.test(part)){
      if(!/(?:hai|hain|है|हैं)$/.test(command))return unknown()
      part=part.replace(/^(?:mujhe|मुझे)(?: |$)/,'')
    }
    part=part.replace(localTarget,'').replace(/ (?:ka|का)$/,'')
    if(/^(?:paise|paisa|पैसे|पैसा)$/.test(part))return pay(null)
    return proposal(part)
  }
  // Some transcripts put the verb first or place a relative payee before it.
  const withoutTarget=command.replace(localTarget,'')
  const first=/^(?:bhej do|bhejo|भेज दो|भेजो|pay kar do|pay karo|भुगतान करो|पे कर दो) (.+)$/.exec(withoutTarget)
  if(first)return proposal(first[1])
  const start=request.exec(withoutTarget)
  if(!start)return unknown()
  let part=withoutTarget.slice(start[0].length)
  if(withoutTarget!==command)return proposal(part)
  if(targetFirst.test(part))part=part.replace(targetFirst,'')
  else part=part.replace(targetLast,'')
  if(/^(?:the|this) (?:bill|fare|payment|transaction)$/.test(part))return pay(null)
  part=part.replace(/^(?:(?:the|this) (?:bill|fare) )?of /,'')
  return proposal(part)
}

const prompts={
 en:{scan:'Show one payment QR.',amount:'How much?',again:'Say one amount, in rupees.',click:'Tap Send to confirm.',cancel:'Cancelled. Nothing sent.',pending:'Payment pending. Don’t pay again.',conflict:'Amounts differ. Nothing sent.'},
 mix:{scan:'Payment QR dikhaiye.',amount:'Kitna bhejna hai?',again:'Ek amount boliye.',click:'Confirm karne ke liye Send dabaiye.',cancel:'Cancel kiya. Paise nahi bheje.',pending:'Payment pending hai. Dobara mat bhejiye.',conflict:'Amount alag hai. Paise nahi bheje.'},
 hi:{scan:'भुगतान का क्यूआर दिखाइए।',amount:'कितने रुपये भेजने हैं?',again:'एक रकम बताइए।',click:'पुष्टि के लिए Send दबाएँ।',cancel:'रद्द किया। पैसे नहीं भेजे।',pending:'भुगतान की पुष्टि बाकी है। दोबारा न भेजें।',conflict:'रकम अलग है। पैसे नहीं भेजे।'}
}
export function paymentWords(style,stage,name='',paise=0){
 const lang=Object.hasOwn(prompts,style)?style:'en'
 const p=prompts[lang]
 if(stage!=='review'&&stage!=='paid')return Object.hasOwn(p,stage)?p[stage]:''
 if(!name||!Number.isSafeInteger(paise)||paise<=0)return ''
 const r=Math.floor(paise/100),c=paise%100
 const hi=lang==='hi',mix=lang==='mix'
 const major=hi?(r===1?'रुपया':'रुपये'):mix?(r===1?'rupaya':'rupaye'):(r===1?'rupee':'rupees')
 const minor=hi?(c===1?'पैसा':'पैसे'):(c===1?'paisa':'paise')
 const sum=[r&&r+' '+major,c&&c+' '+minor].filter(Boolean).join(hi?' और ':mix?' aur ':' and ')
 const payee=name+', '+sum
 if(stage==='paid')return hi?'डेमो भुगतान पूरा। '+payee+'।':mix?'Demo payment ho gaya. '+payee+'.':'Demo payment complete. '+payee+'.'
 return payee+(hi?'। Send दबाएँ।':mix?'. Send dabaiye.':'. Tap Send.')
}
