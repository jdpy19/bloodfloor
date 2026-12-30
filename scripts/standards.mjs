import {execFileSync} from 'node:child_process';
import {readFileSync} from 'node:fs';
import {decisions,sources} from '../assurance/decisions.mjs';
import {standards} from '../domain/standards.js';
import {checkTrace,recordPaths} from './assurance.mjs';

const git=(...args)=>execFileSync('git',args,{encoding:'utf8'}).split('\0').filter(Boolean);
const paths=new Set(git('ls-files','-c','-o','--exclude-standard','-z'));
const args=process.argv.slice(2);
const base=process.env.BLOODFLOOR_CHANGE_BASE;
if(base&&!/^(?:[a-f0-9]{40}|[a-f0-9]{64})$/.test(base))throw Error('Use the full base commit ID.');
const compare=base&&!/^0+$/.test(base);
const prior=new Set(compare?git('ls-tree','--name-only','-r','-z',base,'--','assurance/changes'):[]);
const changed=compare?[...git('diff','--name-only','--no-renames','-z',base),...git('ls-files','--others','--exclude-standard','-z')]:[];
const records=recordPaths(changed,prior).flatMap(p=>{
  const rows=JSON.parse(readFileSync(p));
  if(!Array.isArray(rows)||!rows.length)throw Error('Expected a nonempty change record array in '+p);
  return rows;
});
const {links,refs}=checkTrace({decisions,sources,standards,paths,changed,records});
if(args.length){
  const term=args[0];
  const selected=term==='--json'?decisions:decisions.filter(d=>d.id===term||d.files.includes(term)||Object.hasOwn(d.basis,term));
  if(!selected.length)throw Error('Unknown decision, source or implementation path.');
  const references=Object.fromEntries(selected.flatMap(d=>Object.keys(d.basis)).map(k=>[k,refs.get(k)]));
  console.log(JSON.stringify({decisions:selected,references},null,2));
}else{
  console.log(decisions.length+' decisions, '+links.size+' implementation files, '+refs.size+' sources including '+standards.length+' product references.');
  if(compare)console.log('Change evidence checked against '+base.slice(0,12));
}
