type FileSpec={id:string,url:string,mime:string,size:number,hash:string,compressed:boolean}
type StageResources={assets:FileSpec[],code:string,integrity:string}
declare const PLAN:StageResources|null
export type Door={
  bytes:Record<string,Uint8Array|string>
  stage(value:number,label:string):void
  fail(hint:string):void
  finish():Promise<void>
  next():Promise<void>
}
declare global{interface Window{intake:Door}}

const get=(s:string)=>document.querySelector<HTMLElement>(s)!
const deck=get('#threshold'),phase=get('#phase'),charge=get('#charge')
const marker=get('#front')
const progress=get('#threshold .intake')
const route=document.querySelector<SVGPathElement>('#current path')!
const total=route.getTotalLength()
const paths=document.querySelectorAll<SVGPathElement>('#current path')
const q=new URLSearchParams(location.search)
const fast=q.has('test')&&!q.has('loader')
const reduced=fast||matchMedia('(prefers-reduced-motion: reduce)').matches
const frame=(cb:()=>void)=>document.hidden?setTimeout(cb,16):requestAnimationFrame(cb)
const next=()=>new Promise<void>(ok=>fast?ok():frame(()=>frame(()=>ok())))
let target=0,display=0,assigned=-1,previous=performance.now()
let busy=true,queued=false
const bytes:Door['bytes']={}
function paint(v:number){
   const f=route.getPointAtLength(total*v)
   for(const p of paths)p.style.strokeDashoffset=String(1-v)
   marker.setAttribute('cx',String(f.x))
   marker.setAttribute('cy',String(f.y))
   const pct=Math.min(100,Math.floor(100*v))
   if(assigned!==pct){
      charge.textContent=pct+'%'
      progress.setAttribute('aria-valuenow',String(pct))
      assigned=pct
   }
}
function tick(){
   queued=false
   if(!busy)return
   const t=performance.now()
   const dt=Math.min(95,t-previous)
   previous=t
   display+=reduced?target-display:(target-display)*(1-Math.exp(-dt*.014))
   if(target-display<.00065)display=target
   paint(display)
   if(target>display){queued=true;frame(tick)}
}
function stage(value:number,label:string){
   if(!busy)return
   target=Math.max(value,target)
   if(label!==phase.textContent)phase.textContent=label
   if(!queued)tick()
}
function fail(message:string){
   if(!busy)return
   busy=false
   window.vayuUsage?.error('Startup')
   deck.classList.add('fault')
   const b=get('#retry')
   b.hidden=false;b.onclick=()=>location.reload()
   phase.textContent=message
   get('#room').inert=true
}
async function finish(){
   if(!busy)return
   stage(1,'Ready')
   if(!reduced)await new Promise<void>(resolve=>setTimeout(resolve,121))
   busy=false
   paint(1)
   deck.classList.add('away')
   get('#room').inert=false
   if(reduced)deck.remove()
   else setTimeout(()=>deck.remove(),880)
   for(const key of Object.keys(bytes)){
      const item=bytes[key]
      if(typeof item==='string')URL.revokeObjectURL(item)
      delete bytes[key]
   }
}
window.intake={bytes,stage,next,fail,finish}
if(fast)deck.style.display='none'
get('#room').inert=true
paint(0)

async function gather(plan:StageResources){
   let count=0
   const size=plan.assets.reduce((s,item)=>s+item.size,0)
   const step=(n:number)=>{
      count+=n
      stage(.01+.59*count/size,count<size*.52?'Opening the case':'Following the air path')
   }
   // The script preloads as the binary responses arrive. Count the actual
   // decoded bytes. Validate each length and the build-time integrity hash.
   await Promise.all(plan.assets.map(async spec=>{
      const res=await fetch(spec.url,{credentials:'same-origin'})
      if(!res.ok||!res.body)throw Error('Could not load '+spec.url)
      const reader=res.body.getReader()
      const result=new Uint8Array(spec.size)
      let i=0
      for(;;){
         const {value,done}=await reader.read()
         if(done)break
         result.set(value,i);i+=value.length;step(value.length)
      }
      if(i!==spec.size)throw Error('Incomplete resource '+spec.url)
      if(crypto.subtle){
         const digest=await crypto.subtle.digest('SHA-256',result)
         const hash='sha256-'+btoa(String.fromCharCode(...new Uint8Array(digest)))
         if(hash!==spec.hash)throw Error('Changed resource '+spec.url)
      }
      if(spec.compressed){
         const stream=new Blob([result]).stream().pipeThrough(new DecompressionStream('gzip'))
         bytes[spec.id]=new Uint8Array(await new Response(stream).arrayBuffer())
      }else bytes[spec.id]=spec.mime?URL.createObjectURL(new Blob([result],{type:spec.mime})):result
   }))
   stage(.61,'Fitting the instrument')
   await next()
   const script=document.createElement('script')
   script.src=plan.code
   script.integrity=plan.integrity
   script.crossOrigin='anonymous'
   script.onerror=()=>fail('The instrument did not load. Check the connection and try again.')
   document.head.appendChild(script)
}
if(PLAN)void gather(PLAN).catch(e=>{
   console.error(e)
   fail('The download stopped. Check the connection and try again.')
})
