// Read-only city weather for the non-commercial demo. Obtain per-request consent
// before calling fetchWeather. This module never reads a device or wallet location.
// https://open-meteo.com/en/docs  •  https://open-meteo.com/en/terms
const cities=new Map()
const aliases=new Map()
for(const [city,lat,lon,hi,other] of [
 ['Bengaluru',12.9716,77.5946,'बेंगलुरु','bangalore|बेंगलूरु|बेंगलुरू|बैंगलोर|बंगलुरु|बंगलोर'],
 ['Delhi',28.6139,77.209,'दिल्ली','new delhi|नई दिल्ली'],
 ['Mumbai',19.076,72.8777,'मुंबई','bombay|मुम्बई'],
 ['Hyderabad',17.385,78.4867,'हैदराबाद',''],
 ['Chennai',13.0827,80.2707,'चेन्नई',''],
 ['Kolkata',22.5726,88.3639,'कोलकाता',''],
 ['Pune',18.5204,73.8567,'पुणे',''],
 ['Gurugram',28.4595,77.0266,'गुरुग्राम','gurgaon|गुड़गांव|गुड़गाँव'],
 ['Noida',28.5355,77.391,'नोएडा','']
]){
 cities.set(city,{lat,lon,hi})
 for(const name of [city.toLowerCase(),hi,...other.split('|')])if(name)aliases.set(name.normalize('NFC'),city)
}
// The city marker cannot appear in user input. Match the whole request, never
// extract a city from a payment, memory question, date or compound sentence.
const requests=[
 ['en',/^(?:please )?(?:(?:(?:what(?:'s| is)|how(?:'s| is)|tell me|show me) )?(?:the )?(?:current )?(?:weather(?: like)?|temperature) (?:now )?(?:in |for |at )?@|@(?:'s)? (?:current )?(?:weather|temperature))(?: today| now| right now)?$/],
 ['mix',/^(?:(?:abhi|aaj) )?@ (?:ka|mein|me|main) (?:abhi |aaj )?(?:kaisa mausam hai|(?:mausam|weather|temperature|taapman)(?: kaisa hai| kya hai| kitna hai| batao| bataiye| bata do)?)(?: abhi| aaj)?$/],
 ['hi',/^(?:(?:अभी|आज) )?@ (?:का|में) (?:अभी |आज )?(?:कितना तापमान है|(?:मौसम|तापमान)(?: कैसा है| क्या है| कितना है| बताओ| बताइए| बता दो)?)(?: अभी| आज)?$/]
]
export function weatherIntent(text){
 if(typeof text!=='string'||text.length>100||/[^\p{L}\p{M} '’?.।!]/u.test(text))return null
 const q=text.normalize('NFC').toLowerCase().trim().replace(/ +/g,' ').replace(/’/g,"'").replace(/[?.।!]$/,'').trim()
 for(const [name,city] of aliases){
   if(!q.includes(name))continue
   const pattern=q.replace(name,'@')
   for(const [style,match] of requests)if(match.test(pattern))return {city,style}
 }
 return null
}

// Local renderings of the WMO codes in the Open-Meteo Forecast documentation.
// No free text from an upstream response can be shown or read aloud.
const conditions=new Map()
for(const [ids,en,mix,hi] of [
 [[0],'clear','aasmaan saaf','आसमान साफ़'],
 [[1],'mainly clear','zyadatar saaf','ज़्यादातर साफ़'],
 [[2],'partly cloudy','kuch baadal','कुछ बादल'],
 [[3],'overcast','ghane baadal','घने बादल'],
 [[45,48],'fog','kohra','कोहरा'],
 [[51,53,55],'drizzle','boonda baandi','बूंदाबांदी'],
 [[56,57],'freezing drizzle','jamti boonda baandi','जमने वाली बूंदाबांदी'],
 [[61,63,65],'rain','baarish','बारिश'],
 [[66,67],'freezing rain','jamti baarish','जमने वाली बारिश'],
 [[71,73,75,77],'snow','baraf','बर्फ़बारी'],
 [[80,81,82],'rain showers','bauchhaar','बौछारें'],
 [[85,86],'snow showers','baraf ki bauchhaar','बर्फ़ की बौछारें'],
 [[95,96,99],'thunderstorm','garaj ke saath toofan','गरज के साथ तूफ़ान']
])for(const id of ids)conditions.set(id,{en,mix,hi})

const bytesLimit=4096,timeoutMs=3000,maxAgeMs=30*60000
async function read(response){
 if(!response?.ok||response.status!==200||response.redirected||
    !/^application\/json(?:\s*;|$)/i.test(response.headers.get('content-type')||'')||
    Number(response.headers.get('content-length'))>bytesLimit)throw Error('Response invalid')
 const reader=response.body.getReader()
 const bytes=new Uint8Array(bytesLimit)
 let used=0
 try{
   for(;;){
     const {done,value}=await reader.read()
     if(done)break
     if(!value?.byteLength||used+value.byteLength>bytesLimit)throw Error('Response too large')
     bytes.set(value,used)
     used+=value.byteLength
   }
 }finally{reader.releaseLock()}
 return JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes.subarray(0,used)))
}
function report(city,style,data,now){
 const {lat,lon,hi}=cities.get(city)
 const c=data?.current,units=data?.current_units
 if(!Number.isFinite(data?.latitude)||!Number.isFinite(data?.longitude)||
    Math.abs(data.latitude-lat)>0.2||Math.abs(data.longitude-lon)>0.2||
    units?.time!=='unixtime'||units.interval!=='seconds'||units.temperature_2m!=='°C'||units.weather_code!=='wmo code'||
    !Number.isSafeInteger(c?.time)||c.interval!==900||!Number.isFinite(c.temperature_2m)||
    c.temperature_2m< -60||c.temperature_2m>65||!conditions.has(c.weather_code))return null
 const time=c.time*1000
 if(!Number.isSafeInteger(now)||now<=0||!Number.isSafeInteger(time)||time<=0||time>now||now-time>maxAgeMs)return null
 const asOf=new Date(time+330*60000).toISOString().slice(11,16)
 const temp=Math.round(c.temperature_2m*10)/10
 return (style==='hi'?hi:city)+', '+temp+' °C, '+conditions.get(c.weather_code)[style]+'. '+asOf+' IST · Open-Meteo'
}
const unavailable={
 en:'Current weather unavailable. Try again when online.',
 mix:'Abhi mausam ki jaankari nahi mili. Online phir koshish karein.',
 hi:'अभी मौसम की जानकारी उपलब्ध नहीं है। ऑनलाइन फिर कोशिश करें।'
}
export async function fetchWeather(intent,{online,fetcher=globalThis.fetch,now=Date.now()}={}){
 let calls=0,style='en',timer,controller
 const fail=()=>({ok:false,answer:unavailable[style],calls,costINR:0})
 try{
   if(!intent||typeof intent!=='object'||Array.isArray(intent)||Object.keys(intent).length!==2||
      !Object.hasOwn(intent,'city')||!Object.hasOwn(intent,'style'))return fail()
   const city=intent.city,language=intent.style
   if(!cities.has(city)||!['en','hi','mix'].includes(language))return fail()
   style=language
   if(online!==true||typeof fetcher!=='function')return fail()
   const {lat,lon}=cities.get(city)
   const url='https://api.open-meteo.com/v1/forecast?latitude='+lat+'&longitude='+lon+
     '&current=temperature_2m,weather_code&timeformat=unixtime&forecast_days=1'
   controller=new AbortController()
   const deadline=new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('Timed out')),timeoutMs)})
   calls=1
   const request=Promise.resolve(fetcher(url,{
     credentials:'omit',referrerPolicy:'no-referrer',redirect:'error',cache:'no-store',signal:controller.signal
   })).then(read)
   const data=await Promise.race([request,deadline])
   const answer=report(city,style,data,typeof now==='function'?now():now)
   if(!answer)return fail()
   return {ok:true,answer,calls,costINR:0}
 }catch{return fail()}
 finally{clearTimeout(timer);controller?.abort()}
}
