import {visit} from '../look.mjs'
import {closeSync,openSync,readSync,existsSync,readFileSync,writeFileSync,renameSync,mkdirSync,statSync,appendFileSync} from 'node:fs'
import {join} from 'node:path'
import {createHash} from 'node:crypto'
import {parseArgs} from 'node:util'
import {fps,total,cuts,cutOf,nameOf} from './edit.mjs'
import {install} from './camera.mjs'
import {titles} from './type.mjs'
import {times,shutter} from './shutter.mjs'
import assert from 'node:assert/strict'

const {values:opt}=parseArgs({options:{
    width:{type:'string',default:'960'},out:{type:'string',default:'proof'},
    frames:{type:'string'},times:{type:'string'},scenes:{type:'string'},
    clean:{type:'boolean'},bare:{type:'boolean'},resume:{type:'boolean'},
    start:{type:'string'},end:{type:'string'},each:{type:'string'},
    shutter:{type:'boolean'},fast:{type:'boolean'},dry:{type:'boolean'},every:{type:'string'},jpeg:{type:'string'}
}})
const width=Number(opt.width),height=width*9/16
assert(Number.isInteger(height))
const dir=join('build/film',opt.out)
mkdirSync(dir,{recursive:true})
const {meta,log}=JSON.parse(readFileSync('build/film/capture.json','utf8'))
assert.equal(meta.fps,fps);assert.equal(meta.total,total)
const captured=readFileSync('build/film/capture.f32')
const {sensors,meters,rate}=meta
const bytes=(sensors+meters)*4
assert.equal(captured.length,bytes*total)
let source,group,eye
if(opt.shutter){
   const file='build/film/exposure.f32'
   const exposure=JSON.parse(readFileSync('build/film/exposure.json','utf8'))
   assert.equal(exposure.reference,meta.path)
   assert.equal(exposure.steps,16)
   assert.equal(exposure.n*16*fps,rate)
   assert.equal(statSync(file).size,bytes*16*total)
   source=openSync(file,'r')
   group=Buffer.allocUnsafe(bytes*16)
   eye=exposure.sha256
}
// A long render can be interrupted or resumed without mixing takes,
 // camera rigs, overlays or unfinished PNGs.
const fingerprint=createHash('sha256')
for(const f of ['camera','type','shutter','edit','render'])fingerprint.update(readFileSync(new URL(f+'.mjs',import.meta.url)))
const identity={width,height,fps,frames:total,mode:opt.bare?'bare':opt.clean?'clean':'titles',
    capture:meta.path,engine:meta.engine,score:meta.score,exposure:eye||null,
    film:fingerprint.digest('hex'),app:createHash('sha256').update(readFileSync('Vayu.html')).digest('hex')}
const manifest=join(dir,'take.json')
if(existsSync(manifest))assert.deepEqual(JSON.parse(readFileSync(manifest)),identity,'Select a fresh output directory for a different take')
else if(!opt.dry)writeFileSync(manifest,JSON.stringify(identity,null,2)+'\n')
const scenes=opt.scenes?opt.scenes.split(',').map(s=>cuts.find(c=>c.name===s)).filter(Boolean):cuts
const nth=Number(opt.every||1)
const all=(lo,hi)=>Array.from({length:hi-lo},(_,i)=>lo+i)
let selected=opt.times?opt.times.split(',').map(t=>Math.round(+t*fps)):
  opt.frames?opt.frames.split(',').map(Number):
  opt.each?scenes.flatMap(c=>opt.each.split(',').map(t=>Math.round(c.begin+(c.end-c.begin-1)*Number(t)))):
  scenes.flatMap(c=>all(c.begin,c.end).filter(i=>(i-c.begin)%nth===0))
selected=selected.filter(i=>i>=Number(opt.start||0)&&i<Number(opt.end||total))
const jpeg=Number(opt.jpeg)
const file=i=>join(dir,nameOf(i)+(jpeg?'.jpg':'.png'))
if(opt.resume)selected=selected.filter(i=>!existsSync(file(i))||statSync(file(i)).size<5000)
if(!selected.length){
    if(opt.resume){console.log('All selected frames present');process.exit(0)}
    throw Error('No frames selected')
}
const begin=performance.now()
console.log('Rendering',selected.length,width,'×',height,dir,'first',selected[0])
const scale=width/1920
await visit(async(p)=>{
   const cdp=await p.context().newCDPSession(p)
   const logFile=join(dir,'frames.jsonl')
   await p.evaluate(install,{scale,rate,fps})
   await p.evaluate(titles)
   if(opt.shutter)await p.evaluate(shutter)
   await p.evaluate(()=>document.fonts.ready)
   let last='',done=0,prio=-2
   for(const i of selected){
       const cut=cutOf(i),phase=log[i].phase
       const data=(j,warm=false)=>{
           const base={i:j,cut,phase:log[j].phase,count:sensors,clean:opt.clean,bare:opt.bare}
           if(!opt.shutter)return {...base,packet:captured.toString('base64',j*bytes,(j+1)*bytes)}
           const ticks=warm?[8]:times(cut.name)
           assert.equal(readSync(source,group,0,group.length,group.length*j),group.length)
           return {...base,ticks,packets:ticks.map(t=>group.toString('base64',(t-1)*bytes,t*bytes))}
       }
       // Reconstruct the short smoothing history when resuming a shot.
       if(i!==prio+1&&i>cut.begin&&!opt.each&&!opt.times&&!opt.frames&&!opt.every)
           for(let j=Math.max(i-16,cut.begin);j<i;j++)await p.evaluate(v=>window.renderFilm(v),data(j,true))
       const result=await p.evaluate(d=>window.renderFilm(d),data(i))
       if(last!==cut.name){
           await p.evaluate(async()=>{
              await document.fonts.ready
              await Promise.all([...document.images].map(i=>i.decode().catch(()=>{})))
           })
           console.log('Shot',cut.name,'at',i,'elapsed',((performance.now()-begin)/1000).toFixed(1))
       }
       if(!opt.dry){
           const options=jpeg?{format:'jpeg',quality:jpeg}:{format:'png',optimizeForSpeed:!!opt.fast}
           let b
           if(opt.fast){
               const clip={x:0,y:0,width:1920,height:1080,scale}
               const {data:encoded}=await cdp.send('Page.captureScreenshot',{...options,clip,fromSurface:true,captureBeyondViewport:false})
               b=Buffer.from(encoded,'base64')
           }else b=await p.screenshot(jpeg?{type:'jpeg',quality:jpeg}:{type:'png'})
           if(!jpeg){
             assert.equal(b.readUInt32BE(16),width)
             assert.equal(b.readUInt32BE(20),height)
           }
           writeFileSync(file(i)+'.tmp',b)
           renameSync(file(i)+'.tmp',file(i))
           result.size=b.length
       }
       last=cut.name;prio=i
       done++
       appendFileSync(logFile,JSON.stringify({cut:last,phase,...result})+'\n')
       if(!(done%60)||done===selected.length){
          const elapsed=(performance.now()-begin)/1000
          console.log('Frames',done,'of',selected.length,'at',(done/elapsed).toFixed(2),'fps. Remaining',Math.round(elapsed*(selected.length/done-1)),'s')
       }
   }
},{width:1920,height:1080,deviceScaleFactor:scale,query:'test',reducedMotion:'reduce'})
if(source!==undefined)closeSync(source)
