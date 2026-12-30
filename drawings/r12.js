// Both DXF exporters emit ASCII AC1009 records, one code and value per pair
// of lines. A stray newline must never turn one label into another record.
export function decimal(n) {
  if(!Number.isFinite(n))throw Error('Invalid CAD coordinate')
  return n.toFixed(9).replace(/\.?0+$/,'').replace(/^-0$/,'0')
}

export function writeGroups(target,...pairs) {
  for(let i=0;i<pairs.length;i+=2){
    const code=pairs[i],raw=pairs[i+1]
    const value=typeof raw==='number'?decimal(raw):raw
    if(!Number.isInteger(code)||code<0||code>1071)throw Error('Invalid R12 group code')
    if(typeof value!=='string'||/[^ -~]/.test(value)||value.length>250)throw Error('Invalid R12 data')
    target.push(String(code).padStart(3,' '),value)
  }
}
