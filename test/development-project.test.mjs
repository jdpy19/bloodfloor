import test from 'node:test';
import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {mkdtempSync,readFileSync,rmSync,writeFileSync} from 'node:fs';
import {randomBytes} from 'node:crypto';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {invoke,setUser} from '../tests-runtime.mjs';
import {starter} from '../domain/project.js';
import {developmentProject,validateStoredProject} from '../domain/developmentProject.js';
import {inspectSnapshot,protect,recover} from '../server/recovery.mjs';

const host='http://127.0.0.1:4173';
const url=host+'/api/projects';
const post=body=>({method:'POST',headers:{'Content-Type':'application/json','X-Fieldwork':'1'},body:JSON.stringify(body)});
const write=async(id,base,data)=>(await invoke(url,post({id,base,data,reason:'Plan test'}))).status;
const read=async(query='')=>(await invoke(url+query)).json();
const call=async(name,args={})=>(await (await invoke(host+'/mcp',post({
  id:1,jsonrpc:'2.0',method:'tools/call',params:{name,arguments:args}
}))).json()).result;
function parent(project=null){
  return developmentProject({name:'Subdivision',features:[
    {kind:'lot',name:'Lot 1',id:'one',points:[[0,0],[200,0],[200,300],[0,300]],padZ:null,project,notes:''},
    {kind:'road',name:'Main',id:'road',points:[[0,330],[300,330]],width:30,notes:''}
  ]});
}

test('A development has only its own plan. Legacy houses with a sketch remain house projects.',()=>{
  const plan=parent();
  const legacy={...starter(),development:plan.development};
  assert.deepEqual(Object.keys(plan).sort(),['development','kind','name']);
  assert.equal(validateStoredProject(plan),plan);
  assert.equal(validateStoredProject(legacy),legacy);
  for(const invalid of [
    null,{...plan,kind:'house'},Object.setPrototypeOf({...plan},{foo:1}),
    {...plan,name:'Other'},{...plan,approval:true},{...plan,records:{}},{...legacy,kind:'development'},
    {kind:'development',development:plan.development,other:0},
    {...plan,development:{...plan.development,features:[{kind:'house'}]}}
  ])assert.throws(()=>validateStoredProject(invalid));
});

test('A parent saves without a building, links only to owned houses, and keeps a separate revision history',async()=>{
  const site=crypto.randomUUID(),home=crypto.randomUUID(),other=crypto.randomUUID();
  const plan=parent(home),house=starter('A house',false);
  setUser('planner');
  assert.equal(await write(site,0,{...plan,p:house.p}),422);
  assert.equal(await write(site,0,plan),422);
  assert.equal(await write(site,0,parent(site)),422);
  assert.equal(await write(home,0,house),201);
  assert.equal(await write(site,0,plan),201);
  assert.equal(await write(other,0,developmentProject({name:'Empty',features:[]})),201);
  assert.equal(await write(site,1,parent(other)),422);
  assert.equal(await write(site,1,parent(site)),422);
  assert.equal(await write(home,1,parent()),422);
  assert.equal(await write(site,1,house),422);
  assert.equal(await write(home,1,{...house,name:'A revised house'}),201);
  assert.deepEqual((await read('?id='+site)).data,plan);
  const update=developmentProject({...plan.development,name:'New site name'});
  assert.equal(await write(site,1,update),201);
  assert.equal(await write(site,1,plan),409);
  assert.deepEqual((await read('?id='+site+'&rev=1')).data,plan);
  assert.deepEqual((await read('?id='+site)).data,update);
  const rows=await read();
  assert.equal(rows.length,3);
  assert.deepEqual(rows.map(({kind})=>kind).sort(),['development','development','house']);
  assert.equal(rows.find(row=>row.project===site).title,update.name);
  assert.equal(rows.find(row=>row.project===home).rev,2);
  assert.deepEqual(rows.find(row=>row.project===site).children,[home]);
  assert.deepEqual(rows.find(row=>row.project===other).children,[]);
  assert(!Object.hasOwn(rows.find(row=>row.project===home),'children'));
  assert.equal(await write(site,2,parent()),201);
  assert.deepEqual((await read()).find(row=>row.project===site).children,[]);
  assert(!JSON.stringify(rows).includes('features'));

  const projects=JSON.parse((await call('project_list')).content[0].text);
  assert.deepEqual(projects.map(p=>p.project),[home]);
  for(const name of ['project_review','building_model','coordination_review']){
    const reply=await call(name,{project:site});
    assert.equal(reply.isError,true);
    assert.equal(JSON.parse(reply.content[0].text),'No project found.');
  }
  setUser('another planner');
  assert.equal((await invoke(url+'?id='+site)).status,404);
  assert.equal(await write(site,0,plan),422);
  assert.equal(await write(site,0,parent()),201);
  assert.equal((await read())[0].title,'Subdivision');
  assert.deepEqual((await read('?id='+site)).data,parent());
});

test('Recovery keeps the plan and child histories, checks type and verifies ownership of past links',async t=>{
  const dir=mkdtempSync(join(tmpdir(),'bf-plan-'));
  const file=join(dir,'studio.sqlite'),db=new DatabaseSync(file);
  t.after(()=>{db.close();rmSync(dir,{recursive:true,force:true})});
  db.exec(readFileSync('drizzle/0000_even_newton_destine.sql','utf8'));
  db.exec('CREATE TABLE files (key TEXT PRIMARY KEY,body BLOB NOT NULL,metadata TEXT NOT NULL)');
  const save=db.prepare('INSERT INTO revisions VALUES(?,?,?,?,?,?,?)');
  function insert(project,rev,data){
    save.run('1'.repeat(64),project,rev,'2026-12-31',data.name,'Test',JSON.stringify(data));
  }
  const home=crypto.randomUUID(),site=crypto.randomUUID();
  insert(home,1,starter());
  insert(site,1,parent(home));
  insert(site,2,parent());
  const counts={revisions:3,files:0};
  const key=join(dir,'key'),vault=join(dir,'copy.bfvault'),restore=join(dir,'restore');
  writeFileSync(key,randomBytes(32),{mode:0o600});
  assert.deepEqual(await protect(file,vault,key),counts);
  assert.deepEqual(await recover(vault,restore,key),counts);
  const restored=new DatabaseSync(join(restore,'studio.sqlite'),{readOnly:true});
  try{
    const revision=restored.prepare('SELECT data FROM revisions WHERE project=? AND rev=?');
    assert.deepEqual(JSON.parse(revision.get(site,1).data),parent(home));
    assert.deepEqual(JSON.parse(revision.get(site,2).data),parent());
    assert.deepEqual(JSON.parse(revision.get(home,1).data),starter());
  }finally{restored.close()}
  insert(site,3,starter());
  assert.throws(()=>inspectSnapshot(file),/history/);
  db.exec('DELETE FROM revisions WHERE rev=3');
  db.prepare('UPDATE revisions SET owner=? WHERE project=?').run('2'.repeat(64),home);
  assert.throws(()=>inspectSnapshot(file),/home link/);
});
