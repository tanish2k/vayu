// Frame costs in the actual browser. All numbers are milliseconds.
// To avoid perturbing the baseline, enable the CDP profiler only with --cpu.
import {visit} from './look.mjs'
import {writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'

const name=process.argv[2]||'pace'
const width=Number(process.argv[3]||1680),height=Math.round(width*9/16)
const cpu=process.argv.includes('--cpu')
const n=Number(process.env.LAPS||1)
await visit(async p=>{
  const kit=await p.context().newCDPSession(p)
  if(cpu){
     await kit.send('Profiler.enable')
     await kit.send('Profiler.setSamplingInterval',{interval:400})
     await kit.send('Profiler.start')
  }
  await p.evaluate(async()=>{
    const v=window.vayu,w=v.world,a=v.engine,r=w.renderer
    await a.unlock()
    const counts=[]
    const stats={}
    const track=(object,key,label)=>{
       const original=object[key].bind(object)
       object[key]=(...args)=>{
           const b=performance.now()
           const result=original(...args)
           const us=performance.now()-b
           stats[label]=(stats[label]||0)+us
           return result
       }
    }
    const phases={
      data:[a.telemetry,'settle'],dir:[v.d,'advance'],skin:[w.player,'update'],
      air:[w.air,'update'],brass:[w.horn,'update'],pleura:[w.lungs,'update'],
      muscle:[w.lungs.diaphragm,'update'],vocal:[w.throat,'update'],
      oral:[w.oral,'update'],hud:[v.ui,'paint'],draw:[w.lens,'render'],
      qc:[w.column,'update'],anim:[w,'pose']
    }
    for(const [k,[o,f]] of Object.entries(phases))track(o,f,k)
    r.info.autoReset=false
    const draw=w.draw.bind(w),update=a.telemetry.settle.bind(a.telemetry)
    let b=performance.now(),last=b
    a.telemetry.settle=(dt)=>{
       for(const key of Object.keys(stats))stats[key]=0
       r.info.reset()
       last=b;b=performance.now()
       update(dt)
    }
    w.draw=()=>{
       draw()
       const t=performance.now()
       counts.push({b,label:v.d.part||v.d.mode,...stats,delta:b-last,total:t-b,programs:r.info.programs?.length,
          triangles:r.info.render.triangles,calls:r.info.render.calls,heap:performance.memory?.usedJSHeapSize})
    }
    window.getFrameData=()=>counts
    v.play()
  })
  const wait=ms=>p.waitForTimeout(ms)
  const tell=async f=>p.evaluate(f)
  await wait(1140)
  await p.keyboard.down('a')
  const take=async part=>{await p.selectOption('#object',part);await wait(1990)}
  for(let j=0;j<n;j++){
    await wait(2060)
    await p.locator('#inspect').click()
    await wait(1230)
    await p.locator('#airToggle').click()
    await wait(550)
    await p.keyboard.press('t')
    await take('lip')
    await take('lungs')
    await p.keyboard.up('a')
    await p.keyboard.down('Shift')
    await take('nose')
    await p.keyboard.up('Shift')
    await p.keyboard.press('t')
    await take('valve2')
    await p.keyboard.down('a')
    await p.keyboard.down('k')
    await wait(670)
    await p.keyboard.up('k')
    await p.keyboard.press('Escape')
    await wait(1890)
  }
  await p.keyboard.up('a')
  const result=await tell(()=>{
    const {engine:a}=window.vayu
    vayu.pause()
    const rows=getFrameData()
    rows[0].delta=0
    return {rows,underruns:a.timing,drops:a.telemetry.data?.drops}
  })
  if(cpu){
    const {profile}=await kit.send('Profiler.stop')
    writeFileSync('build/vayu/'+name+'.cpuprofile',JSON.stringify(profile))
    const hot=profile.nodes.slice().sort((a,b)=>b.hitCount-a.hitCount)
    for(const row of hot.slice(0,26)){
       const q=row.callFrame
       console.log(row.hitCount,q.functionName,q.lineNumber,q.columnNumber)
    }
  }
  const {rows,underruns,drops}=result
  const path='build/vayu/'+name+'.json'
  writeFileSync(path,JSON.stringify(result))
  console.log(path,width,height,rows.length,'frames',underruns.length,'gaps',drops,'drops')
  const core=rows.slice(12)
  const q=(r,k,f)=>r.map(o=>o[k]).sort((a,b)=>a-b)[Math.min(r.length-1,Math.trunc(r.length*f))]||0
  const nums=(r,keys,f)=>keys.map(k=>q(r,k,f).toFixed(1).padStart(k.length+2)).join(' ')
  const keys=['delta','total','skin','air','pleura','vocal','oral','hud','draw','programs']
  console.log('Frame            ',keys.map(k=>'  '+k).join(' '))
  for(const label of ['all',...new Set(core.map(f=>f.label))]){
     const r=core.filter(f=>label==='all'||f.label===label)
     const fps=1000*r.length/r.reduce((a,b)=>a+b.delta,0)
     console.log(label.padEnd(8),fps.toFixed(1),'p50',nums(r,keys,.5))
     console.log((r.length+' frames').padEnd(13),'p95',nums(r,keys,.95))
  }
  const big=core.filter(r=>r.delta>43)
  console.log('Above 43 ms',big.length,'p99 gap',q(core,'delta',.99).toFixed(1))
  for(const r of big.slice(0,14)){
     const z=core[core.indexOf(r)-1]||r
     console.log(r.label.padEnd(7),Math.round(r.b),r.delta.toFixed(1),'prev',nums([z],keys,.5))
  }
  assert.equal(underruns.length,0)
  assert.ok(core.length>120&&!drops)
},{width,height,query:'test&live&cue&skip'})
