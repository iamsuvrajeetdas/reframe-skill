import test from 'node:test'
import assert from 'node:assert/strict'
import {parseFare} from './public/senses.js'

const cases=[
 [16000,'one sixty','एक सौ साठ','ek sau saath','किराया एक सौ साठ रुपये है','one hundred and sixty rupees only','fare is Rs. 160','₹१६०','one five zero sorry one six zero','180, no, make it 160','१५० नहीं १६०','150 nahi 160','one eighty actually one sixty','किराया 160 है','mera kiraya 160 rupaye hai'],
 [15000,'डेढ़ सौ','dedh sau','one fifty','one hundred fifty'],
 [12500,'सवा सौ','sawa sau','एक सौ पच्चीस रुपये','ek sau pachis'],
 [17500,'पौने दो सौ','paune do sau','एक सौ पचहत्तर'],
 [8500,'पचासी','eighty-five','eighty five rupees','85 रुपये'],
 [12005,'120.05','₹१२०.०५','one twenty point zero five','120 rupees and five paise','एक सौ बीस रुपये पाँच पैसे'],
 [8050,'eighty rupees fifty paise','80 point five','अस्सी दशमलव पांच','80 rupaye aur 50 paise'],
 [50,'fifty paise','पचास पैसे','0.50'],
 [null,'no 50','no, fifty',"don’t pay 50","don't pay 50",'nahi 50','नहीं ५०','cancel karo','cancel 50','रद्द करो','रुक जाओ','stop','send 50','pay 50','transfer ₹50','send 80 no 50','pay 50 nahi 40','किसी को 50 भेजो','50 karo','50 or 60','50 या 60','50 aur 60','fifteen or fifty','50 60','1 50','50, 60','₹50 ₹60','10.001','10 rupees 100 paise','zero','-50','10?','₹10 ₹20 no 50','50 no 60 no 70','50 no','50 no no 60','PIN 4821 sorry 50','one hundred hundred','dedh','sau sau','one hundred and','10 point fifty five five','50 rupees 10 rupees','50 paise 40','1.2 rupees 30 paise','20 and 50']
]
for(const [expected,...phrases] of cases){
  test('fare labels '+(expected===null?'reject unsafe and ambiguous speech':expected+' paise'),()=>{
    const errors=phrases.flatMap(text=>{const actual=parseFare(text);return actual===expected?[]:[{text,expected,actual}]})
    assert.deepEqual(errors,[])
  })
}
