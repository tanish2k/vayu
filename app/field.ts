import {triangulate,nominal,mm} from './mesh.ts'
export interface FieldEngine {
 memory:WebAssembly.Memory
 coords():number
 triangles():number
 waves():number
 info():number
 solve(...args:number[]):number
}
export function field(engine:FieldEngine,profile=nominal,size=2.5,ticks=640,L=0,minimum=1){
 const grid=triangulate(profile,size*mm)
 const {R,points,tri,inlet,rim,dome}=grid
 if(!L)L=Math.min(78,Math.ceil(7+R*2*Math.PI*14500/346.2))
 const buffer=engine.memory.buffer
 if(points.length>56000)throw Error('Too many vertices')
 const coords=new Float64Array(buffer,engine.coords(),points.length*2)
 for(let j=0;j<points.length;j++){coords[2*j]=points[j][0];coords[2*j+1]=points[j][1]}
 new Int32Array(buffer,engine.triangles(),tri.length).set(tri)
 const sub=engine.solve(points.length,tri.length/3,inlet[0],inlet.length,rim.length,dome[0],dome.length,L,R,ticks,minimum)
 if(sub<0)throw Error('Unsupported field mesh '+sub)
 const info=new Float64Array(buffer,engine.info(),12)
 const stride=info[3]
 const waves=new Float64Array(buffer,engine.waves(),ticks*sub*stride)
 return {waves,stride,sub,info,grid,ticks,L}
}
export type Field=ReturnType<typeof field>
