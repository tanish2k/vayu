// Compare two real versions of the player. Both receive exactly the
// same measurements, lens, focus, shutter interval and framing.
import {execFileSync} from 'node:child_process'
import {readFileSync,readSync,openSync,closeSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {resolve} from 'node:path'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import {install} from './camera.mjs'
import {shutter} from './shutter.mjs'
import {titles} from './type.mjs'
import {fps} from './edit.mjs'

const proof=process.argv.includes('--proof')
const size=proof?510:2400,scale=size/1200
const dir='build/film/glass'+(proof?'-check':'')+'/'
mkdirSync(dir,{recursive:true})
const {meta,log}=JSON.parse(readFileSync('build/film/capture.json','utf8'))
const i=500
const bytes=(meta.sensors+meta.meters)*4
const source=openSync('build/film/exposure.f32','r'),sensors=Buffer.allocUnsafe(bytes*16)
assert.equal(readSync(source,sensors,0,sensors.length,i*sensors.length),sensors.length)
closeSync(source)
const ticks=[4,6,8,10,12]
const data={cut:{name:'performance',begin:i-6,end:i+6},i,ticks,bare:true,phase:log[i].phase,count:meta.sensors,
   packets:ticks.map(k=>sensors.toString('base64',(k-1)*bytes,k*bytes))}
const selected=[111,600,58,691,14,4,20]
const framing=proof?[selected,[86,509,75,432,15,4,21],[108,534,73,524,20,5,21],[109,576,58,669,14,4,20]]:[selected]
const applied={}
const output=[]
for(const [label,hash] of [['before','dc43f8b'],['after','4731343']]){
    const body=execFileSync('git',['show',hash+':Vayu.html'],{maxBuffer:48*1024*1024})
    writeFileSync(dir+label+'.html',body)
    process.env.VAYU_URL=pathToFileURL(resolve(dir+label+'.html')).href
    const {visit}=await import('../look.mjs?glass='+label)
    await visit(async page=>{
       await page.evaluate(install,{scale,rate:meta.rate,fps})
       await page.evaluate(titles);await page.evaluate(shutter)
       await page.evaluate(()=>{
           const before=window.shutter,w=window.vayu.world
           window.shutter=(j,n)=>{
              const [x,y,z,height,yaw,angle,fov]=window.position
              const target=w.player.trunk.at(w.view.position.clone().set(x,y,z))
              w.aim({target,height,yaw,angle,fov})
              before(j,n)
           }
       })
       for(const [j,pos] of framing.entries()){
           const row=await page.evaluate(([v,p])=>{window.position=p;return window.renderFilm(v)},[data,pos])
           if(label==='before')applied[j]=row
           else assert.deepEqual(row,applied[j])
           const file=dir+label+(j||'')+'.png'
           await page.screenshot({path:file})
           console.log(label,pos.join(' '),row.time,row.gas,row.pressure,row.hz)
       }
    },{width:1200,height:1200,deviceScaleFactor:scale,reducedMotion:'reduce'})
    output.push({label,hash,sha256:createHash('sha256').update(body).digest('hex')})
}
writeFileSync(dir+'compare.json',JSON.stringify({versions:output,state:applied[0],camera:selected},null,2)+'\n')
