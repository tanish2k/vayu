import type {Pose} from './sound'

// Independent, gently changing motor intentions on top of the faster
// native tremor. Interpolate seeded targets in *time*, so neither the
// callback size nor the number of intervening notes changes the player.
export function drift(seed:number,t:number,period:number){
  const x=t/period,i=Math.floor(x),u=x-i
  function point(k:number){
    let a=(seed+Math.imul(k,0x9e3779b9))|0
    a=Math.imul(a^(a>>>16),0x7feb352d)
    a=Math.imul(a^(a>>>15),0x846ca68b)
    return (a^(a>>>16))/2147483648
  }
  const a=point(i-1),b=point(i),c=point(i+1),d=point(i+2)
  return b+.5*u*((c-a)+u*(2*a-5*b+4*c-d+u*(3*(b-c)+d-a)))
}

export function inflect(q:Pose,seed:number,t:number,note:number,strength=1){
  const turn=drift(seed+57,t,.73)
  const lean=drift(seed+85,t,.562)
  const lip=drift(seed+113,t,.207)+.41*drift(seed+8,t,.112)
  const rib=drift(seed+7,t,.391)
  const balance=drift(seed+12,t,.243)
  // A slight rise in muscular tension can dim the sound. Supply some
  // extra air, leaving the jaw and bell angle free to move independently.
  const k=strength*(note<66?.0106:.0138)
  q.hz*=1+lip*k
  q.pressure*=1+strength*(.014*lip+.017*rib)
  q.gap+=strength*(.003*lip+.0042*balance)
  q.rimForce*=1+.017*strength*balance
  q.aim+=strength*4.4*turn
  q.distance+=strength*.048*lean
  q.azimuth+=strength*2.1*turn
  q.tongue+=strength*.014*drift(seed+161,t,.312)
}
