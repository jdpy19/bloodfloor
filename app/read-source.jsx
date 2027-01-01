// BF-INPUT. Binary recognition runs in the browser. Scanner packets are
// untrusted text, never instructions, targets or review decisions.
import {digest} from '../domain/project.js';
const pageOK=p=>Number.isInteger(p)&&p>=1&&p<=5000;
const safe=s=>typeof s==='string'&&!/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f-\u009f\u202a-\u202e\u2066-\u2069\ud800-\udfff]/u.test(s);
const check=(v,message)=>{if(!v)throw Error(message)};
function packet(data,page){
  const {format,name,digest:hash,pages}=data;
  check(format==='bloodfloor-scan/1'&&safe(name)&&name.trim()&&name.length<=180&&
    typeof hash==='string'&&/^[a-f0-9]{64}$/.test(hash)&&Array.isArray(pages)&&pages.length>0&&pages.length<=120&&
    pages.every(r=>pageOK(r.page)&&['ocr','text'].includes(r.method)&&safe(r.text)&&r.text.length<=30000)&&
    new Set(pages.map(r=>r.page)).size===pages.length,'Select a Bloodfloor scan packet with unique page numbers.');
  const selected=page?pages.find(r=>r.page===page):pages[0];
  check(selected,'That page is absent from the scan packet.');
  return {name,digest:hash,page:selected.page,text:selected.text,method:selected.method,pages:pages.map(r=>r.page)};
}
export async function readSource(file,page,force,load=()=>import('/scan-browser.js')){
  check(file.size>0&&file.size<=12582912,'Choose a nonempty file up to 12 MiB.');
  check((page==null||pageOK(page))&&safe(file.name),'Check the file name and page number.');
  const bytes=await file.arrayBuffer();
  if(/\.json$/i.test(file.name)){
    check(bytes.byteLength<=1500000,'Scan packet exceeds 1.5 MB.');
    return packet(JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(bytes)),page);
  }
  const base={name:file.name,digest:await digest(bytes),page:page??1};
  if(/\.(txt|csv)$/i.test(file.name)){
    check(bytes.byteLength<=120000,'Choose a shorter text or CSV file.');
    const text=new TextDecoder('utf-8',{fatal:true}).decode(bytes);
    check(text.length<=30000&&safe(text),'Use up to 30,000 characters of text.');
    return {...base,text,method:'text',count:1};
  }
  const reader=await load();
  return {...base,...await reader.readPage(file,base.page,force),file};
}
