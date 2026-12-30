import {resolve} from 'node:path';
import {snapshot} from '../server/backup.mjs';

process.umask(0o077);
const source=resolve(process.env.BLOODFLOOR_DATA??'.data','studio.sqlite');
if(process.argv.length!==3||!process.argv[2].trim()){
  console.error('Usage: npm run backup -- path/to/new.sqlite');
  process.exitCode=2;
}else{
  try{
    console.log('Verified snapshot saved to '+await snapshot(source,process.argv[2]));
  }catch(error){
    console.error('Backup failed. '+(error.code==='EEXIST'?'Destination already exists. Use a new filename.':error.message));
    process.exitCode=1;
  }
}
