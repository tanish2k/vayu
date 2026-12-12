import {gesture,body,defaults,names} from '../../build/vayu/sound.mjs'
const median=x=>x.slice().sort((a,b)=>a-b)[x.length>>1]
const cents=(hz,n)=>1200*Math.log2(hz/440)+(69-n)*100
const peak=arr=>Math.max(...arr.map(x=>Math.abs(x)))
export function trial(engine,n,v,seed,brass=body){
    const {e}=engine
    const values={...defaults,...brass,...gesture(n,v),reflex:1}
    const l=new Float32Array(240),r=l.slice()
    const bits=new Uint32Array(l.buffer)
    let hash=0,hz=[],valid=0,bins=0,peak=0,fail=0
    engine.stopped=true
    engine.event({type:'reset',values,seed,touch:n})
    if(e.both)e.both(v<=1?1:0)
    for(let i=1;i<=232;i++){
       engine.run(l,r)
       for(let j=0;j<l.length;j+=8)hash=Math.imul(65599,hash)^bits[j]
       if(i%4===0){
          const m=engine.read()
          peak=Math.max(peak,m[14]);fail=m[22]
          if(i>84){
            bins++
            if(m[15]>0&&m[160+names.length]>.83){hz.push(m[15]);valid++}
          }
       }
    }
    return {hash,cents:hz.length?+cents(median(hz),n).toFixed(3):9999,voiced:+(valid/bins).toFixed(3),peak:+peak.toFixed(3),fail}
 }
