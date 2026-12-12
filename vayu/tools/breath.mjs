// Exercise the live browser, including the moving picking surface.
import {visit} from './look.mjs'
import {renameSync,writeFileSync} from 'node:fs'
import assert from 'node:assert/strict'
import {resolve} from 'node:path'

const label=process.argv[2]||'breathing'
const webm=process.argv.includes('--video')
const width=1280,height=720
const file=resolve('build/vayu/'+label)
let video
await visit(async(p,shot)=>{
    if(webm)video=await p.video().path()
    const wait=ms=>p.waitForTimeout(ms)
    const mouse=(x,y)=>p.mouse.move(x*width,y*height)
    const test=async part=>{
       await p.selectOption('#object',part)
       await p.waitForFunction(k=>window.vayu.d.part===k,part)
       await wait(1050)
    }
    // A crossed arm keeps its surface in the playing view. Only an
    // intentional hover or the corresponding inspection opens the view.
    const focus=()=>p.evaluate(()=>window.vayu.world.coat.uniforms.reveal.value)
    await p.waitForFunction(()=>window.vayu.d.entered)
    await mouse(.827,.611)
    await wait(220)
    assert.ok(await focus()<.01)
    await shot(label+'-perform')
    await mouse(.204,.752)
    await p.waitForFunction(()=>window.vayu.world.coat.uniforms.reveal.value>.77)
    assert.ok(await focus()<.83)
    await shot(label+'-breath')
    await mouse(.827,.611)
    await p.waitForFunction(()=>window.vayu.world.coat.uniforms.reveal.value<.01)
    await p.locator('#inspect').click()
    await test('lungs')
    assert.ok(await focus()>.97)
    // A label must correspond to an outward visible patch. Search in
    // screen space. Find each patch away from a shared boundary.
    const locations=await p.evaluate(()=>{
        const d=window.vayu.d
        const table=new Map()
        for(let y=.24;y<.795;y+=.046){
          for(let x=.315;x<.695;x+=.034){
             const k=d.point(x*innerWidth,y*innerHeight)?.lobe
             if(k){
                if(!table.has(k))table.set(k,[])
                table.get(k).push([x,y])
             }
          }
        }
        const centres={}
        for(const [k,list] of table){
          const avg=list.reduce((a,p)=>[a[0]+p[0]/list.length,a[1]+p[1]/list.length],[0,0])
          const cost=q=>(q[0]-avg[0])**2+(q[1]-avg[1])**2
          centres[k]=list.sort((a,b)=>cost(a)-cost(b))[0]
        }
        return centres
    })
    console.log('Lobes',JSON.stringify(locations))
    const labels=['','Right upper','Right middle','Right lower','Left upper','Left lower']
    for(let i=1;i<=5;i++){
       assert(locations[i],'lobe '+i+' hidden')
       await mouse(...locations[i])
       await wait(290)
       const caption=await p.locator('#tooltip').innerText()
       assert.equal(caption,labels[i]+' lobe')
       if(i===2)await shot(label+'-middle')
    }
    await mouse(.82,.38)
    await p.evaluate(()=>{
        const w=window.vayu.world
        window.motion=[]
        let frame=0
        const next=()=>{
           const a=w.lungs.shell.geometry.attributes.position
           const s=w.state,v=w.lungs.motion
           const n=w.lungs.diaphragm.mesh.geometry.attributes.position
           const at=w.lungs.rest
           const points=[0,0,0,0]
           for(let i=0;i<a.count;i+=5){
             points[0]=Math.max(points[0],a.getY(i))
             points[1]=Math.max(points[1],-a.getX(i))
             points[2]=Math.max(points[2],a.getX(i))
             points[3]=Math.max(points[3],at.getY(i)-a.getY(i))
           }
           window.motion.push({time:performance.now(),gas:s.thorax,fill:s.fill,p:s.alveolar,hz:s.frequency,
              capacity:s.capacity,total:v.total,diaphragm:n.getY((n.count-1)/2),points})
           window.motionFrame=requestAnimationFrame(next)
        }
        next()
    })
    const key=p.keyboard
    await key.down('Shift');await wait(1100);await key.up('Shift')
    await wait(90)
    await shot(label+'-full')
    await key.down('a')
    await wait(2720)
    await shot(label+'-sounding')
    await test('diaphragm')
    await wait(1120)
    await shot(label+'-base')
    await key.up('a')
    await key.down('Shift');await wait(720);await key.up('Shift')
    await wait(620)
    const motion=await p.evaluate(()=>{
       cancelAnimationFrame(window.motionFrame)
       return window.motion
    })
    const low=motion.reduce((a,b)=>a.gas<b.gas?a:b),high=motion.reduce((a,b)=>a.gas>b.gas?a:b)
    const span=motion.at(-1).time-motion[0].time
    const fps=1000*(motion.length-1)/span
    const frames=motion.filter(x=>x.hz>30)
    const totalError=Math.max(...motion.map(k=>Math.abs(k.total-k.gas-1.02)))
    const result={fps,low,high,totalError,voiced:frames.length,locations}
    writeFileSync(file+'.json',JSON.stringify({result,motion}))
    console.log('Breath',low.gas.toFixed(2),high.gas.toFixed(2),'L, descent',
       (low.diaphragm-high.diaphragm).toFixed(1),'mm,',frames.length,'sounding frames,',fps.toFixed(1),'fps')
    assert.ok(high.gas-low.gas>.52)
    assert.ok(low.diaphragm-high.diaphragm>3.5)
    assert.ok(high.points[1]>low.points[1]&&high.points[2]>low.points[2])
    assert.ok(Math.abs(high.points[0]-low.points[0])<1)
    assert.ok(totalError<1.e-4)
    assert.ok(frames.length>=5)
    await key.press('Escape')
},{width,height,query:'test&skip&live',video:webm})
if(video)renameSync(video,file+'.webm')
