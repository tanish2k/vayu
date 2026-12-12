import {MeshBVH} from 'three-mesh-bvh'
import {ShaderMaterial,DoubleSide,Ray,BufferGeometry,BufferAttribute} from 'three'
import {figure} from '../stage/player'
import {V,Z} from '../stage/space'
import {initial} from '../stage/state'
import type {State} from '../stage/state'
export const player=await figure(new ShaderMaterial())
export function chest(st:State){
 player.update(st)
 const skin=player.surf
 const rest=skin.attributes.rest,mask=skin.attributes.mask
 const faces:number[]=[],idx=skin.index!.array
 const geometry=new BufferGeometry(),points=new Float32Array(rest.count*3)
 const inv=player.trunk.q.clone().invert()
 const v=V(),ok=new Set<number>()
 for(let i=0;i<rest.count;i++){
    if(mask.getX(i)+mask.getY(i)>.62||rest.getY(i)<184||rest.getY(i)>690)continue
    v.fromBufferAttribute(skin.attributes.position,i).sub(player.trunk.v).applyQuaternion(inv)
    v.toArray(points,i*3);ok.add(i)
 }
 for(let j=0;j<idx.length;j+=3){
    const a=idx[j],b=idx[j+1],c=idx[j+2]
    if(ok.has(a)&&ok.has(b)&&ok.has(c))faces.push(a,b,c)
 }
 geometry.setAttribute('position',new BufferAttribute(points,3));geometry.setIndex(faces)
 const tree=new MeshBVH(geometry)
 return tree
}
declare const process:{argv:string[]}
if(process.argv[2]==='chest'){
 const st=initial()
 const bvh=chest(st)
 for(let y=610;y>=290;y-=20){
    const row=[]
    for(const x of [0,-20,-40,-60,-80,-100,-120,-140,-160]){
       const hits=bvh.raycast(new Ray(V(x,y,-301),Z),DoubleSide)
       const values=hits.map(f=>Math.round(f.point.z)).sort((a,b)=>a-b)
       row.push(values.join('→').padStart(8))
    }
    console.log(y,row.join(' '))
 }
}
