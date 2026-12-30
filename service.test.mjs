// BF-ACCESS, BF-OBS, BF-FILES and BF-DR. The offline kit can verify the
// service ABI without provisioning an identity provider, database or sockets.
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {blood,text,vector,outVector,outText,render,describe} from './domain/blood.js';
const e=blood();
const units=s=>Array.from({length:s.length},(_,i)=>s.charCodeAt(i));

test('verified credentials require overlapping application scopes and fresh local permission',()=>{
  assert.equal(text('managed',(p,n)=>e.service_mode(p,n,9,9,false,true)),2);
  assert.equal(text('local',(p,n)=>e.service_mode(p,n,1,1,true,true)),0);
  assert.equal(e.service_private(3,true,1,0o600,true,false,2),0);
  assert.equal(e.service_epoch(Number.MAX_SAFE_INTEGER),1);
  assert.equal(e.service_claim(true,true,true,true,true,true,60,360,false),1);
  assert.equal(e.service_claim(true,true,true,true,true,true,60,361,false),0);
  const roles=['studio','agent','monitor'];
  for(let grant=0;grant<8;grant++)for(let scope=0;scope<8;scope++){
    const scopes=roles.filter(role=>scope&text(role,e.service_permission)).map(role=>'bloodfloor.'+role).join(' ');
    for(const [resource,mask] of Object.entries({projects:1,files:1,agent:3,health:4,asset:1,unrecognized:0})){
      const allowed=text(resource,(r,m)=>text(scopes,(p,n)=>e.service_authorize(r,m,p,n,grant,90,90,false)));
      assert.equal(!!allowed,!!(grant&scope&mask));
    }
  }
  assert.equal(text('studio:admin',e.service_permission),0);
});

test('routing, browser origin and token bucket boundary behavior',()=>{
  assert.equal(e.service_port(65536),0);
  assert.equal(text('/',(p,n)=>e.service_request(p,n,true,true,false,true,true,true,true,false,1)),403);
  const route=text('/api/files',(p,n)=>e.service_route(p,n,false));
  assert.equal(text('HEAD',(p,n)=>e.service_method(route,p,n)),405);
  assert.equal(e.service_write(true,false,true),0);
  assert.equal(text('localhost',(p,n)=>e.service_preview(false,p,n)),0);
  assert.equal(e.service_idle(60001,0),1);
  assert.equal(e.service_cooldown(true,1),2001);
  for(const [kind,capacity,rate] of [[0,180,20],[1,12,0.5],[2,100,5],[3,12,1]]){
    let balance=-1;
    for(const elapsed of [0,...Array(capacity).fill(0),1,99,150,751,999,50000]){
      const available=balance===-1?capacity:Math.min(capacity,balance+elapsed*rate/1000);
      const expected=Number(available>=1);
      const actual=outVector(2,(p,n)=>e.service_charge(kind,balance,elapsed,p,n));
      balance=available-expected;
      assert.deepEqual(actual,[expected,balance]);
    }
  }
});

test('revision selection, append and request framing boundaries',()=>{
  assert.equal(text('12345678-1234-4abc-babc-123456789012',e.service_id),1);
  for(const raw of ['01','1.0',' 1','1e2','9007199254740992','1234','9007199254740991']){
    const rev=text(raw,(p,n)=>e.service_query(2,true,1,0,1,p,n));
    assert.equal(rev,/^[1-9][0-9]*$/.test(raw)&&Number.isSafeInteger(Number(raw))?Number(raw):-1);
  }
  assert.equal(vector(units('Change'),(p,n)=>e.service_change(4,true,true,0,p,n)),1);
  assert.equal(e.service_next(Number.MAX_SAFE_INTEGER),-1);
  assert.equal(e.service_revision(1,2),0);
  assert.equal(text('application/json; charset=utf-8',e.service_json),1);
  assert.equal(text('0012',(p,n)=>e.service_capacity(p,n,true,true,true,12)),12);
  assert.equal(e.service_frame(12,11,2,false),0);
  const pdf=text('application/pdf',e.service_type);
  assert.equal(vector(Buffer.from('%PDF-example'),(p,n)=>e.service_signature(pdf,p,n)),1);
  assert.equal(e.service_inline(pdf,true),1);
});

test('uploaded name limits match encoded UTF-8 bytes and UTF-16 suffixes',()=>{
  for(const raw of ['☃'.repeat(180),'🚜'.repeat(110)+'x','施工図'.repeat(41)+' 🚪.pdf','a/b\\c','   ... ',
    'a\u202eb\u2067c',"#?$!()*'-_~.",'🏘'.repeat(180)+'z'.repeat(179),'\u00a0\u3000📝\u3000']){
    let expected=raw.replace(/[\u0000-\u001f\u007f/\\\u202a-\u202e\u2066-\u2069]/g,'_').trim().slice(-180);
    expected=expected.replace(/^[\udc00-\udfff]/,'_');
    while(encodeURIComponent(expected).length>768)expected=expected.slice(12).replace(/^[\udc00-\udfff]/,'_');
    const [length,...chars]=vector(units(raw),(p,n)=>outVector(181,(o,m)=>e.service_filename(p,n,o,m)));
    assert.equal(String.fromCharCode(...chars.slice(0,length)),/^\.*$/.test(expected)?'':expected);
  }
});

test('storage policy enforces absolute scanner paths, byte quotas and complete verdicts',()=>{
  assert.equal(e.store_default(true),2**30);
  assert.equal(e.store_charge(),4096);
  assert.equal(text('01',e.store_setting),-1);
  assert.equal(text('/'+'é'.repeat(51),(p,n)=>e.store_options(1,1,true,true,true,p,n)),0);
  assert.equal(text('/'+'é'.repeat(52),(p,n)=>e.store_options(1,1,true,true,true,p,n)),3);
  assert.equal(e.store_principal(true,false),0);
  assert.equal(e.store_ready(65536,1024),1);
  assert.equal(e.store_budget(90,1,100,1,true),0);
  assert.equal(e.store_budget(90,1,100,1,false),1);
  assert.equal(e.store_receive(2048,1),0);
  assert.equal(text('stream: OK\0',e.store_verdict),1);
  assert.equal(text('stream: OK\0junk',e.store_verdict),0);
  assert.equal(text('stream: Example FOUND\0',e.store_verdict),-1);
  assert.equal(e.store_evidence(12,12,true,true,false),0);
});

test('retention commands, snapshot framing and restored records fail closed',()=>{
  assert.equal(text('--apply',(p,n)=>e.retention_command(true,1,p,n,true)),4);
  assert.equal(text('--restore',(p,n)=>e.retention_command(false,3,p,n,false)),0);
  assert.equal(e.retention_days(),30);
  assert.equal(e.retention_cutoff(30*86400000+1),1);
  assert.equal(text('file-journal',(p,n)=>e.retention_snapshot(true,1,p,n)),2);
  assert.equal(text('file.bfvault',e.retention_vault),1);
  assert.equal(e.retention_key(true,32,0o604),0);
  assert.equal(e.retention_length(true,2**36-32+36,true),1);
  assert.equal(e.retention_length(true,2**36-32+37,true),0);
  assert.equal(e.retention_integrity(1,true),1);
  assert.equal(e.retention_history(1,3,3,2,0),0);
  assert.equal(text('f'.repeat(64),e.retention_owner),1);
  assert.equal(text('F'.repeat(64),e.retention_owner),0);
});

test('The offline agent contract matches declared inputs and strips private database columns',()=>{
  const reply=(op,data)=>JSON.parse(describe('agent_reply',{id:'a',op,data})).result;
  const request=value=>JSON.parse(describe('agent_request',value));
  const catalog=reply('catalog',{fields:{rise:['Height','in',1,12],x:['Offset','in',0,30]},collections:['stairs']});
  assert.equal(catalog.tools.length,6);
  const changes=catalog.tools[5].inputSchema.properties.changes.properties;
  assert.equal(changes.x.type,'number');
  assert.equal(changes.rise.type,'integer');
  for(const tool of catalog.tools){
    assert.equal(tool.annotations.readOnlyHint,true);
    const args=Object.fromEntries(tool.inputSchema.required.map(key=>[key,key==='project'?'sample':{}]));
    const packet={jsonrpc:'2.0',id:'a',method:'tools/call',params:{name:tool.name,arguments:args}};
    assert.equal(request(packet).op,tool.name);
    args.owner='unrelated';
    assert.equal(request(packet).op,'invalid_args');
  }
  assert.equal(request({jsonrpc:'2.0',id:1.5,method:'tools/list'}).op,'invalid');
  assert.equal(request({jsonrpc:'2.0',id:42,method:'server/discover'}).op,'discover');
  const read=(op,data)=>JSON.parse(reply(op,data).content[0].text);
  const project={project:'sample',base:0,design:'a',owner:'private',records:{secret:true}};
  assert.deepEqual(read('project_list',[project]),[{project:'sample'}]);
  const review=read('coordination_review',{...project,review:{policy:'local',approval:true,allowedToBuild:true,records:'secret'}});
  assert.equal(review.approval,false);
  assert.equal(review.allowedToBuild,false);
  assert(!JSON.stringify(review).includes('secret'));
  const changeset=read('building_propose',{proposal:{},checks:[{state:'pass'},{state:'fail'}],approval:true});
  assert.equal(changeset.saved,false);
  assert.deepEqual(changeset.failures,[{state:'fail'}]);
  const custom=read('project_review',{...project,custom:true,verification:{policy:'local',approval:true}});
  assert.equal(custom.proposal,null);
  assert.equal(custom.verification.approval,false);
  const template=read('project_review',{...project,verification:{policy:'local',approval:true,records:'hidden'}});
  assert.equal(template.verification.approval,false);
  assert(!JSON.stringify(template).includes('hidden'));
  assert.equal(reply('denied',null).isError,true);
  assert.throws(()=>reply('project_save',project));
});

test('The API bounds each route and never echoes provider diagnostics',()=>{
  assert.deepEqual([1,2,3].map(i=>e.service_limit(i)),[12*1024*1024,1500000,50000]);
  const [status,error]=text('storage',(k,l)=>text('private-provider-error',(p,n)=>
    outText(320,(o,m)=>e.service_problem(k,l,p,n,o,m))));
  assert.equal(status,503);
  assert(!error.includes('private-provider-error'));
  const headers=name=>JSON.parse(text(name,(p,n)=>render((o,m)=>e.service_headers(1,true,p,n,o,m))));
  assert.match(headers("O'Neil(1)*.pdf")['Content-Disposition'],/O%27Neil%281%29%2a.pdf/);
  assert.match(headers('unsafe\r\nheader')['Content-Disposition'],/evidence$/);
  const ref={id:'12345678-1234-4abc-babc-123456789012',name:'Test.pdf',type:'application/pdf',size:12,digest:'a'.repeat(64)};
  const receipt=size=>JSON.parse(text(JSON.stringify(ref),(p,n)=>render((o,m)=>e.service_receipt(p,n,size,o,m))));
  assert.deepEqual(receipt(12),ref);
  assert.throws(()=>receipt(13));
});
