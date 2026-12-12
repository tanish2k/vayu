import {visit} from '../look.mjs'
import {createHash} from 'node:crypto'
import {appendFileSync,readFileSync,writeFileSync,renameSync,mkdirSync,statSync,readSync,openSync,existsSync,closeSync} from 'node:fs'
import {join} from 'node:path'
import {parseArgs} from 'node:util'
import {execFileSync} from 'node:child_process'
import {start,end,sequence,shotAt,count,framePortrait} from './vertical.mjs'
import {install} from './camera.mjs'
import {titles} from './type.mjs'
import {shutter} from './shutter.mjs'
import {nameOf,fps} from './edit.mjs'
import assert from 'node:assert/strict'

const {values:opt}=parseArgs({options:{
   out:{type:'string',default:'portrait'},width:{type:'string',default:'1620'},
   each:{type:'string'},frames:{type:'string'},resume:{type:'boolean'},
   start:{type:'string'},end:{type:'string'},proof:{type:'boolean'}
}})
const width=Number(opt.width),height=width*16/9
assert(Number.isInteger(height))
const film='build/film/'
const dir=join(film,opt.out)
mkdirSync(dir,{recursive:true})
const {meta,log}=JSON.parse(readFileSync(film+'capture.json','utf8'))
const manifest=JSON.parse(readFileSync(film+'exposure.json','utf8'))
const {sensors,meters,rate,rateStep}=meta
assert.equal(manifest.reference,meta.path)
assert.equal(manifest.steps,16);assert.equal(rateStep*fps,rate)
const fingerprint=createHash('sha256')
for(const f of ['vertical','portrait','camera','type','shutter','edit'])fingerprint.update(readFileSync(new URL(f+'.mjs',import.meta.url)))
const stamp=join(dir,'take.json')
const identity={width,height,fps,frames:count,start,end,proof:!!opt.proof,score:meta.score,
                eye:manifest.sha256,app:createHash('sha256').update(readFileSync('Vayu.html')).digest('hex'),
                film:fingerprint.digest('hex')}
if(existsSync(stamp))assert.deepEqual(JSON.parse(readFileSync(stamp)),identity)
else writeFileSync(stamp,JSON.stringify(identity,null,2)+'\n')
const bytes=(sensors+meters)*4,batch=Buffer.allocUnsafe(16*bytes)
const time=performance.now(),source=openSync(film+'exposure.f32','r')
const scale=width/1080
const file=i=>join(dir,nameOf(i-start)+'.png')
const audit=join(dir,'frames.jsonl')
let picks=opt.each?sequence.flatMap(c=>opt.each.split(',').map(t=>Math.round(c.begin+(c.end-1-c.begin)*Number(t)))):
    opt.frames?opt.frames.split(',').map(x=>+x+start):Array.from({length:count},(_,j)=>j+start)
picks=picks.filter(i=>i>=start+(+opt.start||0)&&i<start+(+opt.end||count))
if(opt.resume)picks=picks.filter(i=>!existsSync(file(i))||statSync(file(i)).size<5000)
if(!opt.proof){
   const nn=count*rateStep
   // Trim at exact integer samples. Keep the breath and the full decay
   // of the previous phrase outside the two short boundary fades.
   execFileSync('ffmpeg',['-loglevel','error','-nostdin','-y','-i',film+'Three-feet-away.wav',
      '-af',`atrim=start_sample=${start*rateStep}:end_sample=${end*rateStep},asetpts=N/SR/TB,afade=t=in:ss=0:ns=2180:curve=hsin,afade=t=out:ss=${nn-5220}:ns=5220:curve=hsin`,
      '-c:a','pcm_s24le',film+'Portrait.wav'])
}
console.log('Portrait',width,height,picks.length,'frames')
if(picks.length)await visit(async p=>{
   const cdp=await p.context().newCDPSession(p)
   await p.evaluate(install,{scale,rate,fps})
   await p.evaluate(titles)
   await p.evaluate(shutter)
   await p.evaluate(framePortrait)
   await p.evaluate(()=>document.fonts.ready)
   let previous=-10,done=0
   const render=async(i,warm=false)=>{
      const cut=shotAt(i)
      const ticks=opt.proof||warm?[8]:['grip','brass','articulation'].includes(cut.scene)?
          [4,5,6,7,8,9,10,11,12]:[4,6,8,10,12]
      assert.equal(readSync(source,batch,0,batch.length,i*batch.length),batch.length)
      const packets=ticks.map(t=>batch.toString('base64',(t-1)*bytes,t*bytes))
      return p.evaluate(d=>window.renderFilm(d),{cut,i,phase:log[i].phase,count:sensors,packets,ticks})
   }
   for(const i of picks){
      const cut=shotAt(i)
      if(previous+1!==i&&i>start&&!opt.proof&&!opt.each&&!opt.frames){
         for(let j=Math.max(start,i-15);j<i;j++)await render(j,true)
      }
      const frame=await render(i)
      assert.equal(frame.frame,i)
      assert.ok(frame.lift===1&&frame.gas>1.2&&frame.gas<6.1)
      assert.ok(Math.abs(frame.time-(i+.5)/fps)<1e-7)
      if(i===cut.begin||previous+1!==i){
          await p.evaluate(()=>document.fonts.ready)
          console.log('Shot',frame.scene,'frame',i-start)
      }
      const clip={x:0,y:0,width:1080,height:1920,scale}
      const result=await cdp.send('Page.captureScreenshot',{format:'png',optimizeForSpeed:true,clip,fromSurface:true,captureBeyondViewport:false})
      const b=Buffer.from(result.data,'base64')
      assert.equal(b.readUInt32BE(16),width);assert.equal(b.readUInt32BE(20),height)
      writeFileSync(file(i)+'.part',b);renameSync(file(i)+'.part',file(i))
      appendFileSync(audit,JSON.stringify({...frame,index:i-start,size:b.length})+'\n')
      previous=i
      if(++done%50===0||done===picks.length)console.log(done,'frames in',Math.round((performance.now()-time)*.001),'s')
   }
},{width:1080,height:1920,deviceScaleFactor:scale,query:'test',reducedMotion:'reduce'})
closeSync(source)
