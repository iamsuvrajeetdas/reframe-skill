// Read dimensions only. The browser still decodes the pixels. Do not trust
// extensions, file names, embedded text, or a declared MIME type.
export async function dimensions(blob){
 const h=new DataView(await blob.slice(0,128*1024).arrayBuffer())
 const n=h.byteLength
 const u=i=>h.getUint8(i),le24=i=>h.getUint16(i,true)+65536*u(i+2)
 if(n>=24&&h.getUint32(0)===0x89504e47&&h.getUint32(4)===0x0d0a1a0a&&h.getUint32(12)===0x49484452)
  return [h.getUint32(16),h.getUint32(20)]
 if(n>=30&&h.getUint32(0)===0x52494646&&h.getUint32(8)===0x57454250){
  switch(h.getUint32(12)){
   case 0x56503858:return [1+le24(24),1+le24(27)] // VP8X
   case 0x5650384c:{
    const bits=h.getUint32(21,true)
    return [1+(bits&16383),1+((bits>>>14)&16383)]
   }
   case 0x56503820:return [h.getUint16(26,true)&16383,h.getUint16(28,true)&16383]
  }
 }
 if(n>=12&&h.getUint16(0)===0xffd8){
  let i=2
  while(i+8<n&&u(i)===255){
   while(i<n&&u(i)===255)i++
   if(i+8>=n)break
   const marker=u(i++),length=h.getUint16(i)
   if(length<2||marker===0xda||marker===0xd9)break
   if([0xc0,0xc1,0xc2].includes(marker)&&length>=8)return [h.getUint16(i+5),h.getUint16(i+3)]
   i+=length
  }
 }
 return null
}
