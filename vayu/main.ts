import {Director} from './stage/director'
import {UI} from './ui/ui'
import {Engine} from '../engine/audio'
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
 world.prime()
 addEventListener('resize',size)
 document.addEventListener('visibilitychange',()=>{void engine.visibility()})
 addEventListener('pagehide',e=>{if(!e.persisted)engine.dispose()})
 const d=new Director(world)
 let clock=options.has('skip')||!test&&d.reduced?introLength:0
 const skip=()=>{clock=Math.max(clock,introLength)}
 const ui=new UI(d,engine,skip)
 let now=0,playing=false
 const times:number[]=[]
 const render=(t:number,dt=.016)=>{
   engine.telemetry.settle(dt)
   d.advance(t,dt)
   ui.paint(dt)
   world.draw()
 }
 const frame=(time:number)=>{
    const dt=now?Math.min(.06,Math.max(0,(time-now)/1000)):0
    if(test&&now)times.push(time-now)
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
 const hit=(effort:number)=>{
   engine.start()
   engine.hands.effort=effort
   engine.controls.update()
   if(effort)skip()
 }
 if(live){
   void engine.standby()
   if(test&&options.has('cue'))render(0,0)
   else play()
 }else world.test()
 if(test)Object.assign(window,{vayu:{ui,d,test:world.test.bind(world),engine,world,entry,render,times,play,pause,hit,skip,
      lens,renderer,view,player,room,bench,scene,horn,lungs,throat,air,state}})
}
void start()
