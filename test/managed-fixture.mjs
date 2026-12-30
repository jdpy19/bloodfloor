// Synthetic credentials stay in an ephemeral directory. No private key is checked in.
import {mkdtempSync, rmSync, writeFileSync, readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {execFileSync} from 'node:child_process';
import {Agent} from 'node:https';
import {exportJWK, generateKeyPair, SignJWT} from 'jose';
import {scanner} from './scanner.mjs';

export async function managedFixture(t) {
  const dir = mkdtempSync(join(tmpdir(),'bloodfloor-managed-'));
  t.after(() => rmSync(dir,{recursive:true,force:true}));
  const file = name => join(dir,name);
  for (const name of ['app','edge']) {
    execFileSync('openssl',['req','-x509','-newkey','ec','-pkeyopt','ec_paramgen_curve:prime256v1',
      '-nodes','-days','1','-subj','/CN='+name,'-addext','subjectAltName=IP:127.0.0.1,DNS:studio.example',
      '-keyout',file(name+'.key'),'-out',file(name+'.crt')],{stdio:'pipe'});
  }
  const env = {
    BLOODFLOOR_MODE:'managed',PORT:'0',BLOODFLOOR_DATA:dir,
    BLOODFLOOR_ORIGIN:'https://studio.example', BLOODFLOOR_ISSUER:'https://login.example/issuer',
    BLOODFLOOR_AUDIENCE:'bloodfloor-api', BLOODFLOOR_CLIENT_ID:'test-edge',
    BLOODFLOOR_JWKS:file('keys.json'), BLOODFLOOR_ACCESS_FILE:file('access.json'),
    BLOODFLOOR_TLS_CERT:file('app.crt'), BLOODFLOOR_TLS_KEY:file('app.key'),
    BLOODFLOOR_GATEWAY_CA:file('edge.crt'), BLOODFLOOR_CLAM_SOCKET:await scanner(t)
  };
  const {publicKey,privateKey} = await generateKeyPair('RS256');
  const jwk = {...await exportJWK(publicKey),use:'sig',alg:'RS256',kid:'test'};
  writeFileSync(env.BLOODFLOOR_JWKS,JSON.stringify({keys:[jwk]}));
  const accounts = ['alice','bob','monitor','agent'].map(subject => ({
    subject,notBefore:0,permissions:['alice','bob'].includes(subject)?['studio']:[subject]
  }));
  const policy = (data={})=>writeFileSync(env.BLOODFLOOR_ACCESS_FILE,JSON.stringify({accounts,revoked:[],...data}));
  policy();
  const sign = (sub='alice',overrides={},header={},key=privateKey) => {
    const now = Math.floor(Date.now()/1000);
    return new SignJWT({
      sub,iss:env.BLOODFLOOR_ISSUER,aud:env.BLOODFLOOR_AUDIENCE,client_id:env.BLOODFLOOR_CLIENT_ID,
      jti:crypto.randomUUID(),iat:now,exp:now+240,scope:'bloodfloor.studio',...overrides
    }).setProtectedHeader({alg:'RS256',kid:'test',typ:'at+jwt',...header}).sign(key);
  };
  const agent = new Agent({
    key:readFileSync(file('edge.key')),cert:readFileSync(file('edge.crt')),ca:readFileSync(file('app.crt'))
  });
  t.after(()=>agent.destroy());
  return {env,agent,sign,accounts,policy,jwk};
}
