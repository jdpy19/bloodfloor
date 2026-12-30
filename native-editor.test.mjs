import test from 'node:test'
import assert from 'node:assert/strict'
import {defaults} from './domain/project.js'
import {engineeringSchema,seedEngineering,addEngineeringRow,engineeringReport} from './domain/engineering.js'
import {describe} from './domain/blood.js'
import {modelTypes,modelEdit,modelReport,seedModel,patchModel} from './domain/model.js'

function* walk(tree){
  if(typeof tree==='string')return
  yield tree
  for(const child of tree.slice(2))yield* walk(child)
}
const nodes=(name,packet)=>[...walk(JSON.parse(describe(name,packet)))]

test('BF-MODEL the native editor uses the validation schema and stable reference keys',()=>{
  const model=seedModel(defaults)
  const checks=modelReport(model).checks
  const packet={model,checks,sheets:[{code:'A101',title:'Plan'}],index:0,zoom:100}
  for(const [kind,fields] of Object.entries(modelTypes)){
    const row=model[kind][0]??{id:'NEW'}
    const view=nodes('model_view',{...packet,row,kind,saved:row.id,canImport:true})
    const inputs=view.filter(([,p])=>p.change==='edit')
    assert.deepEqual(inputs.map(([,p])=>p.arg),Object.keys(fields))
    for(const [tag,props,...options] of inputs){
      const field=fields[props.arg]
      assert.equal(props.required,!field.optional)
      if(field.type==='ref'||field.type==='enum')assert.equal(tag,'select')
      if(field.type==='enum')assert.deepEqual(options.map(([,p])=>p.value).filter(Boolean),field.items)
      if(field.type==='integer')assert.equal(props.step,'1')
      if(field.optional)assert.equal(props.placeholder,'TBD')
    }
    assert.ok(view.some(([tag,p])=>tag==='form'&&p.submit==='submit'))
  }
  const stale=nodes('model_view',{...packet,kind:'walls',active:true,stale:true,adding:true,row:{id:'NEW'}})
  assert.ok(stale.some(([,p])=>p.role==='alert'))
  assert.ok(stale.every(([,p])=>p.type!=='submit'&&p.click!=='remove'))
  assert.ok(stale.some(([,p])=>p.click==='cancel'))
  assert.throws(()=>describe('model_view',{...packet,kind:'walls',zoom:0}),/Invalid Blood/)
})

test('BF-ENGINE native worksheets isolate cases, links, units and unresolved references',()=>{
  let data=seedEngineering()
  const groups=Object.entries(engineeringSchema).map(([key,f])=>[key,f.name])
  for(const [key] of groups)if(key!=='boundary')data=addEngineeringRow(data,key)
  data.beams[0].member='M9'
  Object.assign(data.grades[0],{xA:0,yA:0,zA:0,fA:1,xB:9,yB:0,zB:0,fB:1,xC:0,yC:6,zC:0,fC:1})
  Object.assign(data.beams[0],{name:'North <case>',span:10,trib:10,b:4,h:12,dead:0,variable:0,line:0,point:125,livePoint:75})
  const report=engineeringReport(data,defaults)
  const member={id:'M9',type:'Beam',level:'L1',width:null,depth:null,length:100,count:1}
  for(const [section,name] of groups){
    const schema=engineeringSchema[section]
    const row=section==='boundary'?data.boundary:data[section][0]
    const packet={data,groups,report,section,name,fields:Object.entries(schema.fields),row,members:[],civil:schema.tab==='civil'}
    const view=nodes('engineering_view',packet)
    assert.ok(view.some(([tag,p,t])=>tag==='h3'&&t===name))
    assert.ok(view.every(([tag,p])=>tag!=='a'||p.href.startsWith('https://')&&p.rel==='noopener noreferrer'))
    assert.ok(view.some(([tag,p,t])=>tag==='summary'&&t==='Calculation method'))
    if(section==='beams'){
      assert.ok(view.some(([tag,p,t])=>tag==='option'&&p.disabled&&t==='M9 · Missing'))
      const linked=nodes('engineering_view',{...packet,members:[member]})
      assert.ok(linked.some(([tag,p,t])=>tag==='b'&&t==='M9 · Beam · L1'))
      assert.ok(!linked.some(([tag,p,t])=>tag==='option'&&t==='M9 · Missing'))
      assert.ok(linked.some(([tag,p,t])=>tag==='option'&&t==='B1 · North <case> · '+({unknown:'Incomplete',review:'Review',fail:'Conflict',pass:'Within input limit'})[report.results.B1.state]))
    }
  }
})

test('BF-ENGINE native diagrams and grid use the reported axis direction and precision',()=>{
  const rows=[[1250.125,-2.5],[6e-8,2.25]]
  assert.equal(describe('engineering_grid',rows),'vertex,easting_ft,northing_ft\r\n1,1250.125,-2.5\r\n2,6e-8,2.25')
  assert.throws(()=>describe('engineering_grid',[[1,'=1+1']]),/Invalid Blood/)
  const site={poly:[[0,0],[10,15],[20,0]],rects:[[[1,1],[2,1],[2,2],[1,2]]],valid:true}
  const xml=describe('engineering_diagram',{site,grades:[],utilities:[],easements:[{id:'E1',ax:1,ay:2,bx:3,by:4,radius:5}],selected:'E1'})
  assert.equal(xml.match(/<polygon/g).length,2)
  assert.equal(xml.match(/<line/g).length,2)
  assert.match(describe('engineering_diagram',{beam:true}),/Reaction A/)
})

test('BF-UI ruler marks and zoom steps preserve full binary64 geometry',()=>{
  const points=[[17.337,-1/3],[1e-7,51.2405]]
  for(const size of [1e-8,1.337,7/12,112.9876]){
    const marks=nodes('viewer_marks',{points,size})
    const [,path]=marks.find(([tag])=>tag==='path')
    assert.equal(path.d,'M'+points[0].join(' ')+' L'+points[1].join(' '))
    assert.equal(path.strokeWidth,String(size*.45))
    assert.equal(path.strokeDasharray,size+' '+size*.4)
    const dots=marks.filter(([tag])=>tag==='circle')
    assert.equal(dots.length,2)
    for(const [,dot] of dots){
      assert.equal(dot.r,String(size*.75))
      assert.equal(dot.strokeWidth,String(size*.25))
    }
  }
  for(let sheet=0;sheet<6;sheet++)for(const zoom of [1,1.01,2.25,3.421,12]){
    const view=nodes('viewer_view',{sheet,zoom,percent:Math.round(zoom*100),points:[[0,0],[3,4]],measuring:true,rotate:3})
    const controls=view.filter(([tag,p])=>tag==='button'&&p.click==='zoom')
    assert.deepEqual(controls.map(([,p])=>p.arg),[zoom/1.3,1,zoom*1.3,1])
    assert.equal(controls[0][1].disabled,zoom<=1)
    assert.equal(controls[2][1].disabled,zoom>=12)
    assert.equal(view.some(([,p])=>p.click==='measure'),[0,1,5].includes(sheet))
    assert.equal(view.some(([,p])=>p.click==='rotate'&&p.arg===0),sheet===4)
    assert.ok(view.some(([,p,t])=>p.className==='measuretip'&&t.includes(sheet===1?'5 ft':'0′ 5″')))
  }
  assert.throws(()=>describe('viewer_marks',{size:1,points:[[0,0],[1,null]]}),/Invalid Blood/)
  assert.throws(()=>describe('viewer_view',{sheet:6,zoom:1,points:[]}),/Invalid Blood/)
})

test('BF-TRACE filtered source identities, warnings and evidence remain visible without a release',()=>{
  const meta={jurisdiction:'Unconfirmed',profileInScope:false,unmapped:['PENDING'],notice:'Preliminary.'}
  const source={id:'SOURCE',title:'<verify>',url:'https://example.org',stages:['Design','Review'],limitations:'Local review',evidence:'Obtain confirmation'}
  const input={meta,rows:[{source,pending:1,findings:[{id:'CHECK',state:'review'}]}],stages:['Design','Review'],total:2}
  const tree=nodes('standards_view',input)
  assert.ok(tree.some(([tag,p])=>tag==='details'&&p.key==='SOURCE'))
  assert.ok(tree.some(([,p,t])=>p.role==='alert'&&t.includes('PENDING')))
  assert.ok(tree.some(([,p,t])=>p.role==='status'&&t==='1 of 2 references'))
  assert.ok(tree.some(([tag,p,t])=>tag==='p'&&t.includes('No result authorizes construction.')))
  assert.ok(tree.some(([tag,p,t])=>tag==='dd'&&t==='Design · Review'))
  assert.ok(tree.some(([tag,p,t])=>tag==='strong'&&t==='<verify>'))
  source.url='javascript:alert(1)'
  assert.throws(()=>describe('standards_view',input),/Invalid Blood/)
})

test('BF-MODEL editing composes typed fields, preserves IDs and rejects stale or implicit deletion',()=>{
  const model=seedModel(defaults),initial={kind:'walls',id:''}
  const before=JSON.stringify(model)
  assert.equal(modelEdit(model,initial,'view').saved,'W1')
  assert.equal(modelEdit(model,initial,'pick','Z3').editor.kind,'spaces')
  assert.ok(modelEdit(model,initial,'pick','UNKNOWN').ignored)
  const selected=modelEdit(model,initial,'object','W2').editor
  assert.equal(selected.id,'W2')
  const editing=modelEdit(model,selected,'edit','x','-1.125e2').editor
  assert.equal(modelEdit(model,editing,'view').row.x,'-1.125e2')
  assert.ok(modelEdit(model,editing,'pick','L1').ignored)
  assert.throws(()=>modelEdit(model,editing,'edit','id','W3'),/Invalid Blood/)
  const invalid=modelEdit(model,editing,'edit','x','12ft').editor
  assert.match(modelEdit(model,invalid,'submit').error,/Check the fields/)
  const changed=modelEdit(model,editing,'submit')
  assert.deepEqual(changed.model,patchModel(model,{collection:'walls',id:'W2',changes:{x:-112.5}}))
  assert.ok(modelEdit(changed.model,editing,'view').stale)
  assert.ok(modelEdit(changed.model,editing,'submit').ignored)
  assert.deepEqual(modelEdit(changed.model,editing,'cancel').editor,selected)
  const pending=modelEdit(model,initial,'delete').editor
  assert.ok(modelEdit(model,pending,'submit').ignored)
  assert.ok(modelEdit(changed.model,pending,'remove').ignored)
  assert.match(modelEdit(model,pending,'remove').error,/existing reference/)
  assert.equal(JSON.stringify(model),before)
})

test('BF-MODEL additions and duplicates retain explicit unknown dimensions and exact binary64 values',()=>{
  const model=seedModel(defaults)
  const group=modelEdit(model,{kind:'walls',id:''},'collection','members').editor
  let editor=modelEdit(model,group,'add').editor
  assert.equal(editor.draft.id,'M1')
  assert.equal(editor.draft.width,null)
  editor=modelEdit(model,editor,'edit','width','1.1234567890123457').editor
  const added=modelEdit(model,editor,'submit')
  assert.equal(added.model.members[0].width,1.1234567890123457)
  const copy=modelEdit(added.model,added.editor,'duplicate').editor
  assert.deepEqual(copy.draft,{...added.model.members[0],id:'M2'})
  const unknown=modelEdit(added.model,copy,'edit','width','').editor
  const complete=modelEdit(added.model,unknown,'submit')
  assert.equal(complete.model.members[1].width,null)
  const deleting=modelEdit(complete.model,complete.editor,'delete').editor
  assert.deepEqual(modelEdit(complete.model,deleting,'remove').model,added.model)
})
