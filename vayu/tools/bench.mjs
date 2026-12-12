import {readFileSync,writeFileSync,mkdirSync} from 'node:fs'
import {pathToFileURL} from 'node:url'
import {Session,PlayerControls,hands,command,registerPosition,names,rate} from '../../build/vayu/sound.mjs'
const at='build/vayu/'
export const wasm=new WebAssembly.Module(readFileSync('engine/native/observer.wasm'))
export const e=160+names.length,o=e+62
export const db=a=>20*Math.log10(Math.max(a,1e-6))
export const midi=hz=>69+12*Math.log2(hz/440)
export function write(path,data){
 const n=data.length,b=Buffer.alloc(44+n*3)
 b.write('RIFF');b.writeUInt32LE(b.length-8,4);b.write('WAVEfmt ',8);b.writeUInt32LE(16,16)
 ;[1,2].forEach((x,j)=>b.writeUInt16LE(x,20+j*2))
 b.writeUInt32LE(rate,24);b.writeUInt32LE(rate*6,28);b.writeUInt16LE(6,32);b.writeUInt16LE(24,34)
 b.write('data',36);b.writeUInt32LE(n*3,40)
 for(let i=0;i<n;i++)b.writeIntLE(Math.round(Math.max(-1,Math.min(1,data[i]))*8388607),44+3*i,3)
 writeFileSync(path,b)
}
export function bench({name='note',sequence=[],length=5,seed=75131,step=20,log=true,score,slow=false,idle=true,save=true,start,clock}={}){
 const module=score?.recital?new WebAssembly.Module(readFileSync('engine/native/recital.wasm')):wasm
 const v=new Session(module)
 const player=new PlayerControls(m=>v.send(m)),h=player.h
 if(start)Object.assign(h,start)
 if(score){length=score.duration/rate;v.send({type:'play',score})}
 else player.reset(seed)
 v.send({type:'breathe',value:idle})
 v.send({type:'view',value:slow})
 const total=Math.round(length*rate),pcm=new Float32Array(total*2)
 const frames=[],l=new Float32Array(128),r=new Float32Array(128)
 let power=0,peak=0,end=step*48,ptr=0,i=0,frame=0
 let capture=0,max=0
 if(log)console.log('     s     L   p_kPa     q   air     g   hz    MIDI      dB    pk  gap     valve    lip')
 const startTime=performance.now()
 while(i<total){
    while(sequence[ptr]&&i===Math.round(sequence[ptr][0]*rate)){
      Object.assign(h,sequence[ptr++][1]);player.update()
    }
    let n=Math.min(128,total-i,end-i)
    if(sequence[ptr])n=Math.min(n,Math.round(sequence[ptr][0]*rate)-i)
    if(n<=0)throw Error('invalid order')
    v.render(l,r,n)
    for(let k=0;k<n;k++){
       const a=l[k],b=r[k]
       pcm[i*2]=a;pcm[i*2+1]=b;i++
       power+=.5*(a*a+b*b)
       peak=Math.max(peak,Math.abs(a),Math.abs(b))
    }
    if(i===end){
       const m=v.read(),t=i/rate
       if(!m.every(Number.isFinite)||m[22])throw Error('Solver interrupted at '+t)
       const f=m[15]
       const rms=Math.sqrt(power/(step*48)),n=f?midi(f):0
       const data={t,rms,peak,f,n,voicing:m[e],p:m[0],mouth:m[1],v:m[3],flow:m[4],gap:m[5],hz:m[16],inhale:m[17]}
       frames.push(data);clock?.(m,t,v)
       max=Math.max(peak,max);capture+=power
       if(log&&frame%(typeof log==='number'?log:10)===0){
          console.log([t.toFixed(2),m[3].toFixed(2),(m[0]/1000).toFixed(3),m[4].toFixed(2),m[17].toFixed(2),m[o+9].toFixed(2),f.toFixed(0),n.toFixed(2),db(rms).toFixed(1),db(peak).toFixed(1),m[5].toFixed(3),
          Array.from(m.slice(19,22),z=>Math.round(z*9)).join(''),m[16].toFixed(1)].map((x,i)=>x.padStart([6,6,7,6,5,5,5,8,7,6,7,6,6][i])).join(' '))
       }
       end+=step*48;frame++;peak=power=0
    }
 }
 const seconds=.001*(performance.now()-startTime)
 if(log)console.log(name,length,'s, CPU',seconds.toFixed(2),'s',db(Math.sqrt(capture/total)).toFixed(1),'dBFS, peak',db(max).toFixed(1))
 if(save){
    write(at+name+'.wav',pcm)
    writeFileSync(at+name+'.json',JSON.stringify(frames)+'\n')
 }
 return {frames,pcm,seconds,max,db:db(Math.sqrt(capture/total))}
}
if(import.meta.url===pathToFileURL(process.argv[1]||'').href){
 const q=process.argv[2]||'first'
 if(q==='idle')bench({name:q,length:14,log:20})
 else if(q==='first')bench({name:q,length:7.9,sequence:[[1.35,{effort:.53}],[3.65,{effort:0}],[4.9,{effort:.52}],[5.8,{valves:[0,1,0]}],[6.43,{effort:0}],[6.64,{valves:[0,0,0]}]]})
 else if(q==='chroma')bench({name:q,length:13.25,sequence:[[.4,{effort:.54}],...[0,1,3,4,5,6,7,2].map((x,i)=>[.95+i*.92,{valves:[x&1,x>>1&1,x>>2&1]}]),[8.65,{effort:0}],[9.6,{inhale:1}],[10.25,{inhale:0}],[10.36,{effort:.67}],[11,{seal:1}],[11.12,{seal:0}],[12.1,{effort:0}]]})
}
