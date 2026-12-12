import type {State} from './state'
import {mix,range} from './math'

// Volumes in L and excursions in mm. 1.25 L of residual gas is already
// included in thorax (observer.cpp). Use a constant non-gas volume for
// this subject. No tissue mass is added to the acoustic reservoir.
export const referenceGas=4.5,solidVolume=1.02
export type PulmonaryShape={reference:number,slope:number}
export function thoracicVolumes(s:Pick<State,'thorax'>,tissue=solidVolume){
 const gas=s.thorax
 const delta=gas-referenceGas
 // Posterior diaphragm excursions. Sitting means from Houston et al.,
 // Thorax 49 (1994) 500–505, Table 3. Values away from the measurement
 // sites are a smooth extension, not a recovery of the MRI anatomy.
 return {gas,tissue,total:gas+tissue,delta,right:15.1*delta,left:13.7*delta}
}
export function excursion(x:number,y:number,z:number){
 // Right is -x. Reduce excursion toward the costal attachment in
 // front, and hold the bifurcation still. Slope is mm per L.
 const post=1-.41*range(z,-29,90)
 return mix(15.1,13.7,range(x,-20,20))*post*(1-range(y,401,554))
}
// Each vertex first moves axially in proportion to the change in gas.
// The oriented volume of a closed mesh is then linear in gas because
// the y column of the determinant is linear. Measure that slope once
// for a new anatomy. Close the volume exactly with rib-cage expansion.
export function thoracicMotion(s:Pick<State,'thorax'>,shape:PulmonaryShape,tissue=solidVolume){
 const v=thoracicVolumes(s,tissue)
 const unscaled=shape.reference+v.delta*shape.slope
 if(!(unscaled>0&&v.total>0))throw RangeError('Invalid thoracic volume')
 const area=v.total/unscaled
 const x=area**.43
 return {...v,x,z:area/x}
}
export type Motion=ReturnType<typeof thoracicMotion>
