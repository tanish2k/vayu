import {triangulate,nominal,mm,step} from './mesh.ts'
import type {Meridian} from './meridian.ts'
export interface FieldEngine {
 memory:WebAssembly.Memory
 precision?:(weight:number,locate:number)=>void
 sensors():number
 coords():number
 triangles():number
 waves():number
 info():number
 solve(...args:number[]):number
}
export function field(engine:FieldEngine,profile=nominal,size=2.5,ticks=640,L=0,minimum=1,turn?:Meridian,blend?:number){
 const grid=triangulate(profile,size*mm,0,.54*mm,turn)
 const {R,points,tri,inlet,rim,dome}=grid
 if(!L)L=Math.min(78,Math.ceil(7+R*2*Math.PI*14500/346.2))
 const buffer=engine.memory.buffer
 if(points.length>56000)throw Error('Too many vertices')
 const coords=new Float64Array(buffer,engine.coords(),points.length*2)
 for(let j=0;j<points.length;j++){coords[2*j]=points[j][0];coords[2*j+1]=points[j][1]}
 new Int32Array(buffer,engine.triangles(),tri.length).set(tri)
 const probes=new Int32Array(buffer,engine.sensors(),12)
 for(let p=0;p<12;p++){
  // Equally spaced along the last 61 samples of bore, including the rim.
  const z=step*61*(p/11-1)
  let at=0,d=Infinity
  for(let q=0;q<points.length;q++){
   const [x,r]=points[q]
   if(r===0&&Math.abs(x-z)<d){d=Math.abs(x-z);at=q}
  }
  probes[p]=at
 }
 engine.precision?.(blend??0,+(blend!==undefined))
 const sub=engine.solve(points.length,tri.length/3,inlet[0],inlet.length,rim.length,dome[0],dome.length,L,R,ticks,minimum)
 if(sub<0)throw Error('Unsupported field mesh '+sub)
 const info=new Float64Array(buffer,engine.info(),12)
 const stride=info[3]
 const waves=new Float64Array(buffer,engine.waves(),ticks*sub*stride)
 return {waves,stride,sub,info,grid,ticks,L}
}
export type Field=ReturnType<typeof field>
