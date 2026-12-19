import sharp from 'sharp'

// Single catalog-image matcher. Not OCR, general milk recognition or proof of SKU.
// Compare coarse RGB structure and finer detail to reject flat backgrounds or
// other products with the same sidebar. Expects the entire reference in frame.
async function thumbnail(buffer) {
  if (!Buffer.isBuffer(buffer) || !buffer.length || buffer.length>4194304) return null
  if (!(buffer[0]===255 && buffer[1]===216 || buffer[0]===137 && buffer[1]===80)) return null
  const image=sharp(buffer,{limitInputPixels:13000000,failOn:'error'})
  const {width,height,format,pages}=await image.metadata()
  if (!['jpeg','png'].includes(format) || pages>1 || Math.min(width,height)<96) return null
  const pixels=await image.rotate().flatten({background:'#fff'}).toColourspace('srgb').raw().toBuffer({resolveWithObject:true})
  return sharp(pixels.data,{raw:pixels.info}).resize(48,48,{fit:'fill'}).raw().toBuffer()
}

export async function makeRecognizer(referenceBuffer) {
  const reference=await thumbnail(referenceBuffer)
  if (!reference) throw Error('Invalid product reference')
  return async function recognize(jpegBuffer) {
    const start=performance.now()
    let sample
    try {sample=await thumbnail(jpegBuffer)} catch {sample=null}
    let rmse=null
    if(sample) {
      let squared=0
      for(let i=0;i<sample.length;i++) squared+=(reference[i]-sample[i])**2
      rmse=Math.sqrt(squared/sample.length)
    }
    // Conservative demo tolerance in 8-bit RGB units, not a confidence score.
    const matched=rmse!==null && rmse<=12
    return {category:matched?'milk':'unknown',sku:matched?'amul':null,
      method:'local-thumbnail',rmse,elapsedMs:performance.now()-start}
  }
}
