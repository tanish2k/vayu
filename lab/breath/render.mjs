// Paired measurements. The baseline uses the released motor pattern in
// vayu/tools/soft.mjs. Only the test harness sets an anechoic listener,
// matches note lengths, or reduces the stereo output to one channel.
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {Session,gesture,standard,inflect,rate,phrase,readScore,storeScore} from '../../build/vayu/sound.mjs'
import {fileURLToPath} from 'node:url'

export const root='build/breath/bench'
const moduleOf=file=>new WebAssembly.Module(readFileSync(file))
const released=moduleOf('engine/native/recital.wasm')
const research=moduleOf('build/inserts/performer.wasm')

export function baseline(note,seed,hold){
 const p={...standard,...gesture(note,0),azimuth:0,distance:1.524,aim:14,room:0,gain:.13}
 const moves=[]
 for(let j=0;j/40<hold;j++){
    const t=j/40,q={...p}
    q.shaping=t<.2?p.shaping:Math.max(.04,p.shaping*(1-(t-.2)/.125))
    q.vibrato=.017
    inflect(q,seed,t,note,Math.min(1,t/.225))
    moves.push([Math.round((.25+t)*rate),{type:'pose',values:q,...(j===0?{touch:note,initial:true}:{})}])
 }
 moves.push([Math.round((.25+hold)*rate),{type:'pose',values:{pressure:0,seal:0},touch:0}])
 return {title:'Release control',duration:Math.round((hold+1.49)*rate),seed,recital:true,automatic:false,base:{...p,pressure:0},moves}
}
export function render(score,release=false){
 const v=new Session(release?released:research)
 v.send({type:'play',score:readScore(storeScore(score))})
 const y=new Float32Array(score.duration)
 const l=new Float32Array(480),r=l.slice()
 for(let t=0;t<y.length;t+=l.length){
    const n=Math.min(l.length,y.length-t)
    v.render(l,r,n)
    const m=v.read()
    if(m[22]||!Number.isFinite(m[0]))throw Error('Numerical reset in '+score.title)
    for(let j=0;j<n;j++)y[t+j]=(l[j]+r[j])*.5
 }
 if(!v.ended||!y.every(Number.isFinite))throw Error('Incomplete performance')
 return y
}
export function perform(job){
 const {note,folder,name,control=false,seed=32748+51*note,hold=4.06,...options}=job
 const score=control?baseline(note,seed,hold):phrase({note,hold,seed,dry:true,...options})
 const out=render(score,control)
 const path=root+'/'+folder
 mkdirSync(path,{recursive:true})
 writeFileSync(path+'/'+(name??note)+'.f32',Buffer.from(out.buffer))
}
if(process.argv[1]===fileURLToPath(import.meta.url)){
 const [batch,index='0',stride='1']=process.argv.slice(2)
 const jobs=[]
 if(batch==='validation'){
    for(const init of [32748,213027,84043])for(const control of [true,false])for(let note=52;note<=82;note++){
       jobs.push({note,seed:init+note*51,control,folder:(control?'before':'after')+'-'+init})
    }
 }else if(batch==='mutes'){
    for(const mute of ['straight','cup','harmon'])for(const note of [58,60,62,63,65,67,68,70,71,74,76,77,81]){
       jobs.push({note,mute,folder:mute})
    }
 }else jobs.push(...JSON.parse(readFileSync(batch,'utf8')))
 const own=jobs.filter((_,i)=>i%Number(stride)===Number(index))
 for(const job of own)perform(job)
 console.log(own.length,'performances complete')
}
