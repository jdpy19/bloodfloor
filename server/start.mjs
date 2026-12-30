import {blood} from '../domain/blood.js';
import {mkdirSync} from 'node:fs';
import {resolve} from 'node:path';
import {studio} from './http.mjs';
import {managedConfig,privateData} from './access.mjs';
import {storageOptions} from './bindings.mjs';

export function settings(env){
  const port=Number(env.PORT??4173);
  if(!blood().service_port(port))throw Error('Invalid PORT');
  return {dir:resolve(env.BLOODFLOOR_DATA??'.data'),port,password:env.BLOODFLOOR_PASSWORD};
}

const {dir,port,password}=settings(process.env);
const managed=managedConfig(process.env);
process.umask(0o077);
mkdirSync(dir,{recursive:true,mode:0o700});
if(managed)privateData(dir);
export const server=studio({password,filename:resolve(dir,'studio.sqlite'),managed,store:storageOptions(process.env)});
delete process.env.BLOODFLOOR_PASSWORD;
server.listen(port,'127.0.0.1',()=>console.log('Bloodfloor '+(managed?'https':'http')+'://127.0.0.1:'+server.address().port));
for(const signal of ['SIGINT','SIGTERM'])process.once(signal,()=>server.close());
