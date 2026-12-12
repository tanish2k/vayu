// Take thin axial profiles through the actual posed and subdivided skin.
// In the cup frame the near face of the flat rim is x=0.
import {DoubleSide,MeshBasicMaterial,BufferGeometry,BufferAttribute,Ray} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {V,X} from '../stage/space'
import {figure} from '../stage/player'
import {Simulation} from '../../engine/library'
import {mouth,setup} from '../stage/bore'
const sim=await Simulation.create({automatic:false})
const player=await figure(new MeshBasicMaterial())
const {surf}=player
const ray=new Ray(V(),V(-1))
const source=surf.index!.array
const profile=[10.05,10.175,10.3,10.425,10.55]
// Dense sampling on both sides, across the upper/lower lip seams.
const angles=[...Array.from({length:360},(_,i)=>i),
 ...[90,270].flatMap(d=>Array.from({length:160},(_,i)=>d-2+(i+.5)*.025))]
const n=angles.length
declare const process:{argv:string[],exitCode:number}
function map(){
 const position=surf.attributes.position
 const near=new Uint8Array(position.count),face=[]
 const data=new Float32Array(position.count*3)
 const inv=player.horn.q.clone().invert(),v=V()
 for(let i=0;i<position.count;i++){
   v.fromBufferAttribute(position,i).sub(player.horn.v).applyQuaternion(inv)
   if(v.x>-28&&v.x<24&&Math.hypot(v.y,v.z)<25){
      near[i]=1;v.toArray(data,i*3)
   }
 }
 for(let i=0;i<source.length;i+=3){
    const [a,b,c]=[source[i],source[i+1],source[i+2]]
    if(near[a]&&near[b]&&near[c])face.push(a,b,c)
 }
 const g=new BufferGeometry()
 g.setAttribute('position',new BufferAttribute(data,3))
 g.setIndex(face)
 const bvh=new MeshBVH(g)
 const traces=Array.from({length:n},(_,i)=>profile.map(r=>{
    const a=angles[i]*Math.PI/180
    ray.origin.set(16,r*Math.cos(a),r*Math.sin(a))
    return bvh.raycastFirst(ray,DoubleSide)?.point.x??-300
 }))
 return traces
}
let gap=0,over=0,total=0
const missed=new Array(profile.length).fill(0)
let missing=0,inhale=0,minimum=5,trials=0
const cycles=[{effort:0},{effort:.406},{effort:.86,tension:.74},{effort:.22,tension:.09},
  {effort:.47,tension:.42,aperture:.2},{seal:1},{seal:0,aperture:.8,tension:.91},{effort:0},{inhale:1}]
const extended=process.argv.includes('--full')
for(const h of cycles){
 sim.motor(h)
 for(let nFrame=0;nFrame<(extended?27:3);nFrame++){
    const s=sim.render(extended?964:8139).state
    s.lift=1
    if(process.argv.includes('--recital')){
       s.bellTurn=(trials&1)?2.6:-2.6
       s.leanIn=(trials&2) ? .95 : -.95
    }
    player.update(s)
    const t=map()
    // Five axial rays across the 9.94 to 10.65 mm flat. Any may
    // bear the load. Count every broken sector of the seal.
    const cover=t.map(r=>Math.max(...r))
    for(const a of t)for(let q=0;q<a.length;q++)if(a[q]<-.025)missed[q]++
    const min=Math.min(...cover),max=Math.max(...cover)
    const lost=t.flatMap((r,i)=>r.some(c=>c<-.025)?[i]:[])
    if(process.argv.includes('--detail')&&lost.length)console.log(trials,lost.slice(0,9).join(','),s.inspiration.toFixed(2),s.gap.toFixed(3),s.cornerArea.toFixed(2),s.rim.toFixed(2),s.top.toFixed(2),s.bottom.toFixed(2),t[lost[0]].map(q=>q.toFixed(2)).join(' '))
    missing+=cover.filter(c=>c<-.025).length
    gap=Math.max(gap,-min)
    if(h.inhale||s.inspiration>.04)inhale=Math.max(inhale,max)
    else over=Math.max(over,max)
    if(mouth[0].r>profile[0]||setup.rimRadius+setup.rimWidth<=10.65)throw Error('Invalid band')
    minimum=Math.min(minimum,...t.map(r=>r.filter(c=>c>=-.025).length))
    total+=n;trials++
 }
}
console.log({trials,total,gap,over,inhale,missing,minimum,missed})
if(gap>.025||over>.085||inhale>.165||missing>0||minimum<3)process.exitCode=1
