import {body} from '../concert'
import {studio} from '../bell/shapes'
import {dx,lined} from '../geometry'
import type {Pose} from '../sound'

// Dimension changes are bore lengths, twice the physical displacement.
// Preserve the downstream geometry when the inlet U slide is pulled.
export function pull(p:Pose,amount:number):Pose{
  const length=p.length+2*amount
  if(p.horn<=.5)return {length}
  const min=(lined(p)?261:241)*dx+40
  if(p.length<=min||length<=min)return {length}
  const station=1-(1-p.station)*(p.length-min)/(length-min)
  return {length,station}
}

// Static seating for this instrument only. vayu/tools/tuning.mjs and
// seat.py measure slide sensitivity at fixed respiratory and lip commands.
export const brass:Pose={
  ...body,...studio,...pull(body,.3),loop1:body.loop1-1.2,loop2:body.loop2-1.5,loop3:body.loop3-.45
}
