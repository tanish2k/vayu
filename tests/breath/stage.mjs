// Drive the actual stage and worklet, including a muted hand performance.
// Use a fresh browser profile so no personal takes are read or modified.
import {readFileSync} from 'node:fs'
import {resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import assert from 'node:assert/strict'
import {wave,readScore,storeScore,echo,echoes,mutes,fourths,studies} from '../../build/vayu/sound.mjs'
process.env.VAYU_URL??=pathToFileURL(resolve('build/breath/Vayu.html')).href
const {visit}=await import('../../vayu/tools/look.mjs')
const module=new WebAssembly.Module(readFileSync('build/inserts/performer.wasm'))
const pictures=process.argv.includes('--shots')
const samples=process.argv.includes('--samples')
const view=async p=>p.evaluate(()=>{
  const {engine:e,horn,d}=vayu
  for(let i=0;i<26;i++)vayu.render(43+i*.04,.04)
  return {mode:d.mode,title:e.replay?.title,fit:e.bell,hz:e.state.frequency,
    failed:e.failed,underruns:e.timing.length,time:e.elapsed/48000,
    visible:horn.root.children.filter(m=>m.name.endsWith(' mute')&&m.visible).map(m=>m.name)}
})
const noDrop=v=>{assert.ok(!v.failed);assert.equal(v.underruns,0)}
async function download(p,action){
 const [event]=await Promise.all([p.waitForEvent('download'),action()])
 const bytes=readFileSync(await event.path())
 await event.delete()
 return bytes
}
async function capture(p){
 await p.evaluate(()=>{
    const e=vayu.engine
    e.level(1)
    const parts=window.listening=[]
    e.onSamples=samples=>{
       const pcm=new Uint8Array(samples.length*3)
       let j=0
       for(const x of samples){
          const s=Math.round(Math.max(-1,Math.min(1,x))*8388607)
          pcm[j++]=s;pcm[j++]=s>>8;pcm[j++]=s>>16
       }
       parts.push(pcm)
    }
    e.send({type:'listen',value:true})
 })
}
async function monitor(p,reference){
 const source=await download(p,()=>p.evaluate(async()=>{
    const e=vayu.engine
    if(e.context.sampleRate!==48000)throw Error('Comparison requires a 48 kHz context')
    e.send({type:'listen',value:false})
    await new Promise(resolve=>setTimeout(resolve,220))
    const a=document.createElement('a')
    a.download='monitor.pcm'
    a.href=URL.createObjectURL(new Blob(window.listening))
    a.click()
    window.listening=[]
 }))
 const pcm=reference.subarray(44)
 // Align on a sounding passage shared by the short notes and the
 // seven-note exercises. Compare the full take, including its tail.
 const pivot=60000*6
 const start=source.indexOf(pcm.subarray(pivot,pivot+1536))-pivot
 assert.ok(start>=0&&start%6===0,'missing matching worklet audio')
 assert.ok(source.subarray(start,start+pcm.length).equals(pcm),'live and offline frames differ')
 console.log('Worklet and independent 24-bit render match',pcm.length/6,'stereo frames')
}
const playAt=(p,seconds)=>p.waitForFunction(t=>vayu.engine.ready&&vayu.engine.elapsed>48000*t&&vayu.engine.replay&&!vayu.engine.paused,seconds)
const stopAnimation=p=>p.evaluate(()=>{vayu.pause();for(let i=0;i<18;i++)vayu.render(32+i*.04,.04)})
async function exercise(p,shot){
 const click=id=>p.locator('#'+id).click()
 await stopAnimation(p)
 await p.waitForSelector('#breathPanel')
 if(pictures)await shot('breath-choices')
 for(const n of echoes){
   await p.click('[data-echo="'+n+'"]')
   assert.equal(await p.textContent('#breathTitle'),echo(n).title)
   const target=await p.getAttribute('#toComparison','href')
   if(await p.isVisible('#toComparison'))assert.ok(target.endsWith(n===65?'study/65':'demo/'+n))
   else assert.equal(target,'')
   await click('editBreath')
 }
 await p.click('[data-bell="harmon"]')
 await click('toFourths')
 assert.ok(await p.isVisible('#echoInfo'))
 assert.match(await p.locator('#breathTitle').textContent(),/Harmon · Rising fourths/)
 await click('editBreath')
 assert.equal(await p.getAttribute('[data-bell="harmon"]','aria-pressed'),'true')
 await p.selectOption('#breathAttack','air')
 await p.selectOption('#breathPitch','74')
 await capture(p)
 await click('playBreath')
 await playAt(p,2.0)
 const v=await view(p)
 await p.waitForFunction(()=>vayu.world.column.radiation.field.id===7)
 noDrop(v)
 assert.equal(v.mode,'replay')
 assert.equal(v.fit,'harmon')
 assert.deepEqual(v.visible,['harmon mute'])
 assert.match(await p.locator('#songPart').textContent(),/Air first · Adjusted/)
 if(pictures)await shot('breath-harmon')
 const score=readScore(await p.evaluate(()=>JSON.stringify({format:'sotto.wind.1',...vayu.engine.replay})))
 const wav=await download(p,()=>click('print'))
 assert.ok(wav.equals(Buffer.from(wave(module,score))),'browser export differs from gesture render')
 await p.waitForFunction(()=>!vayu.engine.replay)
 await monitor(p,wav)
 await click('more')
 const file=await download(p,()=>click('saveScore'))
 assert.deepEqual(readScore(file.toString()),score)
 await click('changeBreath')
 await p.click('[data-bell="cup"]')
 await p.selectOption('#breathAttack','bloom')
 await p.uncheck('#compensate')
 await click('playBreath')
 await playAt(p,1.72)
 await click('listen')
 await p.waitForFunction(()=>vayu.engine.paused)
 const cup=await view(p)
 await p.waitForFunction(()=>vayu.world.column.radiation.field.id===6)
 noDrop(cup)
 assert.equal(cup.fit,'cup')
 assert.deepEqual(cup.visible,['cup mute'])
 assert.match(await p.locator('#songPart').textContent(),/Late swell · Same effort/)
 if(pictures)await shot('breath-cup')
 await click('listen')
 await playAt(p,2.15)
 await click('changeBreath')
 await p.click('[data-bell="straight"]')
 await click('fitBell')
 await p.waitForFunction(()=>vayu.engine.bell==='straight'&&!vayu.engine.replay)
 const manual=await view(p)
 await p.waitForFunction(()=>vayu.world.column.radiation.field.id===5)
 assert.equal(manual.mode,'play')
 assert.deepEqual(manual.visible,['straight mute'])
 await click('capture')
 await p.waitForFunction(()=>vayu.engine.recording)
 await p.evaluate(()=>vayu.hit(.48))
 await p.waitForFunction(()=>vayu.engine.state.frequency>150)
 const playing=await view(p)
 noDrop(playing)
 assert.equal(playing.fit,'straight')
 if(pictures)await shot('breath-manual')
 await p.keyboard.down('j')
 await p.waitForTimeout(285)
 await p.keyboard.up('j')
 await p.evaluate(()=>vayu.hit(0))
 await click('capture')
 await p.waitForFunction(()=>vayu.engine.last?.mute==='straight')
 const tape=readScore(await p.evaluate(()=>JSON.stringify({format:'sotto.wind.1',...vayu.engine.last})))
 assert.ok(tape.recital&&tape.moves.length>=3)
 // This context starts with no databases. The experiment should never
 // create or open the release library, even in a standalone HTML file.
 if(!process.env.WEBKIT||process.env.VAYU_URL.startsWith('http')){
   await p.waitForFunction(async()=> (await vayu.ui.replay.store.list()).some(t=>t.score.mute==='straight'))
   const databases=await p.evaluate(async()=>indexedDB.databases?(await indexedDB.databases()).map(d=>d.name):null)
   if(databases){
      assert.ok(databases.includes('vayu-one-breath'))
      assert.ok(!databases.includes('vayu-replay'))
   }
 }
 console.log('Muted live take retained',tape.mute,tape.duration,'frames')
 await click('changeBreath')
 await p.click('[data-bell="open"]')
 await click('fitBell')
 assert.deepEqual((await view(p)).visible,[])
 assert.equal(await p.evaluate(()=>vayu.world.column.radiation.field.id),1)
 await click('replay')
 await click('listen')
 await playAt(p,.16)
 assert.equal(await p.evaluate(()=>vayu.engine.replay?.mute),'straight')
 await click('playlist')
 await click('track0')
 await playAt(p,.31)
 const song=await view(p)
 noDrop(song)
 assert.deepEqual(song.visible,[])
 assert.equal(song.title,'The Light Upstairs')
 await click('playlist')
 await click('track1')
 await playAt(p,.27)
 const other=await view(p)
 noDrop(other)
 assert.deepEqual(other.visible,[])
 assert.equal(other.title,'Salt Meridian')
 await click('play')
 await click('playlist')
 await click('toBreath')
 await p.click('[data-bell="cup"]')
 for(const [width,height] of [[390,844],[320,600],[844,390]]){
   await p.setViewportSize({width,height})
   await p.evaluate(()=>vayu.render(48,.04))
   const box=await p.evaluate(()=>{
     const d=document.getElementById('programme'),r=d.getBoundingClientRect()
     return [r.left,r.right,innerWidth,d.scrollWidth,d.clientWidth,r.top,r.bottom,innerHeight]
   })
   assert.ok(box[0]>=0&&box[1]<=box[2]+1&&box[3]<=box[4]+1&&box[5]>=0&&box[6]<=box[7]+1,'Breath panel overflow '+box.join('/'))
   if(pictures)await shot('breath-width-'+width)
 }
 console.log('Manual control, return to playlist and phone bounds verified')
 await click('leaveBreath')
 await p.setViewportSize({width:1080,height:760})
 await click('replay')
 const original=storeScore(studies[0]())
 await p.setInputFiles('#readScore',{name:'release.sotto.json',mimeType:'application/json',buffer:Buffer.from(original)})
 await p.waitForFunction(title=>Number(document.getElementById('take').value)>0&&
    document.getElementById('title').textContent===title,readScore(original).title)
 await click('listen')
 await playAt(p,.36)
 const reopened=await p.evaluate(()=>JSON.stringify({format:'sotto.wind.1',...vayu.engine.replay}))
 assert.deepEqual(readScore(reopened),readScore(original))
 noDrop(await view(p))
 console.log('Reopened the original first study as an independent take')
}
async function section(p,shot,mute){
 const id=mutes.indexOf(mute)+5
 await p.evaluate(()=>vayu.play())
 await p.click('#inspect')
 await p.selectOption('#object','bell')
 await p.click('#airToggle')
 await p.waitForFunction(id=>{
   const {d,world:w,engine}=vayu
   const {field,mesh}=w.column.radiation
   return d.meridian>.97&&field.id===id&&mesh.visible&&field.valid&&
     engine.elapsed>48000*1.16&&Math.abs(field.disk().pressure)>.001
 },id)
 await p.keyboard.press('t')
 await p.waitForFunction(()=>vayu.world.column.radiation.arrows.visible&&vayu.state.ringing?.length===96)
 const measured=await p.evaluate(()=>{
    const {world:w,engine}=vayu
    const {field}=w.column.radiation
    return {out:field.far,max:document.getElementById('station').max,
      point:field.at(0,6),rays:w.column.root.children.filter(o=>o.name==='Radiation').length,
      failed:engine.failed,underruns:engine.timing.length}
 })
 noDrop(measured)
 assert.equal(measured.out,110)
 assert.equal(measured.max,'110')
 assert.equal(measured.rays,1)
 assert.ok(measured.point&&Number.isFinite(measured.point.pressure))
 if(pictures)await shot('flow-'+mute)
 // A slider in the metal must show a missing measurement, never zero.
 const setRadius=r=>p.evaluate(r=>{
    const slider=document.getElementById('radial')
    slider.value=String(r/vayu.world.column.radiation.field.radius(0))
    slider.dispatchEvent(new Event('input'))
 },r)
 await setRadius(mute==='harmon'?36:24)
 await p.waitForFunction(()=>document.getElementById('trip').textContent==='Mute wall')
 assert.equal(await p.getAttribute('#traceLevel','d'),'')
 await setRadius(6)
 await p.waitForFunction(()=>document.getElementById('traceLevel').getAttribute('d').length>100)
 assert.notEqual(await p.textContent('#rms'),'—')
 console.log(mute,'pressure, speed arrows and solid masks verified, grid ends at',measured.out,'mm')
}
// Hosted editions load the selected acoustic field in the background.
// Interfere with those requests without touching the live audio stream.
if(process.env.VAYU_URL.startsWith('http'))await visit(async p=>{
 const errs=[]
 p.on('pageerror',e=>errs.push(String(e)))
 let finish
 const cup=/field-cup-.*\.bin$/
 const withheld=p.waitForRequest(cup)
 let requests=0
 const harmon=/field-harmon-.*\.bin$/
 p.on('request',r=>{if(harmon.test(r.url()))requests++})
 const released=new Promise(resolve=>finish=resolve)
 const field=()=>p.evaluate(()=>({fit:vayu.engine.bell,field:vayu.world.column.radiation.field.id,drop:vayu.engine.timing.length,
      related:vayu.world.column.root.children.filter(c=>c.name==='Radiation').length,failed:vayu.engine.failed}))
 const set=async mute=>{
   if(!await p.isVisible('#breathPanel'))await p.click('#changeBreath')
   await p.click('[data-bell="'+mute+'"]')
   await p.click('#playBreath')
   await p.waitForFunction(m=>vayu.engine.bell===m&&vayu.engine.elapsed>48000*.52,mute)
 }
 await p.waitForSelector('#breathPanel')
 await p.route(cup,async r=>{
   await released
   await r.continue()
 },{times:1})
 await set('cup')
 await withheld
 assert.equal((await field()).field,1)
 await set('straight')
 await p.waitForFunction(()=>vayu.world.column.radiation.field.id===5)
 const arrived=p.waitForResponse(cup)
 finish()
 await (await arrived).finished()
 await p.waitForFunction(()=>vayu.engine.elapsed>48000*2.4)
 const late=await field()
 assert.equal(late.field,5)
 assert.equal(late.drop,0)
 assert.equal(late.fit,'straight')
 assert.equal(late.related,1)
 console.log('Withheld cup field arrived during straight playback, displayed field remained correct')
 await p.route(harmon,r=>r.abort(),{times:1})
 await set('harmon')
 await p.waitForFunction(()=>document.getElementById('notice').textContent.includes('unavailable'))
 await p.waitForFunction(()=>vayu.engine.state.frequency>200)
 const missing=await field()
 assert.equal(missing.drop,0)
 assert.equal(missing.fit,'harmon')
 assert.ok(!missing.failed)
 assert.equal(requests,1)
 console.log('Unavailable field did not interrupt sound')
 // Reselect the exact same mute, even during the previous breath.
 await set('harmon')
 await p.waitForFunction(()=>vayu.world.column.radiation.field.id===7,null,{timeout:5000})
 assert.equal(requests,2)
 await set('cup')
 await p.waitForFunction(()=>vayu.world.column.radiation.field.id===6)
 assert.equal((await field()).drop,0)
 assert.deepEqual(errs,[])
 console.log('Reselecting the same mute recovered its field')
},{query:'test&live&skip#breath',width:940,height:736,errors:false})

const inspectOnly=process.argv.includes('--section')
if(!inspectOnly&&!process.argv.includes('--echo'))await visit(exercise,{width:1280,height:800,query:'test&live&skip#breath'})
for(const n of inspectOnly?mutes:[...echoes,...mutes]){
 const id=typeof n==='number'?'echo-'+n:'fourths-'+n
 await visit(async (p,shot)=>{
   await stopAnimation(p)
   await p.waitForSelector('#echoInfo')
   if(pictures)await shot('breath-'+id)
   if(samples)await capture(p)
   await p.click('#playBreath')
   await playAt(p,.5)
   const score=await p.evaluate(()=>JSON.stringify({format:'sotto.wind.1',...vayu.engine.replay}))
   const expected=typeof n==='number'?echo(n):fourths(n)
   assert.deepEqual(readScore(score),readScore(storeScore(expected)))
   const current=await view(p)
   noDrop(current)
   assert.equal(current.fit,expected.mute)
   await p.click('#changeBreath')
   assert.ok(await p.isVisible('#echoInfo'))
   const target=typeof n==='string'?'fourths/'+n:n===65?'study/65':'demo/'+n
   if(await p.isVisible('#toComparison')){
      assert.ok((await p.getAttribute('#toComparison','href')).endsWith('#compare/'+target))
   }
   await p.click('#leaveBreath')
   if(expected.mute){
      assert.deepEqual(current.visible,[expected.mute+' mute'])
      await section(p,shot,expected.mute)
   }
   if(samples){
      await p.waitForFunction(()=>!vayu.engine.replay)
      await monitor(p,Buffer.from(wave(module,expected)))
      noDrop(await view(p))
   }
   console.log('Live reconstruction matches its comparison score',n)
 },{width:1050,height:730,query:'test&live&skip#'+id})
}
