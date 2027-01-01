// BF-ENGINE. One compiled implementation, shared by commands, reports and UI.
// Web builds install the verified module before opening a project. Native Node
// consumers can use the synchronous APIs directly from an extracted offline kit.
let current;
export function install(exports){
  if(exports!==undefined&&(exports.engine_abi?.()!==8||exports.rule_release?.()!==0)){
    throw Error('Please refresh the checking engine.');
  }
  current=exports;
}
export function blood(){
  if(!current){
    const fs=globalThis.process?.getBuiltinModule?.('node:fs');
    if(!fs)throw Error('The Blood verification engine has not been loaded.');
    const path='../public/fieldwork.wasm';
    const module=new WebAssembly.Module(fs.readFileSync(new URL(path,import.meta.url)));
    const {exports}=new WebAssembly.Instance(module);
    exports.__wasm_call_ctors?.();
    install(exports);
  }
  return current;
}

// Both sides come from the same JSON encoder. An edit can add at most
// one change per field. Reserve space for paths, IDs and the fixed keys.
export function revisionDiff(mode,before,after){
  // Values are scalar. Encode -0 as a one-element array on this
  // private wire so JSON does not discard the IEEE 754 sign bit.
  const packet=JSON.stringify([before,after],(_,v)=>Object.is(v,-0)?[0]:v);
  return text(packet,(ptr,n)=>JSON.parse(
    outText(512+8*n,(dst,size)=>blood().revision_diff(ptr,n,mode,dst,size))[1]));
}

// Blood slices use an element count. The allocator takes bytes. Never keep a
// view across a nested call because the WebAssembly memory may grow.
export function vector(values,fn,e=blood(),label='engine data'){
  return transfer(Float64Array,values,fn,e,label);
}
export function text(value,fn,e=blood()){
  return transfer(Uint8Array,new TextEncoder().encode(value),fn,e,'text');
}
function transfer(ArrayType,values,fn,e,label){
  const bytes=Math.max(1,values.length)*ArrayType.BYTES_PER_ELEMENT;
  const ptr=e.blood_alloc(bytes,16);
  if(!ptr)throw Error('Insufficient memory for '+label);
  try{
    new ArrayType(e.memory.buffer,ptr,values.length).set(values);
    return fn(ptr,values.length);
  }finally{e.blood_free(ptr,bytes)}
}

// Copy the result before releasing the slice. Only the calling frame owns
// the pointer. Never retain application objects in linear memory.
export function outVector(size,fn,e=blood()){
  return vector(new Float64Array(size),(ptr,n)=>{
    fn(ptr,n);
    return Array.from(new Float64Array(e.memory.buffer,ptr,n));
  },e);
}
export function outText(size,fn,e=blood()){
  return transfer(Uint8Array,new Uint8Array(size),(ptr,n)=>{
    const status=fn(ptr,n);
    const output=new Uint8Array(e.memory.buffer,ptr,n);
    if(status<0||!output.includes(0))throw Error('Invalid Blood text result.');
    return [status,new TextDecoder().decode(output.subarray(0,output.indexOf(0)))];
  },e,'response');
}

// Keep every input slice alive through one synchronous call, with unwinding
// on both allocation and engine errors. No pointer escapes its transfer.
export function vectors(rows,fn,e=blood()){
  const next=(i,...args)=>i===rows.length?fn(...args):
    vector(rows[i],(p,n)=>next(i+1,...args,p,n),e,i===0?'polygon':'measurements');
  return next(0);
}

// BF-BLOOD. Native serializers return the required UTF-8 capacity including
// the terminator. Retry once and reject inconsistent or malformed output.
export function render(fn,size=16384,e=blood()){
  const read=n=>transfer(Uint8Array,new Uint8Array(n),(p,m)=>{
    const required=fn(p,m);
    if(!Number.isSafeInteger(required)||required<1||required>64*1024*1024)throw Error('Invalid Blood output length.');
    if(required>m)return required;
    const buf=new Uint8Array(e.memory.buffer,p,required);
    if(buf[required-1]!==0)throw Error('Invalid Blood terminator.');
    return new TextDecoder('utf-8',{fatal:true,ignoreBOM:true}).decode(buf.subarray(0,-1));
  },e,'response');
  const first=read(size);
  if(typeof first==='string')return first;
  const second=read(first);
  if(typeof second!=='string')throw Error('Unstable Blood output length.');
  return second;
}

// BF-UI. The caller supplies an ABI name from source, never a project field.
export function frame(name,input,size){
  const e=blood();
  return vector(input,(p,n)=>outVector(size,(q,m)=>{
    if(e[name](p,n,q,m)!==0)throw Error('Invalid studio input.');
  },e),e);
}
export function describe(name,data){
  const e=blood();
  return text(JSON.stringify(data),(p,n)=>render((q,m)=>e[name](p,n,q,m)));
}

// BF-FILES. Borrow raw octets independently of the UTF-8 text adapter.
// Detach a copy of the written prefix before freeing the Wasm allocation.
export function bytes(value,fn,e=blood()){
  return transfer(Uint8Array,value,fn,e,'binary input');
}
export function binary(size,fn,e=blood()){
  return transfer(Uint8Array,new Uint8Array(size),(p,n)=>{
    const length=fn(p,n);
    if(!Number.isSafeInteger(length)||length<0||length>n)throw Error('Invalid Blood binary result.');
    return new Uint8Array(e.memory.buffer,p,length).slice();
  },e,'binary output');
}
