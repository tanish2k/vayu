import {Director} from './stage/director'
import {UI} from './ui/ui'
import {Engine} from '../engine/audio'
import {World,introLength,entry,framing} from './stage/world'
import {Inserts} from './stage/inserts'
import {V,clamp} from './stage/space'
const canvas=document.querySelector<HTMLCanvasElement>('#stage')!
const options=new URLSearchParams(location.search)
const test=options.has('test'),live=options.has('live')||!test
const curtain=window.intake
// With a second WebGL context, some drivers keep the asynchronous
// completion flag low even after linking. Enqueue all programs together,
// allow parallel compilation, then check the link result directly.
// Polling is bounded. A bad program must never show a ready instrument.
async function prepare(world:World){
 const {renderer,view,scene,lens,lungs}=world
 for(const group of [scene,lens.glass,lungs.front])renderer.compile(group,view)
 const gl=renderer.getContext()
 const ext=gl.getExtension('KHR_parallel_shader_compile')
 const queue=(renderer.info.programs??[]).map(v=>v.program as WebGLProgram)
 const until=performance.now()+620
 gl.flush()
 let pending=queue.length
 while(ext&&pending&&performance.now()<until){
    await curtain.next()
    if(gl.isContextLost())throw Error('Graphics context lost during startup')
    pending=0
    for(const p of queue)if(!gl.getProgramParameter(p,ext.COMPLETION_STATUS_KHR))pending++
    curtain.stage(.84+.043*(1-pending/queue.length),'Focusing the light')
 }
 if(pending){
    curtain.stage(.885,'Checking the light')
    await curtain.next()
 }
 for(const p of queue){
   if(!gl.getProgramParameter(p,gl.LINK_STATUS)){
      throw Error(gl.getProgramInfoLog(p)||'Could not link the graphics program')
   }
 }
}
async function start(){
 curtain.stage(.62,'Preparing the breath')
 await curtain.next()
 const engine=new Engine(undefined,VAYU_BREATH)
 const state=engine.state
 const world=new World(canvas,state,test)
 const quiet=live?engine.standby():Promise.resolve()
 await world.setup(curtain.stage)
 await curtain.next()
 const {lens,renderer,view,player,room,bench,scene,horn,lungs,throat,air}=world
 let scale=test?1:Math.min(devicePixelRatio,Math.sqrt(2360000/(innerWidth*innerHeight)))
 const size=()=>world.size(innerWidth,innerHeight,scale)
 size()
 await prepare(world)
 curtain.stage(.89,'Polishing the brass')
 await curtain.next()
 world.prime()
 curtain.stage(.95,'Lighting the room')
 await curtain.next()
 addEventListener('resize',size)
 document.addEventListener('visibilitychange',()=>{void engine.visibility()})
 addEventListener('pagehide',e=>{if(!e.persisted)engine.dispose()})
 const d=new Director(world)
 let clock=options.has('skip')||!test&&d.reduced?introLength:0
 const skip=()=>{clock=Math.max(clock,introLength)}
 const ui=new UI(d,engine,skip)
 const inserts=VAYU_BREATH?new Inserts(horn,world.column,message=>ui.show(message)):undefined
 let now=0,playing=false
 const times:number[]=[]
 const render=(t:number,dt=.016)=>{
   engine.telemetry.settle(dt)
   if(inserts){
     inserts.seat(engine.bell,engine.takeEpoch)
     d.extended=!!engine.bell
   }
   d.advance(t,dt)
   ui.paint(dt)
   world.draw()
 }
 const frame=(time:number)=>{
    const dt=now?Math.min(.06,Math.max(0,(time-now)/1000)):0
    if(test&&now)times.push(time-now)
    now=time
    if(!ui.book.open){
      clock+=dt
      render(clock,dt)
    }
    window.vayuUsage?.frame(engine,d,ui)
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
 await quiet
 await Promise.all([document.fonts.load('400 16px Manrope'),document.fonts.load('400 16px Plex'),document.fonts.ready])
 if(!test||options.has('loader')){
    render(clock,0)
    await curtain.next()
 }
 await curtain.finish()
 window.vayuUsage?.ready()
 ui.book.init()
 if(location.hash==='#playlist'){skip();ui.replay.playlist.open()}
 if(VAYU_BREATH&&((VAYU_PORTAL&&!location.hash)||/^#(?:breath|echo-(?:65|71|76)|fourths-(?:straight|cup|harmon))$/.test(location.hash))){
    skip();ui.replay.breath?.open(location.hash)
 }
 if(live){
   if(test&&options.has('cue'))render(0,0)
   else play()
 }else world.test()
 if(test)Object.assign(window,{vayu:{ui,d,test:world.test.bind(world),engine,world,entry,render,times,play,pause,hit,skip,
      lens,renderer,view,player,room,bench,scene,horn,lungs,throat,air,state}})
}
void start().catch(error=>{
   console.error(error)
   curtain.fail(canvas.getContext('webgl2')?'VĀYU could not start. Try a recent version of Chrome or Safari.':'VĀYU needs WebGL 2. Enable graphics acceleration, then reload.')
})
