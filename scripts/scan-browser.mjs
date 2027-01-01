// BF-FILES. Load this adapter only after a file selection. Give PDF.js
// local bytes and Tesseract a canvas. Never give either a document URL.
import {getDocument,GlobalWorkerOptions,AnnotationMode} from 'pdfjs-dist';
import {createWorker} from 'tesseract.js';

GlobalWorkerOptions.workerSrc='/scan-pdf.js';
const inputPixels=32_000_000,renderPixels=8_000_000;
class ScanError extends Error {}
function check(ok,message){if(!ok)throw new ScanError(message)}

function bounded(operation,ms=45000){
  let timer;
  const limit=new Promise((_,reject)=>{
    timer=setTimeout(()=>reject(new ScanError('Page read timed out. Try a smaller crop or use the offline reader.')),ms);
  });
  return Promise.race([operation,limit]).finally(()=>clearTimeout(timer));
}

function normalize(value){
  const result=value.replace(/\r\n?/g,'\n').trim();
  check(result.length<=30000,'Extracted text exceeds 30,000 characters. Crop the page or enter the values manually.');
  check(!/[\u0000-\u0008\u000b-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(result),
    'Hidden control characters in extracted text. Try OCR or a manual entry.');
  return result;
}

function surface(width,height,maxScale){
  check(width>0&&height>0&&Number.isFinite(width*height),'Invalid page dimensions.');
  const scale=Math.min(maxScale,3600/width,3600/height,Math.sqrt(renderPixels/(width*height)));
  const canvas=document.createElement('canvas');
  canvas.width=Math.floor(width*scale);canvas.height=Math.floor(height*scale);
  check(canvas.width&&canvas.height,'This page is too narrow to render.');
  const context=canvas.getContext('2d',{alpha:false});
  context.fillStyle='#fff';context.fillRect(0,0,canvas.width,canvas.height);
  return {canvas,context,scale};
}

// Bound the declared dimensions before handing compressed bytes to a
// decoder. JPEG frame markers carry height before width, both big endian.
function dimensions(bytes){
  const v=new DataView(bytes.buffer);
  if(v.getUint32(0)===0x89504e47&&v.getUint32(4)===0x0d0a1a0a&&v.getUint32(12)===0x49484452)
    return [v.getUint32(16),v.getUint32(20)];
  if(v.getUint16(0)===0xffd8){
    let i=2;
    while(i+9<bytes.length&&bytes[i]===0xff){
      while(bytes[i]===0xff)i++;
      const marker=bytes[i++],size=v.getUint16(i);
      if(size<2||i+size>bytes.length||marker===0xda)break;
      if([0xc0,0xc1,0xc2].includes(marker)&&size>=8)return [v.getUint16(i+5),v.getUint16(i+3)];
      i+=size;
    }
  }
  throw new ScanError('Select an intact PDF, PNG or JPEG.');
}

async function imagePage(bytes,page){
  check(page===1,'Images have one page.');
  const [w,h]=dimensions(bytes);
  check(w&&h&&w*h<=inputPixels&&Math.max(w,h)<=16384,'Image exceeds the 32 megapixel or 16,384 pixel side limit. Crop the sheet.');
  const bitmap=await bounded(createImageBitmap(new Blob([bytes])));
  try{
    const {canvas,context}=surface(bitmap.width,bitmap.height,1);
    context.drawImage(bitmap,0,0,canvas.width,canvas.height);
    return {canvas,text:'',count:1};
  }finally{bitmap.close()}
}

async function extractText(page){
  const reader=page.streamTextContent().getReader();
  let value='';
  for(;;){
    const chunk=await reader.read();
    if(chunk.done)return normalize(value);
    for(const item of chunk.value.items){
      value+=item.str+(item.hasEOL?'\n':'');
      check(value.length<=30000,'Page text exceeds 30,000 characters. Crop the sheet or use manual entry.');
    }
  }
}

async function pdfPage(bytes,number,force){
  const task=getDocument({data:bytes,maxImageSize:inputPixels,canvasMaxAreaInBytes:renderPixels*4,
    wasmUrl:location.origin+'/',useWorkerFetch:false,stopAtErrors:true,enableXfa:false,verbosity:0});
  try{
    const pdf=await bounded(task.promise);
    check(number<=pdf.numPages,'Select an existing page. This PDF has '+pdf.numPages+' pages.');
    const page=await bounded(pdf.getPage(number));
    const text=force?'':await bounded(extractText(page));
    const {width,height}=page.getViewport({scale:1});
    const {canvas,context,scale}=surface(width,height,text?2:4);
    // Ignore annotation actions, form data and embedded scripts.
    const render=page.render({canvasContext:context,viewport:page.getViewport({scale}),annotationMode:AnnotationMode.DISABLE});
    try{await bounded(render.promise)}finally{render.cancel()}
    return {canvas,text,count:pdf.numPages};
  }finally{await task.destroy()}
}

async function recognize(canvas){
  // Tesseract reports missing language files to the callback before
  // worker initialization completes. Fail the read promptly in that case.
  let fail;
  const failed=new Promise((_,reject)=>{fail=reject});
  const workerTask=createWorker('eng',1,{
    workerPath:'/scan-ocr.js',corePath:'/scan-core.js',langPath:'/',workerBlobURL:false,
    cacheMethod:'none',errorHandler:()=>fail(new ScanError('OCR is unavailable. Check the installed reader assets or use the offline reader.'))
  });
  try{
    const worker=await bounded(Promise.race([workerTask,failed]));
    return normalize((await bounded(worker.recognize(canvas))).data.text);
  }finally{
    // Stop a late worker too, e.g. after a slow initial download.
    workerTask.then(worker=>worker.terminate()).catch(()=>{});
  }
}

function thumbnail(canvas){
  const {width,height}=canvas;
  const preview=surface(width,height,Math.min(1,1600/Math.max(width,height)));
  preview.context.drawImage(canvas,0,0,preview.canvas.width,preview.canvas.height);
  return preview.canvas.toDataURL('image/jpeg',.9);
}

export async function readPage(file,page,forceOCR=false){
  check(file instanceof Blob&&file.size>=24&&file.size<=12*1024*1024,'Choose a PDF, PNG or JPEG up to 12 MiB.');
  check(Number.isInteger(page)&&page>=1&&page<=5000,'Choose a page from 1 to 5000.');
  try{
    const bytes=new Uint8Array(await file.arrayBuffer());
    const pdf=String.fromCharCode(...bytes.subarray(0,5))==='%PDF-';
    const {canvas,text,count}=pdf?await pdfPage(bytes,page,forceOCR):await imagePage(bytes,page);
    const value=text||await recognize(canvas);
    check(value,'No text found. Try a clearer scan or enter the values manually.');
    return {text:value,method:text?'text':'ocr',count,preview:thumbnail(canvas)};
  }catch(error){
    if(error instanceof ScanError)throw error;
    throw new ScanError('Cannot read this page. Check the file, password protection and browser support or use the offline reader.');
  }
}
