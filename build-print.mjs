// Optional deterministic vector drawing conversion with Inkscape and pypdf.
// Usage: node build-print.mjs house.json drawing-set.pdf
import {starter,propose,validate,basis} from './domain/project.js';
import {currentModel} from './domain/contract.js';
import {svgFile} from './drawings/deliver.js';
import {modelSheets} from './drawings/documents.js';
import {gallery} from './drawings/gallery.js';
import {execFileSync} from 'node:child_process';
import {existsSync,readFileSync,writeFileSync,mkdtempSync,rmSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';

function writeSet(sheets,destination,title){
  const dir=mkdtempSync(join(tmpdir(),'fieldwork-'));
  try{
    const labels=[];
    for(const [j,sheet] of sheets.entries()){
      labels.push(sheet.code+' · '+sheet.title);
      const base=join(dir,String(j));
      writeFileSync(base+'.svg',sheet.svg);
      execFileSync('inkscape',[base+'.svg','--export-filename='+base+'.pdf','--export-area-page'],{stdio:'pipe'});
    }
    writeFileSync(join(dir,'list.json'),JSON.stringify({title,labels}));
    execFileSync('python3',['-c',`
from pypdf import PdfWriter,PdfReader
import json
info=json.load(open('list.json', encoding='utf-8'))
w=PdfWriter()
readers=[]
for i,title in enumerate(info['labels']):
 r=PdfReader(str(i)+'.pdf')
 readers.append(r)
 assert len(r.pages)==1
 p=r.pages[0]
 assert abs(p.mediabox.width-2592)<1 and abs(p.mediabox.height-1728)<1
 w.add_page(p)
 w.add_outline_item(title,i)
w.add_metadata({'/Title':info['title']})
w.write('output.pdf')
o=PdfReader('output.pdf')
assert len(o.pages)==len(o.outline)==len(readers)
assert all('NOT FOR CONSTRUCTION' in ' '.join(p.extract_text().split()) for p in o.pages)
`],{cwd:dir});
    writeFileSync(destination,readFileSync(join(dir,'output.pdf')),{flag:sample?'w':'wx'});
    console.info(sheets.length+' pages checked · '+destination);
  }finally{rmSync(dir,{recursive:true,force:true})}
}
const args=process.argv.slice(2);
const sample=args.length===1&&args[0]==='--samples';
if(!sample&&(args.length!==2||!args[1].toLowerCase().endsWith('.pdf')||existsSync(args[1])))throw Error('Specify a project JSON file and a new PDF filename.');
const d=sample?propose(starter('Modern Farmhouse · Bloodfloor Studio'),{risers:16}):validate(JSON.parse(readFileSync(args[0],'utf8')));
const hash=await basis(d),model=currentModel(d);
if(sample){
  const names=['A101 Ground floor','A102 Upper floor','C101 Site','A201 Elevation','A301 Stair','A901 Cutaway'];
  writeSet([0,5,1,2,3,4].map((i,j)=>({code:names[j].split(' ')[0],title:names[j].slice(5),svg:svgFile(d,'draft',i)})),'public/modern-farmhouse.pdf','Modern Farmhouse | Concept only');
  writeFileSync('public/modern-farmhouse-gallery.html',gallery(model));
}
writeSet(modelSheets(model,{name:d.name,revision:'draft',hash}),sample?'public/modern-farmhouse-study.pdf':resolve(args[1]),d.name+' | Draft | '+hash);
