// A controlled pair of moving views. Both optical passes use the same
// camera, shutter and samples from the player. Only the glass build changes.
import {execFileSync} from 'node:child_process'
import {readFileSync,readSync,openSync,closeSync,writeFileSync,mkdirSync,renameSync,existsSync,statSync,appendFileSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve,join} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {install} from './camera.mjs'
import {shutter} from './shutter.mjs'
import {titles} from './type.mjs'
import {fps,nameOf} from './edit.mjs'

const proof=process.argv.includes('--proof')
const scale=proof?.6:1.5,width=960*scale,height=1080*scale
const base='build/film/',dir=base+(proof?'depth-proof':'depth-sides')
const {meta,log}=JSON.parse(readFileSync(base+'capture.json'))
const exp=JSON.parse(readFileSync(base+'exposure.json'))
assert.equal(exp.reference,meta.path);assert.equal(exp.score,meta.score)
assert.equal(exp.rate,meta.rate);assert.equal(meta.rateStep,meta.rate/fps)
assert.equal(exp.steps,16)
const start=464,end=686,frames=end-start
const pass=[['earlier','dc43f8b'],['revised','4731343']]
const framesToRead=proof?[0,19,36,88,128,168,204,221]:Array.from({length:frames},(_,j)=>j)
const bytes=(meta.sensors+meta.meters)*4,n=bytes*16
const eye=Buffer.alloc(n*frames)
const stream=openSync(base+'exposure.f32','r')
assert.equal(readSync(stream,eye,0,eye.length,start*n),eye.length)
closeSync(stream)
const hash=x=>createHash('sha256').update(x).digest('hex')
const tool=createHash('sha256')
for(const f of ['depth','camera','type','shutter','edit'])tool.update(readFileSync(new URL(f+'.mjs',import.meta.url)))
const stamp={start,end,frames,fps,width,height,score:exp.score,signal:hash(eye),tool:tool.digest('hex')}
const sync=(file,data)=>{
   if(existsSync(file))assert.deepEqual(JSON.parse(readFileSync(file)),data)
   else writeFileSync(file,JSON.stringify(data,null,2)+'\n')
}
mkdirSync(dir,{recursive:true})
sync(join(dir,'take.json'),stamp)
const cut={name:'performance',begin:start,end}
const ticks=[4,6,8,10,12]
const now=performance.now()
const rows=[]
for(const [label,ref] of pass){
   const body=execFileSync('git',['show',ref+':Vayu.html'],{maxBuffer:48*1024*1024})
   const local=join(dir,label)
   mkdirSync(local,{recursive:true})
   sync(join(local,'build.json'),{ref,app:hash(body)})
   writeFileSync(local+'.html',body)
   const record=join(local,'frames.jsonl')
   const img=i=>join(local,nameOf(i)+'.png')
   const seen=new Map()
   if(existsSync(record))for(const row of readFileSync(record,'utf8').trim().split('\n').filter(Boolean).map(JSON.parse)){
      if(existsSync(img(row.index))&&statSync(img(row.index)).size===row.size)seen.set(row.index,row)
   }
   process.env.VAYU_URL=pathToFileURL(resolve(local+'.html')).href
   const {visit}=await import('../look.mjs?comparison='+label)
   const todo=framesToRead.filter(j=>!seen.has(j))
   if(todo.length)await visit(async page=>{
     const cdp=await page.context().newCDPSession(page)
     await page.evaluate(install,{scale,rate:meta.rate,fps})
     await page.evaluate(titles)
     await page.evaluate(shutter)
     await page.evaluate(({label,start,end})=>{
        const {world:w}=window.vayu
        const expose=window.shutter
        const panel=document.createElement('div')
        const earlier=label==='earlier'
        panel.id='compare'
        panel.style.cssText=`position:fixed;inset:0;z-index:4001;color:#fff2db;font-family:Manrope,sans-serif;
         pointer-events:none;background:linear-gradient(0deg,#0c0502ee 0%,#0d05049a 8.6%,transparent 20.5%);
         box-shadow:inset ${earlier?'-':''}1px 0 #deb37d75;letter-spacing:-.015em`
        panel.innerHTML=`<div style="position:absolute;inset:auto 54px 52px;display:flex;justify-content:space-between;align-items:flex-end">
          <div><div style="margin-bottom:11px;letter-spacing:.17em;color:${earlier?'#edc48e':'#77e6e9'};font:400 19px Plex,monospace">
           ${earlier?'01  /  EARLIER':'02  /  REVISED'}</div>
          <div style="font:390 43px/1.15 Manrope,sans-serif;letter-spacing:-.04em">${earlier?'Clear glass':'Depth through glass'}</div></div>
          <div style="font:400 34px/1.15 Plex,monospace;color:#ffe6c7"><span></span> L</div>
        </div>`
        document.body.appendChild(panel)
        const reading=panel.querySelector('span')
        let index=start
        const render=window.renderFilm
        window.renderFilm=data=>{
           index=data.i
           const row=render(data)
           reading.textContent=row.gas.toFixed(2)
           return row
        }
        window.shutter=(j,n)=>{
           const x=(index+(j+.5)/n-start)/(end-start)
           const p=x*x*(3-2*x)
           const point=w.view.position.clone().set(105-49*p,604-95*p,58+13*p)
           w.aim({target:w.player.trunk.at(point),height:726-242*p,yaw:9+5*p,angle:5-p*2,fov:20})
           expose(j,n)
        }
     },{label,start,end})
     await page.evaluate(()=>document.fonts.ready)
     let previous=-10
     for(const index of todo){
        if(index!==previous+1)await render(index-1,true)
        await render(index,false)
        previous=index
     }
     async function render(index,warm){
        const j=Math.max(0,index),i=j+start
        const packets=ticks.map(k=>eye.toString('base64',j*n+(k-1)*bytes,j*n+k*bytes))
        const row=await page.evaluate(data=>window.renderFilm(data),{i,cut,packets,ticks,bare:true,count:meta.sensors,phase:log[i].phase})
        if(warm)return
        assert.equal(row.frame,i)
        assert.ok(Math.abs(row.time-(i+.5)/fps)<1e-7)
        assert.equal(row.lift,1)
        const clip={x:0,y:0,width:960,height:1080,scale}
        const r=await cdp.send('Page.captureScreenshot',{clip,format:'png',optimizeForSpeed:true,fromSurface:true,captureBeyondViewport:false})
        const png=Buffer.from(r.data,'base64')
        assert.equal(png.readUInt32BE(16),width);assert.equal(png.readUInt32BE(20),height)
        writeFileSync(img(j)+'.part',png);renameSync(img(j)+'.part',img(j))
        const line={index,size:png.length,row}
        appendFileSync(record,JSON.stringify(line)+'\n')
        seen.set(index,line)
        if(seen.size%40===0||index===frames-1)console.log(label,seen.size,'frames in',((performance.now()-now)/1000).toFixed(1),'s')
     }
   },{width:960,height:1080,deviceScaleFactor:scale,reducedMotion:'reduce'})
   rows.push(framesToRead.map(j=>seen.get(j).row))
}
assert.deepEqual(rows[0],rows[1])
const vol=rows[0].map(v=>v.gas),low=Math.min(...vol),high=Math.max(...vol)
assert.ok(high-low>.75)
console.log('Matched',rows[0].length,'images. Lung volume',low,high)
writeFileSync(join(dir,'comparison.json'),JSON.stringify({...stamp,low,high,pass,rows:rows[0]},null,2)+'\n')

if(!proof){
   const {default:sharp}=await import('sharp')
   sharp.concurrency(2)
   sharp.cache(false)
   const out=join(base,'depth')
   mkdirSync(out,{recursive:true})
   sync(join(out,'take.json'),{...stamp,width:width*2})
   for(const j of framesToRead){
      const name=nameOf(j)+'.png'
      const dest=join(out,name)
      if(existsSync(dest))continue
      const layers=pass.map(([label],k)=>({input:join(dir,label,name),left:k*width,top:0}))
      await sharp({create:{width:width*2,height,channels:3,background:'#110902'}})
           .composite(layers).png({compressionLevel:1}).toFile(dest+'.part')
      renameSync(dest+'.part',dest)
   }
   const {rateStep:step}=meta
   const full=frames*step,fadeIn=1920,fadeOut=3840
   const path=join(base,'Depth.wav')
   execFileSync('ffmpeg',['-nostdin','-v','error','-y','-i',base+'Three-feet-away.wav',
     '-af',`atrim=start_sample=${start*step}:end_sample=${end*step},asetpts=N/SR/TB,afade=t=in:ss=0:ns=${fadeIn}:curve=hsin,afade=t=out:ss=${full-fadeOut}:ns=${fadeOut}:curve=hsin`,
     '-c:a','pcm_s24le',path])
   const unpack=file=>execFileSync('ffmpeg',['-nostdin','-v','error','-i',file,'-c:a','copy','-f','s24le','-'],{maxBuffer:32*1024*1024})
   const ref=unpack(base+'Three-feet-away.wav')
   const film=unpack(path)
   assert.equal(film.length,full*6)
   const lo=fadeIn,hi=full-fadeOut
   assert.ok(ref.subarray((start*step+lo)*6,(start*step+hi)*6).equals(film.subarray(lo*6,hi*6)))
   console.log('Both images share one audio track. Matched stereo samples between fades',hi-lo)
}
