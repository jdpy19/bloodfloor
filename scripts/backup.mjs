import {blood,text} from '../domain/blood.js';
import {resolve} from 'node:path';
// BF-DR. A separate scheduler may omit the server mode. Always require a vault.
import {protect,recover} from '../server/recovery.mjs';

process.umask(0o077);
const source=resolve(process.env.BLOODFLOOR_DATA??'.data','studio.sqlite');
const key=process.env.BLOODFLOOR_BACKUP_KEY_FILE;
const args=process.argv.slice(2);
const action=text(args[0],(p,n)=>blood().retention_command(false,args.length,p,n,args.every(arg=>arg.trim())));
if(!action){
  console.error('Usage: npm run backup -- new.bfvault OR npm run restore -- backup.bfvault new-directory');
  process.exitCode=2;
}else{
  try{
    if(action===2){
      const counts=await recover(args[1],args[2],key);
      console.log('Verified restore',JSON.stringify(counts));
    }else{
      const counts=await protect(source,args[0],key);
      console.log('Verified encrypted snapshot',JSON.stringify(counts));
    }
  }catch(error){
    console.error(error.code==='EEXIST'?'Destination already exists. Use a new filename.':
      'Recovery operation failed. Verify the key, snapshot, storage access and integrity. No existing backup was replaced.');
    process.exitCode=1;
  }
}
