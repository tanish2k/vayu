import test from 'node:test'
import assert from 'node:assert/strict'
import {build} from 'esbuild'

const js=(await build({entryPoints:['vayu/usage/meter.ts'],bundle:true,format:'esm',write:false})).outputFiles[0].text
const {Meter}=await import('data:text/javascript;base64,'+Buffer.from(js).toString('base64'))
function run(shown=true){
 const events=[]
 const meter=new Meter((name,data)=>events.push({name,...data}),shown,0)
 const find=name=>events.filter(e=>e.name==='Vayu '+name)
 return {meter,find}
}

test('Hidden intervals and repeated exit events do not count. Idle time ends engagement.',()=>{
 const {meter:m,find}=run()
 m.visibility(40000,false)
 m.visibility(40001,false)
 m.flush(60000)
 m.visibility(90000,true)
 m.attend(115000)
 m.flush(135000)
 assert.deepEqual(find('time').map(e=>[e.visible_s,e.active_s]),[[40,30],[45,45]])
})

test('First pitch and note starts use live transitions. Periodic flush does not retrigger.',()=>{
 const {meter:m,find}=run()
 m.sample(54000,true,false)
 m.flush(60000)
 m.attend(65000) // Opening Inspect is an interaction.
 m.sample(65000,true,true)
 m.sample(68000,false,true)
 m.sample(69000,true,false)
 m.flush(72000)
 assert.deepEqual(find('first note'),[{name:'Vayu first note',after_s:54}])
 assert.deepEqual(find('time').map(e=>[e.notes,e.playing_s,e.inspect_s]),[[1,6,0],[1,11,4]])
})

test('Pause, resume, tab changes, replay restart and natural ends use distinct intervals.',()=>{
 const {meter:m,find}=run()
 const sample=(t,on,id=1)=>m.sample(t*1000,false,false,'Salt Meridian',id,on)
 sample(1,false)
 sample(2,true)
 sample(6,false)
 sample(9,true)
 m.visibility(12000,false)
 m.visibility(20000,true)
 sample(20,true)
 m.end(22000)
 sample(23,true,2)
 sample(26,false,2)
 m.flush(30000)
 assert.deepEqual(find('track time').map(e=>e.seconds),[7,5])
 assert.deepEqual(find('time').map(e=>e.listening_s),[7,5])
 assert.equal(find('track start').length,2)
 assert.equal(find('track end').length,1)
 assert.equal(find('first note').length,0)
})

test('Initial background time does not start the playing clock.',()=>{
 const {meter:m,find}=run(false)
 m.sample(1000,false,false,'Other replay',1,true)
 m.flush(60000)
 assert.equal(find('time').length,0)
 assert.equal(find('track start').length,0)
 m.visibility(65000,true)
 m.sample(69000,true,false)
 m.visibility(72000,false)
 assert.equal(find('first note')[0].after_s,4)
 assert.equal(find('time')[0].playing_s,3)
})
