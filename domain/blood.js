// BF-ENGINE. One compiled implementation, shared by commands, reports and UI.
// Web builds install the verified module before opening a project. Native Node
// consumers can use the synchronous APIs directly from an extracted offline kit.
let current;
export function install(exports){
  if(exports!==undefined&&(exports.engine_abi?.()!==6||exports.rule_release?.()!==0)){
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
