// Attribute graphics regressions on a single warmed-up tab.
import {visit} from './look.mjs'
import assert from 'node:assert/strict'
const width=+(process.argv[2]||1680)
await visit(async p=>{
  await p.evaluate(async()=>{
    const {world:w,engine:a}=vayu
    const gl=w.renderer.getContext()
    const ext=gl.getExtension('WEBGL_debug_renderer_info')
    if(ext)console.log('GPU',gl.getParameter(ext.UNMASKED_RENDERER_WEBGL))
    await a.unlock()
    vayu.hit(.54)
    vayu.play()
    const q=(x,p)=>x.slice().sort((a,b)=>a-b)[Math.trunc((x.length-1)*p)]
    const quant=v=>[q(v,.5),q(v,.95)].map(t=>t.toFixed(1)).join('/')
    const data=[]
    for(const [obj,k] of [[w,'pose'],[w.player,'update'],[w.lens,'render'],[w.column.radiation,'update']]){
        if(!obj)continue
        const fn=obj[k].bind(obj),id=data.length
        data.push([])
        obj[k]=(...x)=>{
           const now=performance.now()
           const out=fn(...x)
           data[id].push(performance.now()-now)
           return out
        }
    }
    const start=performance.now()
    window.runCase=async(label,n=71)=>{
       const v=[]
       let t=performance.now()
       for(let j=-10;j<n;j++){
          await new Promise(requestAnimationFrame)
          const next=performance.now()
          if(j>=0)v.push(next-t)
          if(j===-1)for(const a of data)a.length=0
          t=next
       }
       console.log(label,(1000*n/v.reduce((a,b)=>a+b)).toFixed(1),'fps, median/p95 ms for frame, pose, skin, render, field',quant(v),...data.map(quant))
    }
  })
  await p.waitForTimeout(760)
  await p.evaluate(async()=>{
      const w=vayu.world
      await runCase('Reference')
      const near=w.column.radiation
      const render=w.draw.bind(w)
      if(near){
         w.draw=()=>{near.mesh.visible=false;render()}
         await runCase('No near field')
         w.draw=render
      }
      const body=w.player.skin
      w.draw=()=>{body.visible=false;render()}
      await runCase('No glass')
      w.draw=render
      const a=w.lens.gas.field.uniforms.energy.value
      w.size(innerWidth,innerHeight,.8)
      await runCase('80%')
      w.size(innerWidth,innerHeight,.65)
      await runCase('65%')
      w.size(innerWidth,innerHeight,1)
      await runCase('Restored')
      vayu.pause()
  })
  const faults=await p.evaluate(()=>[vayu.engine.timing.length,vayu.engine.telemetry.data?.drops])
  assert.deepEqual(faults,[0,0])
},{width,height:Math.round(width*9/16),query:'test&skip'})
