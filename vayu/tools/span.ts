// Surface clearance through the complete lift at several chest volumes.
// Split the skin away from the axillary seam, which is a shared joint.
import {BufferGeometry,Matrix4} from 'three'
import {MeshBVH} from 'three-mesh-bvh'
import {player,st} from './fit'
declare const process:{env:Record<string,string>,argv:string[]}
const {surf:g}=player
const {mask,rest,position}=g.attributes
const I=new Matrix4()
player.update(st)
function part(use:(v:number)=>boolean){
  const surface=new BufferGeometry()
  surface.setAttribute('position',position)
  const triangles:number[]=[],idx=g.index!.array
  for(let j=0;j<idx.length;j+=3){
    if(use(idx[j])&&use(idx[j+1])&&use(idx[j+2]))triangles.push(idx[j],idx[j+1],idx[j+2])
  }
  surface.setIndex(triangles)
  const tree=new MeshBVH(surface)
  surface.boundsTree=tree
  return tree
}
const torso=part(i=>mask.getX(i)+mask.getY(i)<.55&&rest.getY(i)>172)
const right=part(i=>mask.getX(i)>.94&&rest.getX(i)<-211)
const left=part(i=>mask.getY(i)>.94&&rest.getX(i)>211)
const steps=Number(process.env.SWEEP)||48
const quick=process.argv.includes('--quick')
const mins=[1e3,1e3],bad:number[][]=[]
let tested=0
const gasLevels=quick?[4.5,8.25]:[1.25,2.76,3.49,4.5,5,5.75,6.75,7.5,8.25]
for(const gas of gasLevels){
  st.thorax=gas;st.capacity=gas<=5.75?4.5:7
  st.fill=(gas-1.25)/st.capacity
  for(let i=0;i<=steps;i++){
    st.lift=i/steps
    for(const effort of i===steps?[0,.6,1]:[0]){
      st.effort=effort
      player.update(st)
      torso.refit()
      for(const [j,tree] of [right,left].entries()){
        tree.refit()
        if(torso.intersectsGeometry(tree.geometry,I))bad.push([gas,st.lift,effort,j])
        const close=torso.closestPointToGeometry(tree.geometry,I,undefined,undefined,0,Math.min(mins[j],50))
        if(close)mins[j]=Math.min(mins[j],close.distance)
      }
      tested++
    }
  }
}
console.log({tested,rightGap:mins[0],leftGap:mins[1],intersections:bad.length,first:bad[0]})
if(bad.length||Math.min(...mins)<1)throw Error('Arm crosses trunk or comes within one millimetre')
