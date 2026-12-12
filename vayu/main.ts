import {Engine} from './performance/audio'
import {World,introLength,entry,framing} from './stage/world'
import {V,clamp} from './stage/space'
const canvas=document.querySelector<HTMLCanvasElement>('#stage')!
const options=new URLSearchParams(location.search)
const test=options.has('test'),live=options.has('live')||!test
async function start(){
 const engine=new Engine()
 const state=engine.state
 const world=new World(canvas,state,test)
 await world.setup()
 const {lens,renderer,view,player,room,bench,scene,horn,lungs,throat,air}=world
 let scale=test?1:Math.min(devicePixelRatio,Math.sqrt(2360000/(innerWidth*innerHeight)))
 const size=()=>world.size(innerWidth,innerHeight,scale)
 size()
 addEventListener('resize',size)
 document.addEventListener('visibilitychange',()=>{void engine.visibility()})
 addEventListener('pagehide',e=>{if(!e.persisted)engine.dispose()})
 let clock=options.has('skip')?introLength:0
 let now=0,playing=false
 const times:number[]=[]
 const render=(t:number,dt=.016)=>{
   engine.telemetry.settle(dt)
   const x=entry(t,view.aspect)
   state.lift=x.lift;state.time=t
   lens.finish.uniforms.fade.value=x.fade
   world.pose(dt)
   world.aim(x.view)
   world.draw()
 }
 const frame=(time:number)=>{
    const dt=now?Math.min(.06,Math.max(0,(time-now)/1000)):0
    if(now)times.push(time-now)
    now=time
    clock+=dt
    render(clock,dt)
    if(times.length>1440)times.shift()
    if(playing)requestAnimationFrame(frame)
 }
 const play=()=>{
   if(!playing){playing=true;now=0;requestAnimationFrame(frame)}
 }
 const pause=()=>{playing=false}
 const skip=()=>{clock=Math.max(clock,introLength)}
 const hit=(effort:number)=>{
     engine.start()
     engine.hands.effort=effort
     engine.controls.update()
     if(effort)skip()
 }
 addEventListener('keydown',e=>{
    if(e.repeat)return
    const h=engine.hands
    const i=['KeyJ','KeyK','KeyL'].indexOf(e.code)
    if(i>=0)h.valves[i]=1
    else if(e.key==='Shift')h.inhale=1
    else if(e.code==='Space')h.seal=1
    else if(e.code==='KeyT'){engine.slow(!state.slow);return}
    else if(e.key==='Escape'){engine.stop();return}
    else return
    e.preventDefault();engine.start();engine.controls.update()
 })
 addEventListener('keyup',e=>{
    const h=engine.hands
    const i=['KeyJ','KeyK','KeyL'].indexOf(e.code)
    if(i>=0)h.valves[i]=0
    else if(e.key==='Shift')h.inhale=0
    else if(e.code==='Space')h.seal=0
    else return
    engine.controls.update()
 })
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);hit(.52)}
 canvas.onlostpointercapture=()=>hit(0)
 addEventListener('blur',()=>engine.stop())
 if(live){
   void engine.standby()
   play()
 }else world.test()
 if(test)Object.assign(window,{vayu:{test:world.test.bind(world),engine,world,entry,render,times,play,pause,hit,skip,
      lens,renderer,view,player,room,bench,scene,horn,lungs,throat,air,state}})
}
void start()
